import { ForgeError, PermissionMode } from "@forge/protocol";
import { PROFILES, resolveProfile, revokesSessionApprovals, type ProfileConfig } from "../policy/profiles.js";
import type { ProjectManager } from "../projects/project-manager.js";
import { closeLive, describeRuntimeError, endLive, type LiveSession } from "./live-session.js";
import type { SessionCore } from "./session-core.js";
import { tr } from "../i18n/index.js";

const MODE_RANK: Record<PermissionMode, number> = { plan: 0, default: 1, acceptEdits: 2, auto: 3, bypassPermissions: 4 };

/** Why Claude Code refused auto mode, from its error text ("auto mode unavailable for this model", "auto mode disabled by settings"). */
export function autoModeRefusal(e: unknown): "model" | "settings" | "other" | null {
  const msg = e instanceof Error ? e.message : String(e);
  if (!/auto mode/i.test(msg)) return null;
  return /model/i.test(msg) ? "model" : /setting/i.test(msg) ? "settings" : "other";
}

export interface PermissionModeHost {
  /** starts a new CLI process for the session, without a message */
  reopen(sessionId: string): Promise<unknown>;
}

/** Permission mode and profile of sessions; the mode never goes above what the profile allows. */
export class PermissionModes {
  constructor(
    private readonly core: SessionCore,
    private readonly projects: ProjectManager,
    private readonly host: PermissionModeHost,
  ) {}

  /**
   * Keeps the stored mode in line with Claude Code, e.g. after an accepted plan left plan mode. The
   * process is started with allowDangerouslySkipPermissions (so a profile switch can move it to bypass),
   * hence a reported mode above the profile is reset instead of stored.
   */
  /**
   * The mode a new process started in. Where auto mode is not available Claude Code starts in "default"
   * without an error; the timeline says so and the session keeps the mode it really has.
   */
  noteStartMode(id: string, raw: string) {
    const rec = this.core.db.getSession(id);
    if (!rec || rec.permissionMode !== "auto" || raw === "auto" || !PermissionMode.safeParse(raw).success) return;
    this.core.record(id, { type: "cli.notice", level: "warning", text: tr().core.sessions.autoModeUnavailable(null) });
    this.sync(id, raw);
  }

  /**
   * Sets the mode of a running process. A refused auto mode falls back to "default" (asking) with a note
   * in the timeline instead of failing; returns the mode now in effect.
   */
  private async apply(id: string, live: LiveSession, mode: PermissionMode): Promise<PermissionMode> {
    try {
      await live.rt.setPermissionMode(mode);
      return mode;
    } catch (e) {
      const why = mode === "auto" ? autoModeRefusal(e) : null;
      if (!why) throw e;
      await live.rt.setPermissionMode("default");
      this.core.record(id, { type: "cli.notice", level: "warning", text: tr().core.sessions.autoModeUnavailable(why === "other" ? null : why) });
      return "default";
    }
  }

  sync(id: string, raw: string) {
    const { db } = this.core;
    const mode = PermissionMode.safeParse(raw);
    const rec = db.getSession(id);
    if (!mode.success || !rec) return;
    const live = this.core.live.get(id);
    const profile = live?.profile ?? PROFILES[rec.profile];
    if (MODE_RANK[mode.data] > MODE_RANK[profile.permissionMode]) {
      const target = MODE_RANK[rec.permissionMode] <= MODE_RANK[profile.permissionMode] ? rec.permissionMode : profile.permissionMode;
      this.core.record(id, {
        type: "policy.blocked",
        toolUseId: null,
        toolName: "PermissionMode",
        rule: "permission-mode",
        message: tr().core.sessions.modeReset(mode.data, profile.label, profile.permissionMode, target),
      });
      if (live) {
        this.apply(id, live, target).catch((e: unknown) => {
          // A process stuck above its profile must not keep working.
          if (this.core.live.get(id) !== live) return;
          this.core.record(id, { type: "error", message: tr().core.sessions.modeNotReset(describeRuntimeError(e)), retryable: true });
          closeLive(live);
        });
      }
      if (rec.permissionMode !== target) this.core.publish(db.updateSession(id, { permissionMode: target }));
      return;
    }
    if (rec.permissionMode === mode.data) return;
    this.core.publish(db.updateSession(id, { permissionMode: mode.data }));
  }

  async set(sessionId: string, mode: PermissionMode) {
    const rec = this.core.db.getSession(sessionId);
    if (!rec) throw new ForgeError("SESSION_NOT_FOUND", tr().core.sessions.notFound);
    const profile = PROFILES[rec.profile];
    if (MODE_RANK[mode] > MODE_RANK[profile.permissionMode]) {
      throw new ForgeError("POLICY_DENIED", tr().core.sessions.profileForbidsMode(profile.label, mode));
    }
    const live = this.core.live.get(sessionId);
    const applied = live ? await this.apply(sessionId, live, mode) : mode;
    this.core.publish(this.core.db.updateSession(sessionId, { permissionMode: applied }));
  }

  /**
   * Applies the project's current profile to its open sessions: permission mode, approval scope and
   * write confinement take effect right away, also in the middle of a turn. Plan mode stays on.
   * A profile without "allow for this session" restarts the process, which drops approvals it granted.
   */
  async applyProjectProfile(projectId: string) {
    const project = this.projects.get(projectId);
    const profile = resolveProfile(project.profile, project.tags);
    const restarts: Promise<void>[] = [];
    for (const [id, live] of [...this.core.live]) {
      const rec = this.core.db.getSession(id);
      if (rec?.projectId !== projectId) continue;
      const prev = live.profile;
      const mode = rec.permissionMode === "plan" ? "plan" : profile.permissionMode;
      // Set before the await: a mode report arriving meanwhile is checked against the new profile.
      live.profile = profile;
      this.core.publish(this.core.db.updateSession(id, { profile: profile.id, permissionMode: mode }));
      if (live.closing) continue;
      if (revokesSessionApprovals(profile, prev)) {
        restarts.push(this.restart(id, live, profile, mode));
        continue;
      }
      try {
        const applied = await this.apply(id, live, mode);
        if (applied !== mode) this.core.publish(this.core.db.updateSession(id, { permissionMode: applied }));
      } catch (e) {
        // A process that keeps the old mode must not keep working; resumed, it starts with the new profile.
        if (this.core.live.get(id) !== live || live.closing) continue;
        this.core.record(id, { type: "error", message: tr().core.sessions.profileNotApplied(describeRuntimeError(e)), retryable: true });
        closeLive(live);
      }
    }
    await Promise.all(restarts);
  }

  private async restart(id: string, live: LiveSession, profile: ProfileConfig, mode: PermissionMode) {
    const interrupted = live.turnActive;
    try {
      // the old process may still run a tool until it ends; it does so with the stricter mode
      await live.rt.setPermissionMode(mode);
    } catch {
      /* it is ended right below either way */
    }
    this.core.record(id, {
      type: "status",
      status: "starting",
      detail: tr().core.sessions.profileRestarted(profile.label, interrupted),
    });
    // A process that does not end stays closed; the next message starts the new one.
    if (!(await endLive(live))) return;
    try {
      await this.host.reopen(id);
    } catch (e) {
      this.core.record(id, { type: "error", message: tr().core.sessions.notRestartedAfterProfile(describeRuntimeError(e)), retryable: true });
    }
  }
}

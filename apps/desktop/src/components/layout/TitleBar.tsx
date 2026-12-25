import { Component, useEffect, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { hasTitleBar, useTitleBarSlot } from "@/lib/title-bar";
import { cn } from "@/lib/utils";
import { AlwaysOnTopButton } from "./AlwaysOnTopButton";
import { Logo } from "./Logo";
import { PhoneButton } from "./PhoneButton";
import { SyncButton } from "./SyncButton";
import { SidebarToggle } from "./Sidebar";
import { SearchField } from "./SearchField";
import { SupportButton } from "@/components/settings/SupportSettings";
import { t } from "@/i18n";

/**
 * FORGE's own title bar on Windows, in place of the native one: the fold switch of the sidebar and the logo,
 * the search in the middle, the layout switches of the open project and the app-wide buttons (sync, phone,
 * pin, support), then minimize, maximize and close.
 * Everything without `data-tauri-drag-region` is a control; the rest moves the window.
 * `bare` while the app starts (no sidecar yet) and in chat windows, which carry their own header.
 */
export function TitleBar({ mode }: { mode: "bare" | "main" }) {
  return (
    <header data-tauri-drag-region className="clear-ground flex h-11 shrink-0 select-none items-center">
      <div data-tauri-drag-region className={cn("flex min-w-0 flex-1 items-center gap-2.5", mode === "main" ? "pl-3.5" : "pl-4.5")}>
        {mode === "main" && (
          <Quiet>
            <SidebarToggle />
          </Quiet>
        )}
        <span className="pointer-events-none flex">
          <Logo height={18} />
        </span>
      </div>
      {/* The search in the middle of the bar: both sides take the same share of the room around it. */}
      {mode === "main" && (
        <div className="w-[min(26rem,32vw)] shrink">
          <Quiet>
            <SearchField compact />
          </Quiet>
        </div>
      )}
      <div data-tauri-drag-region className="flex min-w-0 flex-1 items-center justify-end">
        {mode === "main" && (
          <Quiet>
            <MainItems />
          </Quiet>
        )}
        <WindowControls />
      </div>
    </header>
  );
}

/** The line between the groups of the bar: the project's switches, the app-wide buttons, the window buttons. One look for all of them. */
const DIVIDER = "mx-2 h-4 w-px shrink-0 bg-border-strong";

const setSlot = (el: HTMLElement | null) => useTitleBarSlot.setState({ el });

function MainItems() {
  return (
    // One size for every icon button here, whatever it has in a page header.
    <div className="flex shrink-0 items-center gap-0.5 pl-3 [&_button[aria-label]]:h-7 [&_button[aria-label]]:w-7">
      <div ref={setSlot} className="flex items-center gap-0.5 empty:hidden" />
      <span aria-hidden className={cn(DIVIDER, "[div:empty+&]:hidden")} />
      <SyncButton />
      <PhoneButton />
      <AlwaysOnTopButton />
      <SupportButton bare />
      {/* What comes after it acts on the window itself (minimize, maximize, close), not inside FORGE. */}
      <span aria-hidden className={DIVIDER} />
    </div>
  );
}

/**
 * Puts its children into the title bar where FORGE has one, and leaves them in place elsewhere.
 * A portal, so they keep the context of the place they are written in (project, split view).
 */
export function InTitleBar({ children }: { children: ReactNode }) {
  const el = useTitleBarSlot((s) => s.el);
  if (!hasTitleBar) return <>{children}</>;
  return el ? createPortal(children, el) : null;
}

function WindowControls() {
  const [maximized, setMaximized] = useState(false);
  useEffect(() => {
    const win = getCurrentWindow();
    let gone = false;
    let off: (() => void) | undefined;
    const read = () =>
      void win
        .isMaximized()
        .then((m) => !gone && setMaximized(m === true))
        .catch(() => {});
    read();
    void win
      .onResized(read)
      .then((unlisten) => {
        if (gone) unlisten();
        else off = unlisten;
      })
      .catch(() => {});
    return () => {
      gone = true;
      off?.();
    };
  }, []);
  const win = () => getCurrentWindow();
  const tb = t.layout.titleBar;
  const button = "grid h-11 w-11.5 place-items-center text-muted transition-colors duration-120 hover:bg-surface-2 hover:text-fg focus-visible:outline-offset-[-2px]";
  return (
    <div className="flex shrink-0">
      <button type="button" className={button} aria-label={tb.minimize} title={tb.minimize} onClick={() => void win().minimize().catch(() => {})}>
        <Glyph d="M0 5.5h10" />
      </button>
      <button type="button" className={button} aria-label={maximized ? tb.restore : tb.maximize} title={maximized ? tb.restore : tb.maximize} onClick={() => void win().toggleMaximize().catch(() => {})}>
        <Glyph d={maximized ? "M0.5 2.5h7v7h-7zM2.5 2.5v-2h7v7h-2" : "M0.5 0.5h9v9h-9z"} />
      </button>
      {/* close() asks first: the main window may offer to push, a chat window hands its draft back. */}
      <button type="button" className={`${button} hover:bg-danger hover:text-accent-fg`} aria-label={tb.close} title={tb.close} onClick={() => void win().close().catch(() => {})}>
        <Glyph d="M0.5 0.5l9 9M9.5 0.5l-9 9" />
      </button>
    </div>
  );
}

/**
 * The marks of the window buttons, 10px like the ones of Windows. Lines of 1px on pixel centers: icons
 * from the icon set scaled their straight lines across two pixel rows, which made minimize and
 * maximize look dimmer than the diagonal cross of close.
 */
function Glyph({ d }: { d: string }) {
  return (
    <svg width="10" height="10" viewBox="0 0 10 10" fill="none" stroke="currentColor" strokeWidth="1" aria-hidden>
      <path d={d} />
    </svg>
  );
}

/** An error in a button of the bar must not take the window controls with it. */
class Quiet extends Component<{ children: ReactNode }, { failed: boolean }> {
  override state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  override componentDidCatch(error: Error) {
    console.error("[forge] title bar", error);
  }
  override render() {
    return this.state.failed ? <div data-tauri-drag-region className="self-stretch" /> : this.props.children;
  }
}

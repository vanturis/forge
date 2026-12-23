import { agentReturn } from "./core/agent-return.js";
import { app } from "./core/app.js";
import { automation } from "./core/automation.js";
import { claude } from "./core/claude.js";
import { forgeTools } from "./core/forge-tools.js";
import { knowledge } from "./core/knowledge.js";
import { preview } from "./core/preview.js";
import { providers } from "./core/providers.js";
import { remote } from "./core/remote.js";
import { reports } from "./core/reports.js";
import { sessions } from "./core/sessions.js";
import { templates } from "./core/templates.js";

/** German texts (core), one file per area under core/. Source of the keys: the English file is typed against this one. */
export const core = { agentReturn, app, automation, claude, forgeTools, knowledge, preview, providers, remote, reports, sessions, templates };

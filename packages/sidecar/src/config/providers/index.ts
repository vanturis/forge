import type { ProviderId } from "@forge/protocol";
import type { ProviderService } from "../../providers/provider-service.js";
import { AntigravityConfig } from "./antigravity.js";
import { CodexConfig } from "./codex.js";
import type { ProviderConfig } from "./types.js";

/** The configuration of each other provider; a further one needs its class here. */
export function providerConfigs(service: Pick<ProviderService, "locate" | "env" | "home">): Record<ProviderId, ProviderConfig> {
  const deps = (id: ProviderId) => ({ program: () => service.locate(id), env: () => service.env(), home: service.home });
  return { codex: new CodexConfig(deps("codex")), antigravity: new AntigravityConfig(deps("antigravity")) };
}

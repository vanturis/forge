declare const __FORGE_PROTOCOL__: string | undefined;

/** Fingerprint of the protocol package this sidecar was built with (scripts/protocol-hash.mjs); empty when run from source. */
export const PROTOCOL = typeof __FORGE_PROTOCOL__ === "string" ? __FORGE_PROTOCOL__ : "";

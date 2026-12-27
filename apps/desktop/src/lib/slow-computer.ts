/** What the webview tells about the computer; undefined where it says nothing. */
export interface Hardware {
  cores?: number;
  /** GB, rounded down by the browser and never more than 8 (Chromium only) */
  memory?: number;
  /** name of the graphics card */
  graphics?: string;
}

/** Few cores, little memory, or no graphics card at all: then the processor draws every picture itself. */
export function isSlow({ cores, memory, graphics }: Hardware): boolean {
  return (!!cores && cores <= 4) || (!!memory && memory <= 4) || /swiftshader|basic render|llvmpipe|softpipe/i.test(graphics ?? "");
}

export function readHardware(): Hardware {
  const nav = navigator as Navigator & { deviceMemory?: number };
  const hardware: Hardware = { cores: nav.hardwareConcurrency, memory: nav.deviceMemory };
  try {
    const gl = document.createElement("canvas").getContext("webgl");
    const names = gl?.getExtension("WEBGL_debug_renderer_info");
    if (gl && names) hardware.graphics = String(gl.getParameter(names.UNMASKED_RENDERER_WEBGL));
    gl?.getExtension("WEBGL_lose_context")?.loseContext();
  } catch {
    // no drawing surface: the other two decide
  }
  return hardware;
}

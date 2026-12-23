import { existsSync, lstatSync, realpathSync } from "node:fs";
import path from "node:path";
import { ForgeError, IMAGE_FILE_EXTENSIONS } from "@forge/protocol";
import { isSensitivePath } from "../policy/guard.js";
import { tr } from "../i18n/index.js";

const inside = (root: string, p: string) => {
  const rel = path.relative(root, p);
  return !!rel && !rel.startsWith("..") && !path.isAbsolute(rel);
};

/** The nearest folder above `p` that exists, with links resolved. */
function realParent(p: string): string {
  let dir = path.dirname(p);
  while (!existsSync(dir) && path.dirname(dir) !== dir) dir = path.dirname(dir);
  return realpathSync.native(dir);
}

const EXT: Record<string, string[]> = { "image/png": [".png"], "image/jpeg": [".jpg", ".jpeg"], "image/webp": [".webp"] };

/**
 * Where an image goes in a project. FORGE writes it itself, so the checks of the file tools do not
 * apply: it has to stay inside `root` (links included), out of .git, and replaces nothing unasked.
 * The extension follows what the image is: a JPEG named .png would break build tools.
 */
export function resolveImageTarget(root: string, wanted: string, mediaType: string, overwrite: boolean): string {
  const m = tr().core.providers;
  const own = EXT[mediaType] ?? [".png"];
  const given = path.extname(wanted).toLowerCase();
  const known = (IMAGE_FILE_EXTENSIONS as readonly string[]).includes(given);
  const target = path.resolve(root, own.includes(given) ? wanted : `${known ? wanted.slice(0, -given.length) : wanted}${own[0]}`);
  const segments = path.relative(root, target).split(path.sep);
  if (!inside(root, target) || segments.includes(".git") || isSensitivePath(target)) throw new ForgeError("PATH_INVALID", m.targetOutside);
  const real = realpathSync.native(root);
  const parent = realParent(target);
  if (parent !== real && !inside(real, parent)) throw new ForgeError("PATH_INVALID", m.targetOutside);
  const there = lstatSync(target, { throwIfNoEntry: false });
  if (there) {
    // A link in place of the file, also a broken one, would lead the write somewhere else.
    if (!there.isFile()) throw new ForgeError("PATH_INVALID", m.targetOutside);
    if (!overwrite) throw new ForgeError("CONFLICT", m.targetExists(path.relative(root, target).split(path.sep).join("/")));
  }
  return target;
}

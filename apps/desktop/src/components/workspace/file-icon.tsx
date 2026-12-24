import type { ComponentType } from "react";
import { Database, File, FileArchive, FileCode2, FileCog, FileImage, FileJson, FileKey2, FileLock2, FileSpreadsheet, FileTerminal, FileText, FileType2 } from "lucide-react";
import { cn } from "@/lib/utils";

type Icon = ComponentType<{ className?: string }>;

const BY_EXT: Array<[RegExp, Icon, string]> = [
  [/\.(tsx?|jsx?|mjs|cjs|vue|svelte|rs|go|py|rb|java|kt|cs|php|swift|c|cpp|h)$/i, FileCode2, "text-accent"],
  [/\.(json|jsonc)$/i, FileJson, "text-warning"],
  [/\.(md|mdx|txt|rst)$/i, FileText, "text-muted"],
  [/\.(png|jpe?g|gif|webp|svg|ico|avif)$/i, FileImage, "text-success"],
  [/\.(css|scss|sass|less|html?)$/i, FileType2, "text-claude"],
  [/\.(ya?ml|toml|ini|conf|config|xml)$/i, FileCog, "text-muted"],
  [/\.(sh|ps1|bat|cmd)$/i, FileTerminal, "text-success"],
  [/\.(sql|sqlite|db)$/i, Database, "text-accent"],
  [/\.(csv|xlsx?)$/i, FileSpreadsheet, "text-success"],
  [/\.(zip|tar|gz|7z)$/i, FileArchive, "text-muted"],
];

/** Icon and tone for a file name; colors come from the design tokens. */
export function fileIcon(name: string): [Icon, string] {
  if (/^\.env/i.test(name) || /\.(pem|key)$/i.test(name)) return [FileKey2, "text-warning"];
  if (/(^|[.-])lock(\.|$)|lock\.ya?ml$|\.lockb$/i.test(name)) return [FileLock2, "text-subtle"];
  if (/^\.(git|npm|prettier|eslint|editor)|^dockerfile$/i.test(name)) return [FileCog, "text-claude"];
  for (const [re, icon, tone] of BY_EXT) if (re.test(name)) return [icon, tone];
  return [File, "text-subtle"];
}

export function FileIcon({ name }: { name: string }) {
  const [Icon, tone] = fileIcon(name);
  return <Icon className={cn("h-3.5 w-3.5 shrink-0", tone)} />;
}

import { clsx, type ClassValue } from "clsx";
import { extendTailwindMerge } from "tailwind-merge";
import { planName } from "@forge/protocol";
import { language, locale, t } from "@/i18n";

export function capitalize(s: string): string {
  return s ? s[0]!.toUpperCase() + s.slice(1) : s;
}

/** "Ultra Abo", "Max Abo", "Pro Abo"; null without a plan. */
export function planLabel(auth: { subscriptionType: string | null; rateLimitTier?: string | null }): string | null {
  if (!auth.subscriptionType) return null;
  return t.lib.plan(planName(auth.subscriptionType, auth.rateLimitTier));
}

/**
 * tailwind-merge only knows t-shirt font sizes; without this it reads text-caption, text-small …
 * as colors and drops the size whenever a color like text-muted follows. Keep in sync with --text-* in styles.css.
 */
// The default of 500 merged lists is less than the app has; beyond it every render merges again.
const twMerge = extendTailwindMerge({ cacheSize: 3000, extend: { theme: { text: ["caption", "small", "body", "ui", "title", "display"] } } });

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

/**
 * Kept formatters: `toLocaleString` with options builds a new one on every call, which costs more than all
 * the rest of a chat row. Use these for whatever is shown more than once.
 */
const formatters = new Map<string, Intl.DateTimeFormat>();
export function formatDate(date: Date | string, options: Intl.DateTimeFormatOptions = {}): string {
  const key = JSON.stringify(options);
  let format = formatters.get(key);
  if (!format) formatters.set(key, (format = new Intl.DateTimeFormat(locale, options)));
  return format.format(typeof date === "string" ? new Date(date) : date);
}
const oneDecimal = new Intl.NumberFormat(locale, { maximumFractionDigits: 1 });

const rtf = new Intl.RelativeTimeFormat(language, { numeric: "auto" });

export function relativeTime(iso: string | null | undefined, now = Date.now()): string {
  if (!iso) return t.lib.time.never;
  const diff = (new Date(iso).getTime() - now) / 1000;
  const abs = Math.abs(diff);
  if (abs < 45) return t.lib.time.justNow;
  if (abs < 3600) return rtf.format(Math.round(diff / 60), "minute");
  if (abs < 86400) return rtf.format(Math.round(diff / 3600), "hour");
  if (abs < 86400 * 30) return rtf.format(Math.round(diff / 86400), "day");
  return formatDate(iso);
}

export function clockTime(iso: string): string {
  return formatDate(iso, { hour: "2-digit", minute: "2-digit" });
}

export function formatDuration(ms: number | null): string {
  if (ms === null) return "";
  if (ms < 1000) return `${ms} ms`;
  const s = Math.round(ms / 1000);
  if (s < 60) return `${s} s`;
  return `${Math.floor(s / 60)} min ${s % 60} s`;
}

/** A percentage to at most one decimal in the interface language ("12,3", "12"); plan usage comes that precise. */
export function formatPercent(n: number): string {
  return oneDecimal.format(n);
}

export function formatTokens(n: number | null): string {
  if (n === null) return t.lib.tokensUnknown;
  if (n < 1000) return String(n);
  if (n >= 999_950) return t.lib.millions(oneDecimal.format(n / 1_000_000));
  const k = (n / 1000).toFixed(1);
  return `${language === "de" ? k.replace(".", ",") : k}k`;
}

/** Shortens a path for display: keeps the last segments, replaces the home dir with ~. */
export function shortPath(p: string, keep = 3): string {
  const norm = p.replace(/\\/g, "/");
  const home = norm.match(/^([A-Za-z]:\/Users\/[^/]+|\/home\/[^/]+|\/Users\/[^/]+)/)?.[0];
  const withHome = home ? "~" + norm.slice(home.length) : norm;
  const parts = withHome.split("/");
  return parts.length > keep + 1 ? "…/" + parts.slice(-keep).join("/") : withHome;
}

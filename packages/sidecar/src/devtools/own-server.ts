import path from "node:path";
import { cdTarget, sameDir } from "../sessions/test-gate.js";

/** What starts the web server of a project, whatever its script is called. */
const SERVER = [
  /^(?:pnpm|npm|yarn|bun)(?: run)? (?:dev|develop|start:dev|serve)$/,
  /^(?:next dev|vite(?: dev| serve)?|nuxi? dev|nuxt dev|astro dev|ng serve|remix (?:vite:)?dev|react-router dev|svelte-kit dev|webpack(?:-dev-server| serve)|react-scripts start|vue-cli-service serve|gatsby develop)$/,
  /^(?:python3? manage\.py runserver|php artisan serve|composer run dev|(?:(?:ruby )?bin\/)?rails s(?:erver)?|bin\/dev|flask run|flask --app \S+ run(?: --debug)?|uvicorn \S+ --reload|streamlit run \S+)$/,
  /^(?:deno task dev|dotnet watch(?: run)?|cargo watch -x run|air|mix phx\.server|hugo server|mkdocs serve|bundle exec jekyll serve|(?:\.\/|\.\\)?(?:mvnw|gradlew)(?:\.cmd|\.bat)? (?:spring-boot:run|bootRun)|make dev|just dev|task dev|docker[ -]compose up(?: -d)?)$/,
];

const WRAPPER = /^(?:(?:[A-Za-z_][A-Za-z0-9_]*=\S*|nohup|npx|bunx|pnpx|pnpm exec|pnpm dlx|yarn dlx|cross-env(?: [A-Za-z_][A-Za-z0-9_]*=\S*)*|start-process|start(?: \/b)?|timeout(?: -\S+)* \d+[smh]?|poetry run|uv run)\s+)+/i;

/** At &&, ||, ;, |, line breaks and a single & (runs in the background), not at the & of a redirect. */
const SPLIT = /&&|\|\||[;|\n]|(?<![>&])&(?![&>\d])/;

const plain = (segment: string) =>
  segment
    .replace(/\s*\d?>{1,2}\s*(?:&\d|\S+)/g, "")
    .replace(/["']/g, "")
    .replace(/\s+/g, " ")
    .trim();

/**
 * The part of a shell command that starts the project's own dev server, which is FORGE's to run; null when it
 * starts none. A server in another folder or with options of its own (another port, another configuration) is
 * something else than the one FORGE starts. `from`: where the shell stands; without `anyServer` only this very command counts.
 */
export function startsDevServer(command: string, devCommand: string, projectDir: string, from = projectDir, anyServer = true): string | null {
  let dir = from;
  const own = plain(devCommand);
  for (const segment of command.split(SPLIT).filter((x) => x.trim())) {
    const next = cdTarget(segment, dir);
    if (next) {
      dir = next;
      continue;
    }
    if (!sameDir(dir, path.resolve(projectDir))) continue;
    const line = plain(segment);
    const bare = line.replace(WRAPPER, "").replace(/ (?:--host|--open)$/, "");
    if (line === own || bare === own || (anyServer && SERVER.some((re) => re.test(bare)))) return line;
  }
  return null;
}

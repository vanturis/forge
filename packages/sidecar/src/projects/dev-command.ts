import { readFile, readdir } from "node:fs/promises";
import path from "node:path";

/** Read to tell frameworks apart; a file larger than this is no entry point. */
const MAX_READ = 200_000;

interface Folder {
  has(name: string): boolean;
  /** "" when it is not there */
  read(name: string): Promise<string>;
  entries: string[];
  windows: boolean;
}

export function packageManager(entries: readonly string[]): string {
  return entries.includes("pnpm-lock.yaml") ? "pnpm" : entries.includes("yarn.lock") ? "yarn" : entries.includes("bun.lockb") || entries.includes("bun.lock") ? "bun" : "npm";
}

type Finder = (f: Folder) => Promise<string | null | undefined | false>;

const json = (text: string): Record<string, unknown> => {
  try {
    // deno.jsonc and tsconfig style comments
    return JSON.parse(text.replace(/^\s*\/\/.*$/gm, "")) as Record<string, unknown>;
  } catch {
    return {};
  }
};
const keys = (v: unknown): string[] => (v && typeof v === "object" ? Object.keys(v) : []);

/** Names under which a project keeps the script that starts it, the likeliest first. */
const SCRIPTS = ["dev", "develop", "start:dev", "serve", "start"];

/** Python tools run inside the project's environment where its manager is known. */
const python = (f: Folder, command: string) => (f.has("uv.lock") ? `uv run ${command}` : f.has("poetry.lock") ? `poetry run ${command}` : f.has("Pipfile") ? `pipenv run ${command}` : command);

/** What a project is started with, by the files that give it away. The first that finds something wins. */
const FINDERS: Finder[] = [
  // package.json
  async (f) => {
    if (!f.has("package.json")) return null;
    const scripts = keys(json(await f.read("package.json")).scripts);
    const script = SCRIPTS.find((s) => scripts.includes(s));
    const pm = packageManager(f.entries);
    // npm only knows built-in commands like start and test directly; other scripts need "run".
    return script && (pm === "npm" && script !== "start" ? `npm run ${script}` : `${pm} ${script}`);
  },
  async (f) => {
    const file = ["deno.json", "deno.jsonc"].find((x) => f.has(x));
    const tasks = file ? keys(json(await f.read(file)).tasks) : [];
    const task = SCRIPTS.find((s) => tasks.includes(s));
    return task && `deno task ${task}`;
  },
  // Runners of any language: somebody wrote down how this project starts.
  async (f) => f.has("Makefile") && /^dev\s*:(?!=)/m.test(await f.read("Makefile")) && "make dev",
  async (f) => {
    const file = ["justfile", "Justfile", ".justfile"].find((x) => f.has(x));
    return !!file && /^@?dev\b[^:=\n]*:(?!=)/m.test(await f.read(file)) && "just dev";
  },
  async (f) => {
    const file = ["Taskfile.yml", "Taskfile.yaml"].find((x) => f.has(x));
    return !!file && /^\s{2,}dev\s*:/m.test(await f.read(file)) && "task dev";
  },
  // PHP
  async (f) => f.has("composer.json") && keys(json(await f.read("composer.json")).scripts).includes("dev") && "composer run dev",
  async (f) => f.has("artisan") && "php artisan serve",
  // Ruby
  async (f) => f.has("Gemfile") && f.has("bin") && /\brails\b/.test(await f.read("Gemfile")) && (f.windows ? "ruby bin/rails server" : "bin/rails server"),
  async (f) => f.has("Gemfile") && f.has("_config.yml") && "bundle exec jekyll serve",
  // Python
  async (f) => f.has("manage.py") && python(f, "python manage.py runserver"),
  async (f) => {
    for (const file of ["main.py", "app.py", "server.py", "wsgi.py", "streamlit_app.py"]) {
      if (!f.has(file)) continue;
      const code = await f.read(file);
      const module = file.slice(0, -3);
      const app = (kind: string) => new RegExp(`^(\\w+)\\s*(?::[^=\\n]+)?=\\s*${kind}\\(`, "m").exec(code)?.[1];
      const fast = app("FastAPI");
      if (fast) return python(f, `uvicorn ${module}:${fast} --reload`);
      if (app("Flask")) return python(f, `flask --app ${module} run --debug`);
      if (/^\s*(?:import streamlit|from streamlit)\b/m.test(code)) return python(f, `streamlit run ${file}`);
    }
    return null;
  },
  async (f) => (f.has("mkdocs.yml") || f.has("mkdocs.yaml")) && python(f, "mkdocs serve"),
  // Go, Rust, .NET, Elixir, Java
  async (f) => f.has("go.mod") && (f.has(".air.toml") ? "air" : f.has("main.go") && "go run ."),
  async (f) => f.has("Cargo.toml") && f.has("src") && /\b(?:axum|actix-web|rocket|warp|poem|tide|leptos)\b/.test(await f.read("Cargo.toml")) && "cargo run",
  async (f) => f.entries.some((e) => /\.(?:cs|fs)proj$/.test(e)) && "dotnet watch run",
  async (f) => f.has("mix.exs") && /:phoenix\b/.test(await f.read("mix.exs")) && "mix phx.server",
  async (f) => f.has("pom.xml") && /spring-boot/.test(await f.read("pom.xml")) && (f.has("mvnw") ? `${f.windows ? "mvnw.cmd" : "./mvnw"} spring-boot:run` : "mvn spring-boot:run"),
  async (f) => {
    const file = ["build.gradle.kts", "build.gradle"].find((x) => f.has(x));
    return !!file && /org\.springframework\.boot/.test(await f.read(file)) && (f.has("gradlew") ? `${f.windows ? "gradlew.bat" : "./gradlew"} bootRun` : "gradle bootRun");
  },
  async (f) => (f.has("hugo.toml") || f.has("hugo.yaml") || (f.has("config.toml") && f.has("archetypes"))) && "hugo server",
  // Last: containers often hold only what the project needs, not the project.
  async (f) => ["compose.yaml", "compose.yml", "docker-compose.yml", "docker-compose.yaml"].some((x) => f.has(x)) && "docker compose up",
];

/** Suggests the command that starts a project's dev server, whatever it is written in; null when nothing obvious exists. */
export async function detectDevCommand(dir: string, platform: NodeJS.Platform = process.platform): Promise<string | null> {
  let entries: string[];
  try {
    entries = await readdir(dir);
  } catch {
    return null;
  }
  const folder: Folder = {
    entries,
    has: (name) => entries.includes(name),
    read: (name) => readFile(path.join(dir, name), "utf8").then((t) => t.slice(0, MAX_READ), () => ""),
    windows: platform === "win32",
  };
  for (const find of FINDERS) {
    const command = await find(folder);
    if (command) return command;
  }
  return null;
}

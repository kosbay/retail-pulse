import { existsSync } from "node:fs";
import path from "node:path";

/** Walks up from cwd to the workspace root, so the worker and the web app share one .env and one DB path. */
export function repoRoot(): string {
  let dir = process.cwd();
  while (true) {
    if (existsSync(path.join(dir, "pnpm-workspace.yaml"))) return dir;
    const parent = path.dirname(dir);
    if (parent === dir) return process.cwd();
    dir = parent;
  }
}

let loaded = false;

/** Loads <root>/.env once. Real environment variables win (deployment platforms inject them directly). */
export function loadEnv(): void {
  if (loaded) return;
  loaded = true;
  const file = path.join(repoRoot(), ".env");
  if (!existsSync(file)) return;
  const before = { ...process.env };
  process.loadEnvFile(file);
  for (const [k, v] of Object.entries(before)) process.env[k] = v;
}

export function env(name: string, fallback = ""): string {
  loadEnv();
  const v = process.env[name];
  return v === undefined || v === "" ? fallback : v;
}

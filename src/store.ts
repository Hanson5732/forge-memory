// Two-tier memory store: ~/.forge-memory/USER.md (global) +
// ~/.forge-memory/projects/<slug>/MEMORY.md, with a SQLite FTS5
// index for session search. Markdown + SQLite only — no vector DB,
// no embedding model, no server, no API key required.
import { existsSync, mkdirSync, readFileSync, writeFileSync, appendFileSync } from "node:fs";
import { homedir } from "node:os";
import { join, dirname } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { scanSecrets } from "./secrets.ts";

export const STORE_DIR = join(homedir(), ".forge-memory");
export const USER_MD = join(STORE_DIR, "USER.md");
export const MAX_CORE_CHARS = 5000;

export function ensureStore(): void {
  mkdirSync(STORE_DIR, { recursive: true });
  if (!existsSync(USER_MD)) {
    writeFileSync(USER_MD, "# USER.md\n\n<!-- forge-memory global memory. Keep under 5000 chars. -->\n", "utf8");
  }
  const db = openDb();
  db.exec(`CREATE VIRTUAL TABLE IF NOT EXISTS memory_fts USING fts5(kind, project, body, tokenize='unicode61')`);
  db.close();
}

export function openDb(): DatabaseSync {
  mkdirSync(STORE_DIR, { recursive: true });
  return new DatabaseSync(join(STORE_DIR, "index.db"));
}

export function projectDir(project: string): string {
  const slug = project.replace(/[^A-Za-z0-9._-]+/g, "-").replace(/^-+|-+$/g, "") || "default";
  return join(STORE_DIR, "projects", slug);
}

export function addMemory(text: string, project = "default"): { ok: boolean; reason?: string } {
  const hits = scanSecrets(text);
  if (hits.length > 0) return { ok: false, reason: `blocked: secret pattern(s) ${hits.join(", ")}` };
  ensureStore();
  const dir = projectDir(project);
  mkdirSync(dir, { recursive: true });
  const file = join(dir, "MEMORY.md");
  if (!existsSync(file)) writeFileSync(file, "# MEMORY.md\n\n", "utf8");
  appendFileSync(file, `- ${text}\n`, "utf8");
  const db = openDb();
  db.prepare("INSERT INTO memory_fts (kind, project, body) VALUES ('project', ?, ?)").run(project, text);
  db.close();
  return { ok: true };
}

export function searchMemory(query: string, limit = 10): Array<{ project: string; body: string }> {
  // FTS5 parses a bare query as an expression: a hyphen reads as a
  // column filter ("Chinese-first" → no such column: first) and
  // crashes the CLI. Split user input into plain terms and quote
  // each one, so any text the user types is searched literally.
  const terms = query.split(/[^\p{L}\p{N}_]+/u).filter(Boolean);
  if (terms.length === 0) return [];
  const match = terms.map((t) => `"${t.replace(/"/g, "")}"`).join(" ");
  ensureStore();
  const db = openDb();
  try {
    const rows = db
      .prepare("SELECT project, body FROM memory_fts WHERE memory_fts MATCH ? LIMIT ?")
      .all(match, limit) as Array<{ project: string; body: string }>;
    return rows;
  } finally {
    db.close();
  }
}

export function countMemories(): number {
  ensureStore();
  const db = openDb();
  try {
    const row = db.prepare("SELECT COUNT(*) AS n FROM memory_fts").get() as { n: number };
    return row.n;
  } finally {
    db.close();
  }
}

export function coreSize(file: string): number {
  return existsSync(file) ? readFileSync(file, "utf8").length : 0;
}

export function userMdPath(): string {
  return USER_MD;
}
export { dirname };

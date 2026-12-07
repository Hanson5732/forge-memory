// Two-tier memory store: ~/.forge-memory/USER.md (global) +
// ~/.forge-memory/projects/<slug>/MEMORY.md, with a SQLite FTS5
// index for session search. Markdown + SQLite only — no vector DB,
// no embedding model, no server, no API key required.
//
// v0.1.1: the FTS index stores a CJK-segmented copy of each entry
// (fts_body) next to the original text (body, UNINDEXED). FTS5's
// unicode61 tokenizer treats a spaceless Chinese run as one token,
// so substring queries never matched; segmenting Han/kana/hangul
// characters into single-character tokens at insert and query time
// makes Chinese substring search work while results still show the
// original text. Markdown is the source of truth: when the index
// format marker is absent (pre-v0.1.1 stores), ensureStore rebuilds
// the index from USER.md + projects/*/MEMORY.md in place.
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync, appendFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { homeDir } from "./home.ts";
import { scanSecrets } from "./secrets.ts";

export const STORE_DIR = join(homeDir(), ".forge-memory");
export const USER_MD = join(STORE_DIR, "USER.md");
export const MAX_CORE_CHARS = 5000;

const FTS_FORMAT = "cjk-unigram-1";
const USER_MD_TEMPLATE = "# USER.md\n\n<!-- forge-memory global memory. Keep under 5000 chars. -->\n";

// Han, kana and hangul: scripts written without spaces, where
// unicode61 would glue a whole run into a single token.
const CJK_CHAR = /[\u3400-\u4DBF\u4E00-\u9FFF\uF900-\uFAFF\u3040-\u30FF\uAC00-\uD7A3]/u;
const CJK_CHAR_GLOBAL = /[\u3400-\u4DBF\u4E00-\u9FFF\uF900-\uFAFF\u3040-\u30FF\uAC00-\uD7A3]/gu;

export function countCjk(text: string): number {
  return [...text].filter((ch) => CJK_CHAR.test(ch)).length;
}

// Insert spaces around every CJK character so each becomes its own
// FTS token. Latin/digit runs are left intact ("Node 24" stays two
// tokens, "TypeScript" stays one).
export function segmentForFts(text: string): string {
  return text.replace(CJK_CHAR_GLOBAL, (ch) => ` ${ch} `).replace(/\s+/g, " ").trim();
}

// Bullet lines are how entries live in the Markdown store (addMemory
// and addUserMemory both append "- <text>"), so a rebuild only needs
// to read those back.
function bulletEntries(file: string): string[] {
  if (!existsSync(file)) return [];
  const out: string[] = [];
  for (const line of readFileSync(file, "utf8").split(/\r?\n/)) {
    const m = line.trim().match(/^[-*+]\s+(.*)$/);
    if (m) out.push(m[1].trim());
  }
  return out;
}

function createFts(db: DatabaseSync): void {
  db.exec(
    `CREATE VIRTUAL TABLE IF NOT EXISTS memory_fts USING fts5(kind, project, body UNINDEXED, fts_body, tokenize='unicode61')`,
  );
}

function insertFts(db: DatabaseSync, kind: string, project: string, text: string): void {
  db.prepare("INSERT INTO memory_fts (kind, project, body, fts_body) VALUES (?, ?, ?, ?)").run(
    kind,
    project,
    text,
    segmentForFts(text),
  );
}

// Rebuild the whole index from the Markdown source of truth. Runs
// once when upgrading a pre-v0.1.1 store (old schema had no fts_body
// column and no format marker); USER.md bullets become kind "user"
// so global facts are searchable too.
function rebuildIndex(db: DatabaseSync): void {
  db.exec(`DROP TABLE IF EXISTS memory_fts`);
  createFts(db);
  for (const entry of bulletEntries(USER_MD)) insertFts(db, "user", "user", entry);
  const projectsDir = join(STORE_DIR, "projects");
  if (existsSync(projectsDir)) {
    for (const proj of readdirSync(projectsDir).sort()) {
      for (const entry of bulletEntries(join(projectsDir, proj, "MEMORY.md"))) {
        insertFts(db, "project", proj, entry);
      }
    }
  }
  db.exec(`CREATE TABLE IF NOT EXISTS meta (key TEXT PRIMARY KEY, value TEXT)`);
  db.prepare("INSERT OR REPLACE INTO meta (key, value) VALUES ('fts_format', ?)").run(FTS_FORMAT);
}

// USER.md is hand-editable, so keep its bullets indexed even when
// they were added outside the CLI (the demo's stale-refresh beat
// edits USER.md directly). Cheap at this store size: skip bullets
// already present.
function syncUserIndex(db: DatabaseSync): void {
  const existing = new Set(
    (db.prepare("SELECT body FROM memory_fts WHERE kind = 'user'").all() as Array<{ body: string }>).map(
      (r) => r.body,
    ),
  );
  for (const entry of bulletEntries(USER_MD)) {
    if (!existing.has(entry)) insertFts(db, "user", "user", entry);
  }
}

export function ensureStore(): void {
  mkdirSync(STORE_DIR, { recursive: true });
  if (!existsSync(USER_MD)) {
    writeFileSync(USER_MD, USER_MD_TEMPLATE, "utf8");
  }
  const db = openDb();
  try {
    db.exec(`CREATE TABLE IF NOT EXISTS meta (key TEXT PRIMARY KEY, value TEXT)`);
    const row = db.prepare("SELECT value FROM meta WHERE key = 'fts_format'").get() as
      | { value: string }
      | undefined;
    if (row?.value !== FTS_FORMAT) {
      rebuildIndex(db);
    } else {
      createFts(db);
      syncUserIndex(db);
    }
  } finally {
    db.close();
  }
}

export function openDb(): DatabaseSync {
  mkdirSync(STORE_DIR, { recursive: true });
  const db = new DatabaseSync(join(STORE_DIR, "index.db"));
  // Two harness sessions can invoke the CLI at once; wait briefly
  // for a concurrent writer instead of failing with SQLITE_BUSY
  // ("database is locked"). PRAGMA works on every Node >= 22.13,
  // unlike the DatabaseSync `timeout` option (22.16+).
  db.exec("PRAGMA busy_timeout = 5000");
  return db;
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
  try {
    insertFts(db, "project", project, text);
  } finally {
    db.close();
  }
  return { ok: true };
}

// Global-scope write: append to USER.md so `install` wires the fact
// into every harness's startup context. The 5,000-char core cap is
// enforced here — an entry that would exceed it is refused with
// reason "cap" so callers can report it, never silently dropped or
// truncated.
export function addUserMemory(text: string): { ok: boolean; reason?: string } {
  const hits = scanSecrets(text);
  if (hits.length > 0) return { ok: false, reason: `blocked: secret pattern(s) ${hits.join(", ")}` };
  ensureStore();
  const line = `- ${text}\n`;
  if (coreSize(USER_MD) + line.length > MAX_CORE_CHARS) {
    return { ok: false, reason: "cap" };
  }
  appendFileSync(USER_MD, line, "utf8");
  const db = openDb();
  try {
    insertFts(db, "user", "user", text);
  } finally {
    db.close();
  }
  return { ok: true };
}

// Chars a global entry would add to USER.md, for dry-run cap math.
export function userEntryCost(text: string): number {
  return `- ${text}\n`.length;
}

export function currentUserMdSize(): number {
  return existsSync(USER_MD) ? coreSize(USER_MD) : USER_MD_TEMPLATE.length;
}

export function searchMemory(query: string, limit = 10): Array<{ project: string; body: string }> {
  // FTS5 parses a bare query as an expression: a hyphen reads as a
  // column filter ("Chinese-first" → no such column: first) and
  // crashes the CLI. Segment CJK first (so a Chinese query becomes
  // single-character terms), then split into plain terms and quote
  // each one, so any text the user types is searched literally.
  const terms = segmentForFts(query).split(/[^\p{L}\p{N}_]+/u).filter(Boolean);
  if (terms.length === 0) return [];
  const match = terms.map((t) => `"${t.replace(/"/g, "")}"`).join(" ");
  ensureStore();
  const db = openDb();
  try {
    const rows = db
      .prepare("SELECT project, body FROM memory_fts WHERE fts_body MATCH ? LIMIT ?")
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

// forge-memory import: bring existing harness memory into the shared
// store. This is the migration half of "one-click": install wires the
// shared memory INTO each harness; import pulls what each harness
// already knows OUT into ~/.forge-memory so nothing is lost when you
// switch tools.
//
// Sources (only files that exist are read; sources are never modified):
//   claude-code: ~/.claude/CLAUDE.md
//                ~/.claude/projects/*/memory/*.md (auto-memory, with
//                YAML frontmatter stripped)
//   codex:       ~/.codex/AGENTS.md, ~/.codex/memories/*.md
//   pi:          ~/.pi/agent/pi-hermes-memory/USER.md + MEMORY.md
//   dsh:         ~/.dsh/AGENTS.md, ~/.dsh/memory/**/*.md (plugins)
//
// Routing (v0.1.1): each harness's top-level instructions file
// (CLAUDE.md / AGENTS.md / Pi USER.md / DSH AGENTS.md) is global
// scope and imports into ~/.forge-memory/USER.md, so a following
// `install --all` wires those facts into every harness's startup
// context. Project memory files stay project-scoped. USER.md's
// 5,000-char cap is enforced on global imports: overflow entries
// are counted as skipped-cap in the report, never dropped quietly.
//
// Safety rules, same discipline as `memory add`:
//   - The forge-memory section install appended is cut off first, so
//     importing a wired file never re-imports our own snapshot.
//   - Every entry is secret-scanned; a hit blocks that entry and the
//     report names the pattern, never the secret.
//   - Exact duplicates (normalised whitespace/case) are skipped, both
//     against the existing store and within one import run, so
//     re-running import is a no-op.
//   - Dry run (no flag) creates nothing — not even ~/.forge-memory.
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { basename, join } from "node:path";
import { SECTION as CLAUDE_SECTION, claudeHome } from "./adapters/claude-code.ts";
import { SECTION as CODEX_SECTION, codexHome } from "./adapters/codex.ts";
import { SECTION as PI_SECTION, piMemoryDir } from "./adapters/pi.ts";
import { SECTION as DSH_SECTION, dshAgentsMd, dshHome } from "./adapters/dsh.ts";
import { homeDir } from "./home.ts";
import { scanSecrets } from "./secrets.ts";
import {
  addMemory,
  addUserMemory,
  countCjk,
  currentUserMdSize,
  MAX_CORE_CHARS,
  STORE_DIR,
  USER_MD,
  userEntryCost,
} from "./store.ts";

export interface ImportSource {
  harness: string;
  file: string;
  project: string;
  // v0.1.1 routing: "global" sources (each harness's top-level
  // instructions file) import into USER.md so `install` wires them
  // into every harness's startup context; "project" sources stay in
  // projects/<project>/MEMORY.md.
  scope: "global" | "project";
}

export interface ImportReport {
  harness: string;
  file: string;
  found: number;
  imported: number;
  duplicates: number;
  // Global entries refused because USER.md would exceed its
  // 5,000-char cap. Reported, never silently dropped.
  skippedCap: number;
  blocked: number;
  blockedPatterns: string[];
}

const SECTIONS = [CLAUDE_SECTION, CODEX_SECTION, PI_SECTION, DSH_SECTION];

function mdFiles(dir: string): string[] {
  if (!existsSync(dir)) return [];
  return readdirSync(dir)
    .filter((f) => f.toLowerCase().endsWith(".md"))
    .sort()
    .map((f) => join(dir, f));
}

export function sourcesFor(name: string): ImportSource[] | null {
  if (name === "claude-code") {
    const out: ImportSource[] = [];
    const main = join(claudeHome(), "CLAUDE.md");
    if (existsSync(main)) out.push({ harness: name, file: main, project: "claude-code", scope: "global" });
    const projectsDir = join(claudeHome(), "projects");
    if (existsSync(projectsDir)) {
      for (const proj of readdirSync(projectsDir).sort()) {
        for (const file of mdFiles(join(projectsDir, proj, "memory"))) {
          out.push({ harness: name, file, project: proj, scope: "project" });
        }
      }
    }
    return out;
  }
  if (name === "codex") {
    const out: ImportSource[] = [];
    const main = join(codexHome(), "AGENTS.md");
    if (existsSync(main)) out.push({ harness: name, file: main, project: "codex", scope: "global" });
    for (const file of mdFiles(join(codexHome(), "memories"))) {
      out.push({ harness: name, file, project: "codex", scope: "project" });
    }
    return out;
  }
  if (name === "pi") {
    const out: ImportSource[] = [];
    for (const f of ["USER.md", "MEMORY.md"]) {
      const file = join(piMemoryDir(), f);
      if (existsSync(file)) {
        out.push({ harness: name, file, project: "pi", scope: f === "USER.md" ? "global" : "project" });
      }
    }
    return out;
  }
  if (name === "dsh") {
    const out: ImportSource[] = [];
    // Primary surface: ~/.dsh/AGENTS.md, the global instructions
    // file every DSH install loads (DSH has no native memory file).
    const main = dshAgentsMd();
    if (existsSync(main)) out.push({ harness: name, file: main, project: "dsh", scope: "global" });
    // Memory plugins keep Markdown under ~/.dsh/memory/ (flat or
    // one project level down, depending on the plugin). Import
    // whatever is there; dedupe + secret scan still apply.
    const memDir = join(dshHome(), "memory");
    for (const file of mdFiles(memDir)) out.push({ harness: name, file, project: "dsh", scope: "project" });
    if (existsSync(memDir)) {
      for (const sub of readdirSync(memDir).sort()) {
        for (const file of mdFiles(join(memDir, sub))) out.push({ harness: name, file, project: sub, scope: "project" });
      }
    }
    return out;
  }
  return null;
}

export function allSources(): ImportSource[] {
  return ["claude-code", "codex", "pi", "dsh"].flatMap((n) => sourcesFor(n) ?? []);
}

// Cut our own installed section, strip YAML frontmatter, then split
// into entries: bullet/numbered lines (with indented continuations)
// and plain paragraphs. Headings and HTML comments are structure,
// not memories, so they are skipped.
export function extractEntries(raw: string): string[] {
  let text = raw;
  for (const s of SECTIONS) {
    const idx = text.indexOf(s);
    if (idx !== -1) text = text.slice(0, idx);
  }
  text = text.replace(/^---\r?\n[\s\S]*?\r?\n---\r?\n?/, "");
  const entries: string[] = [];
  let current: string[] = [];
  const flush = (): void => {
    const joined = current.join(" ").replace(/\s+/g, " ").trim();
    // Eight characters is a full sentence in Chinese but a fragment
    // in English, so CJK characters count double toward the
    // minimum: "提交前先跑测试" (7 chars) is a real memory, "好的"
    // (2) still is not.
    if (joined.length + countCjk(joined) >= 8) entries.push(joined);
    current = [];
  };
  for (const line of text.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed) { flush(); continue; }
    if (/^#{1,6}\s/.test(trimmed)) { flush(); continue; }
    if (/^<!--/.test(trimmed)) continue;
    const bullet = trimmed.match(/^(?:[-*+]|\d+[.)])\s+(.*)$/);
    if (bullet) { flush(); current = [bullet[1]]; continue; }
    current.push(trimmed);
  }
  flush();
  return entries;
}

function normalize(entry: string): string {
  return entry.toLowerCase().replace(/\s+/g, " ").trim();
}

// What the store already holds, for dedupe. Read-only: when the
// store does not exist yet (dry run on a fresh machine) this returns
// an empty set and creates nothing.
function existingEntries(): Set<string> {
  const seen = new Set<string>();
  if (!existsSync(STORE_DIR)) return seen;
  const files: string[] = [];
  if (existsSync(USER_MD)) files.push(USER_MD);
  const projectsDir = join(STORE_DIR, "projects");
  if (existsSync(projectsDir)) {
    for (const proj of readdirSync(projectsDir)) {
      const f = join(projectsDir, proj, "MEMORY.md");
      if (existsSync(f)) files.push(f);
    }
  }
  for (const f of files) {
    for (const e of extractEntries(readFileSync(f, "utf8"))) seen.add(normalize(e));
  }
  return seen;
}

export function importSources(sources: ImportSource[], dryRun: boolean): ImportReport[] {
  const seen = existingEntries();
  // Running USER.md size so global imports respect the cap in
  // order, in dry runs too (a preview must predict the real run).
  let userMdSize = currentUserMdSize();
  const reports: ImportReport[] = [];
  for (const src of sources) {
    const entries = extractEntries(readFileSync(src.file, "utf8"));
    const report: ImportReport = {
      harness: src.harness,
      file: src.file,
      found: entries.length,
      imported: 0,
      duplicates: 0,
      skippedCap: 0,
      blocked: 0,
      blockedPatterns: [],
    };
    for (const entry of entries) {
      const hits = scanSecrets(entry);
      if (hits.length > 0) {
        report.blocked += 1;
        for (const h of hits) if (!report.blockedPatterns.includes(h)) report.blockedPatterns.push(h);
        continue;
      }
      const key = normalize(entry);
      if (seen.has(key)) { report.duplicates += 1; continue; }
      if (src.scope === "global") {
        // Global facts go to USER.md (capped). A cap refusal is
        // counted and reported, and the entry is NOT marked seen:
        // after the user trims USER.md, a re-run can import it.
        if (userMdSize + userEntryCost(entry) > MAX_CORE_CHARS) {
          report.skippedCap += 1;
          continue;
        }
        if (!dryRun) {
          const r = addUserMemory(entry);
          if (!r.ok) {
            if (r.reason === "cap") { report.skippedCap += 1; continue; }
            report.blocked += 1;
            continue;
          }
        }
        userMdSize += userEntryCost(entry);
        seen.add(key);
        report.imported += 1;
        continue;
      }
      seen.add(key);
      if (!dryRun) {
        const r = addMemory(entry, src.project);
        if (!r.ok) { report.blocked += 1; continue; }
      }
      report.imported += 1;
    }
    reports.push(report);
  }
  return reports;
}

export function importFile(file: string, dryRun: boolean): ImportReport[] {
  return importSources([{ harness: "file", file, project: "imported", scope: "project" }], dryRun);
}

export function formatReport(r: ImportReport, dryRun: boolean): string {
  const verb = dryRun ? "would import" : "imported";
  const parts = [`${r.imported} ${verb}`, `${r.duplicates} duplicate${r.duplicates === 1 ? "" : "s"} skipped`];
  if (r.skippedCap > 0) parts.push(`${r.skippedCap} skipped (USER.md ${MAX_CORE_CHARS}-char cap)`);
  if (r.blocked > 0) parts.push(`${r.blocked} blocked (secret: ${r.blockedPatterns.join(", ")})`);
  const label = r.harness === "file" ? basename(r.file) : r.harness;
  return `${label} (${r.file}): ${r.found} found — ${parts.join(", ")}`;
}

export function homeLabel(file: string): string {
  const home = homeDir();
  return file.startsWith(home) ? `~${file.slice(home.length)}` : file;
}

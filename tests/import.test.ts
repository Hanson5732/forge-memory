// import: migrate existing harness memory into the shared store.
// Runs the real CLI as a subprocess with an isolated HOME, like the
// other suites — never touches the real ~/.forge-memory or harness
// files. Import must be safe to re-run: dedupe makes it a no-op,
// secret scan blocks credentials, and the dry run creates nothing.
import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");

function isolatedEnv(home: string): NodeJS.ProcessEnv {
  // Windows: os.homedir() reads %USERPROFILE%, not $HOME, so set
  // both (and drop DSH_HOME) or the CLI under test would run
  // against the developer's real home — the 2026-12-07 publish
  // failure. src/home.ts honours $HOME too; belt and suspenders.
  const env = { ...process.env, HOME: home, USERPROFILE: home };
  delete env.DSH_HOME;
  return env;
}

function run(home: string, args: string[]): { status: number | null; out: string } {
  const r = spawnSync("node", ["src/cli.ts", ...args], {
    cwd: ROOT,
    env: isolatedEnv(home),
    encoding: "utf8",
  });
  return { status: r.status, out: `${r.stdout ?? ""}${r.stderr ?? ""}` };
}

function write(home: string, rel: string, content: string): string {
  const p = join(home, rel);
  mkdirSync(dirname(p), { recursive: true });
  writeFileSync(p, content, "utf8");
  return p;
}

test("import dry run previews counts and creates no store", () => {
  const home = mkdtempSync(join(tmpdir(), "forge-memory-test-"));
  write(home, ".claude/CLAUDE.md", "# my rules\n\n- Prefer TypeScript over JavaScript\n- Answer in Chinese when I write Chinese\n");
  const r = run(home, ["import"]);
  assert.equal(r.status, 0, r.out);
  assert.match(r.out, /Dry run/);
  assert.match(r.out, /2 would import/);
  assert.equal(existsSync(join(home, ".forge-memory")), false, "dry run must not create the store");
});

test("import --harness claude-code imports bullets and paragraphs, then dedupes on re-run", () => {
  const home = mkdtempSync(join(tmpdir(), "forge-memory-test-"));
  write(
    home,
    ".claude/CLAUDE.md",
    "# my rules\n\n- Prefer TypeScript over JavaScript\n\nThis project targets ByteDance and Tencent agent platform roles.\n",
  );
  const first = run(home, ["import", "--harness", "claude-code"]);
  assert.equal(first.status, 0, first.out);
  assert.match(first.out, /2 imported/);
  const found = run(home, ["memory", "search", "TypeScript"]);
  assert.match(found.out, /Prefer TypeScript/);
  const second = run(home, ["import", "--harness", "claude-code"]);
  assert.equal(second.status, 0, second.out);
  assert.match(second.out, /0 imported, 2 duplicates skipped/);
  const status = run(home, ["status"]);
  assert.match(status.out, /2 memories indexed/);
});

test("import blocks secrets and stores nothing of them", () => {
  const home = mkdtempSync(join(tmpdir(), "forge-memory-test-"));
  write(
    home,
    ".codex/AGENTS.md",
    "- Use pnpm, never npm install in this repo\n- my key is sk-1234567890abcdefghij\n",
  );
  const r = run(home, ["import", "--harness", "codex"]);
  assert.equal(r.status, 0, r.out);
  assert.match(r.out, /1 imported/);
  assert.match(r.out, /1 blocked \(secret: openai-key\)/);
  assert.doesNotMatch(r.out, /sk-1234567890/);
  // ~/.codex/AGENTS.md is global scope (v0.1.1 routing), so the
  // surviving entry lands in USER.md, not projects/codex/MEMORY.md.
  const stored = readFileSync(join(home, ".forge-memory", "USER.md"), "utf8");
  assert.match(stored, /Use pnpm/);
  assert.doesNotMatch(stored, /sk-1234567890/);
});

test("import reads Claude project auto-memory and strips frontmatter", () => {
  const home = mkdtempSync(join(tmpdir(), "forge-memory-test-"));
  write(
    home,
    ".claude/projects/myproj/memory/MEMORY.md",
    "---\nname: build-notes\ndescription: how to build\ntype: project\n---\n\n- Build with Node 24, no bundler needed\n",
  );
  const r = run(home, ["import", "--harness", "claude-code"]);
  assert.equal(r.status, 0, r.out);
  assert.match(r.out, /1 imported/);
  const found = run(home, ["memory", "search", "bundler"]);
  assert.match(found.out, /Build with Node 24/);
  assert.doesNotMatch(found.out, /build-notes/);
});

test("import ignores the forge-memory section install appended", () => {
  const home = mkdtempSync(join(tmpdir(), "forge-memory-test-"));
  write(home, ".claude/CLAUDE.md", "- Hanson prefers Chinese-first docs\n");
  assert.equal(run(home, ["install", "--harness", "claude-code"]).status, 0);
  const r = run(home, ["import", "--harness", "claude-code"]);
  assert.equal(r.status, 0, r.out);
  // Only the user's own bullet comes in — not the USER.md snapshot
  // below the marker (its template comment must not become a memory).
  assert.match(r.out, /1 imported/);
  const found = run(home, ["memory", "search", "Chinese-first"]);
  assert.match(found.out, /Hanson prefers Chinese-first docs/);
});

test("import --all covers every harness file present; --file and bad harness behave", () => {
  const home = mkdtempSync(join(tmpdir(), "forge-memory-test-"));
  write(home, ".claude/CLAUDE.md", "- Claude fact about sandboxing agents\n");
  write(home, ".codex/AGENTS.md", "- Codex fact about resumable long tasks\n");
  write(home, ".pi/agent/pi-hermes-memory/USER.md", "- Pi fact about cost tracking per run\n");
  const all = run(home, ["import", "--all"]);
  assert.equal(all.status, 0, all.out);
  assert.match(all.out, /claude-code .*1 imported/);
  assert.match(all.out, /codex .*1 imported/);
  assert.match(all.out, /pi .*1 imported/);
  const extra = write(home, "notes.md", "- Extra fact about large repo context engines\n");
  const byFile = run(home, ["import", "--file", extra]);
  assert.equal(byFile.status, 0, byFile.out);
  assert.match(byFile.out, /1 imported/);
  const bad = run(home, ["import", "--harness", "opencode"]);
  assert.notEqual(bad.status, 0);
  assert.match(bad.out, /no importer yet for opencode/);
});

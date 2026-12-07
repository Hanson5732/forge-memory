import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

// Store tests run the real CLI as a subprocess with an isolated HOME, so
// they never touch the developer's real ~/.forge-memory or ~/.codex.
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

test("memory add then search round-trips through SQLite FTS", () => {
  const home = mkdtempSync(join(tmpdir(), "forge-memory-test-"));
  const added = run(home, ["memory", "add", "Hanson prefers TypeScript and Chinese-first docs"]);
  assert.equal(added.status, 0, added.out);
  assert.ok(existsSync(join(home, ".forge-memory", "projects", "default", "MEMORY.md")));
  const found = run(home, ["memory", "search", "TypeScript"]);
  assert.equal(found.status, 0, found.out);
  assert.match(found.out, /Hanson prefers TypeScript/);
});

test("memory search treats hyphenated text literally instead of crashing", () => {
  const home = mkdtempSync(join(tmpdir(), "forge-memory-test-"));
  assert.equal(run(home, ["memory", "add", "Hanson prefers Chinese-first docs"]).status, 0);
  // Bare FTS5 reads "Chinese-first" as a column filter and throws
  // "no such column: first"; the CLI must search it as plain terms.
  const found = run(home, ["memory", "search", "Chinese-first"]);
  assert.equal(found.status, 0, found.out);
  assert.match(found.out, /Chinese-first docs/);
  const weird = run(home, ["memory", "search", 'a"b * (c)']);
  assert.equal(weird.status, 0, weird.out);
});

test("memory add blocks a secret and stores nothing", () => {
  const home = mkdtempSync(join(tmpdir(), "forge-memory-test-"));
  const blocked = run(home, ["memory", "add", "key is sk-1234567890abcdefghij"]);
  assert.notEqual(blocked.status, 0);
  assert.match(blocked.out, /blocked: secret/);
  assert.equal(existsSync(join(home, ".forge-memory", "projects", "default", "MEMORY.md")), false);
});

test("install --harness pi wires pi-hermes-memory USER.md and is idempotent", () => {
  const home = mkdtempSync(join(tmpdir(), "forge-memory-test-"));
  const first = run(home, ["install", "--harness", "pi"]);
  assert.equal(first.status, 0, first.out);
  const target = join(home, ".pi", "agent", "pi-hermes-memory", "USER.md");
  assert.ok(existsSync(target));
  assert.match(readFileSync(target, "utf8"), /forge-memory: shared memory below/);
  // Pi has no native memory file: ~/.pi/MEMORY.md must NOT be created.
  assert.equal(existsSync(join(home, ".pi", "MEMORY.md")), false);
  const second = run(home, ["install", "--harness", "pi"]);
  assert.match(second.out, /already wired/);
  const doc = run(home, ["doctor"]);
  assert.match(doc.out, /pi: .*present/);
});

test("install --harness codex wires AGENTS.md and is idempotent", () => {
  const home = mkdtempSync(join(tmpdir(), "forge-memory-test-"));
  const first = run(home, ["install", "--harness", "codex"]);
  assert.equal(first.status, 0, first.out);
  const target = join(home, ".codex", "AGENTS.md");
  assert.ok(existsSync(target));
  assert.match(readFileSync(target, "utf8"), /forge-memory: shared memory below/);
  const second = run(home, ["install", "--harness", "codex"]);
  assert.match(second.out, /already wired/);
  // Doctor must now report codex ok (exit 0 requires every installed
  // harness wired; only codex is installed in this sandbox's PATH).
  const doc = run(home, ["doctor"]);
  assert.match(doc.out, /codex: .*present/);
});

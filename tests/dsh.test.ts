// DSH adapter: DeepSeek Harness has no native memory file, so
// install wires ~/.dsh/AGENTS.md (global instructions, loaded
// every session) — never ~/.dsh/MEMORY.md, which nothing reads.
// Isolated-HOME subprocess pattern, like the other suites.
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
const MARKER = "forge-memory: shared memory below";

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

test("install --harness dsh wires ~/.dsh/AGENTS.md and never creates MEMORY.md", () => {
  const home = mkdtempSync(join(tmpdir(), "forge-memory-test-"));
  const first = run(home, ["install", "--harness", "dsh"]);
  assert.equal(first.status, 0, first.out);
  const target = join(home, ".dsh", "AGENTS.md");
  assert.ok(existsSync(target));
  assert.match(readFileSync(target, "utf8"), new RegExp(MARKER));
  // DSH reads no ~/.dsh/MEMORY.md on startup — wiring one would
  // be a silent no-op, the Pi trap in DSH clothing.
  assert.equal(existsSync(join(home, ".dsh", "MEMORY.md")), false);
  const second = run(home, ["install", "--harness", "dsh"]);
  assert.match(second.out, /already wired/);
  const doc = run(home, ["doctor"]);
  assert.match(doc.out, /dsh: .*AGENTS\.md present/);
});

test("dsh install keeps user content and uninstall restores it", () => {
  const home = mkdtempSync(join(tmpdir(), "forge-memory-test-"));
  const target = write(home, ".dsh/AGENTS.md", "# my dsh rules\n\nPrefer DeepSeek for summaries.\n");
  assert.equal(run(home, ["install", "--harness", "dsh"]).status, 0);
  assert.match(readFileSync(target, "utf8"), /Prefer DeepSeek/);
  const r = run(home, ["uninstall", "--harness", "dsh"]);
  assert.equal(r.status, 0, r.out);
  assert.equal(readFileSync(target, "utf8"), "# my dsh rules\n\nPrefer DeepSeek for summaries.\n");
});

test("import --harness dsh reads AGENTS.md and plugin memory, deduped", () => {
  const home = mkdtempSync(join(tmpdir(), "forge-memory-test-"));
  write(home, ".dsh/AGENTS.md", "- DSH sessions should keep costs visible per run\n");
  write(home, ".dsh/memory/proj-a/debugging.md", "---\nname: debugging\n---\n\n- Sandbox escapes must fail closed, never open\n");
  const r = run(home, ["import", "--harness", "dsh"]);
  assert.equal(r.status, 0, r.out);
  assert.match(r.out, /dsh .*1 imported/);
  const found = run(home, ["memory", "search", "Sandbox"]);
  assert.match(found.out, /Sandbox escapes must fail closed/);
  const again = run(home, ["import", "--harness", "dsh"]);
  assert.match(again.out, /0 imported/);
});

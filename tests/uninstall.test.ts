// uninstall: the reverse of install — removes the marked forge-memory
// section, keeps the user's own content, deletes files install created.
// Runs the real CLI as a subprocess with an isolated HOME, like
// status.test.ts — never touches the real ~/.forge-memory or harness files.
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

test("uninstall on a never-wired harness changes nothing and creates no store", () => {
  const home = mkdtempSync(join(tmpdir(), "forge-memory-test-"));
  const r = run(home, ["uninstall", "--harness", "claude-code"]);
  assert.equal(r.status, 0, r.out);
  assert.match(r.out, /nothing to remove/);
  assert.equal(existsSync(join(home, ".forge-memory")), false, "uninstall must not create the store");
});

test("uninstall removes the appended section and keeps the user's own content", () => {
  const home = mkdtempSync(join(tmpdir(), "forge-memory-test-"));
  const target = write(home, ".claude/CLAUDE.md", "# my rules\n\nUse tabs.\n");
  assert.equal(run(home, ["install", "--harness", "claude-code"]).status, 0);
  assert.match(readFileSync(target, "utf8"), new RegExp(MARKER));
  const r = run(home, ["uninstall", "--harness", "claude-code"]);
  assert.equal(r.status, 0, r.out);
  assert.match(r.out, /your content kept/);
  const after = readFileSync(target, "utf8");
  assert.equal(after, "# my rules\n\nUse tabs.\n");
  assert.doesNotMatch(after, new RegExp(MARKER));
});

test("uninstall deletes a file install created from scratch", () => {
  const home = mkdtempSync(join(tmpdir(), "forge-memory-test-"));
  mkdirSync(join(home, ".codex"), { recursive: true });
  assert.equal(run(home, ["install", "--harness", "codex"]).status, 0);
  const target = join(home, ".codex", "AGENTS.md");
  assert.equal(existsSync(target), true);
  assert.equal(run(home, ["uninstall", "--harness", "codex"]).status, 0);
  assert.equal(existsSync(target), false, "file holding only the forge-memory section should be gone");
});

test("uninstall --all unwires every installed harness", () => {
  const home = mkdtempSync(join(tmpdir(), "forge-memory-test-"));
  for (const d of [".claude", ".codex", ".pi"]) mkdirSync(join(home, d), { recursive: true });
  assert.equal(run(home, ["install", "--all"]).status, 0);
  const targets = [".claude/CLAUDE.md", ".codex/AGENTS.md", ".pi/agent/pi-hermes-memory/USER.md"];
  for (const t of targets) assert.match(readFileSync(join(home, t), "utf8"), new RegExp(MARKER), t);
  const r = run(home, ["uninstall", "--all"]);
  assert.equal(r.status, 0, r.out);
  for (const t of targets) assert.equal(existsSync(join(home, t)), false, `${t} should be removed`);
});

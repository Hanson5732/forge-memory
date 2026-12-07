// refresh: re-running install after USER.md changes must update the
// marked section in place (not report "already wired" forever), and
// doctor must flag the stale window in between. Runs the real CLI
// as a subprocess with an isolated HOME, like uninstall.test.ts —
// never touches the real ~/.forge-memory or harness files.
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
const MARKER = "<!-- forge-memory: shared memory below";
const FACT = "Hanson now prefers Rust for infra tools";

function run(home: string, args: string[]): { status: number | null; out: string } {
  const env = isolatedEnv(home);
  const r = spawnSync("node", ["src/cli.ts", ...args], { cwd: ROOT, env, encoding: "utf8" });
  return { status: r.status, out: `${r.stdout ?? ""}${r.stderr ?? ""}` };
}

function write(home: string, rel: string, content: string): string {
  const p = join(home, rel);
  mkdirSync(dirname(p), { recursive: true });
  writeFileSync(p, content, "utf8");
  return p;
}

function editUserMd(home: string): void {
  const userMd = join(home, ".forge-memory", "USER.md");
  writeFileSync(userMd, `${readFileSync(userMd, "utf8")}- ${FACT}\n`, "utf8");
}

test("doctor flags a stale section, install refreshes it, doctor goes green", () => {
  const home = mkdtempSync(join(tmpdir(), "forge-memory-test-"));
  const userContent = "# my rules\n\nUse tabs.  \n"; // trailing spaces: prefix must survive byte-for-byte
  const target = write(home, ".claude/CLAUDE.md", userContent);
  assert.equal(run(home, ["install", "--harness", "claude-code"]).status, 0);
  const wired = readFileSync(target, "utf8");
  assert.ok(wired.startsWith("# my rules\n\nUse tabs."), "first install keeps user content");

  editUserMd(home);
  const stale = run(home, ["doctor"]);
  assert.notEqual(stale.status, 0, stale.out);
  assert.match(stale.out, /claude-code: .*out of date/);
  assert.match(stale.out, /re-run: forge-memory install --harness claude-code/);

  const refreshed = run(home, ["install", "--harness", "claude-code"]);
  assert.equal(refreshed.status, 0, refreshed.out);
  assert.match(refreshed.out, /refreshed forge-memory section/);
  const after = readFileSync(target, "utf8");
  const idx = after.indexOf(MARKER);
  assert.equal(after.slice(0, idx), wired.slice(0, wired.indexOf(MARKER)), "content before the marker is byte-for-byte unchanged");
  assert.match(after, new RegExp(FACT));
  assert.equal(after.split(MARKER).length - 1, 1, "exactly one marked section");

  const green = run(home, ["doctor"]);
  assert.match(green.out, /claude-code: .*present/);
  assert.doesNotMatch(green.out, /claude-code: .*out of date/);
});

test("refresh is idempotent: a second install after refresh changes nothing", () => {
  const home = mkdtempSync(join(tmpdir(), "forge-memory-test-"));
  assert.equal(run(home, ["install", "--harness", "codex"]).status, 0);
  editUserMd(home);
  assert.match(run(home, ["install", "--harness", "codex"]).out, /refreshed/);
  const target = join(home, ".codex", "AGENTS.md");
  const afterRefresh = readFileSync(target, "utf8");
  const second = run(home, ["install", "--harness", "codex"]);
  assert.equal(second.status, 0, second.out);
  assert.match(second.out, /already wired/);
  assert.equal(readFileSync(target, "utf8"), afterRefresh, "file unchanged when already up to date");
});

test("refresh works for all four harnesses via install --all", () => {
  const home = mkdtempSync(join(tmpdir(), "forge-memory-test-"));
  const targets: Array<[string, string]> = [
    ["claude-code", ".claude/CLAUDE.md"],
    ["codex", ".codex/AGENTS.md"],
    ["pi", ".pi/agent/pi-hermes-memory/USER.md"],
    ["dsh", ".dsh/AGENTS.md"],
  ];
  for (const [name, rel] of targets) write(home, rel, `# ${name} own notes\n`);
  assert.equal(run(home, ["install", "--all"]).status, 0);
  editUserMd(home);

  const stale = run(home, ["doctor"]);
  assert.notEqual(stale.status, 0, stale.out);
  for (const [name] of targets) assert.match(stale.out, new RegExp(`${name}: .*out of date`), name);

  const refreshed = run(home, ["install", "--all"]);
  assert.equal(refreshed.status, 0, refreshed.out);
  assert.equal((refreshed.out.match(/refreshed forge-memory section/g) ?? []).length, 4, refreshed.out);
  for (const [name, rel] of targets) {
    const content = readFileSync(join(home, rel), "utf8");
    assert.ok(content.startsWith(`# ${name} own notes\n`), `${name}: user content kept`);
    assert.match(content, new RegExp(FACT), `${name}: refreshed with new USER.md`);
  }

  const green = run(home, ["doctor"]);
  for (const [name] of targets) assert.match(green.out, new RegExp(`${name}: .*present`), name);
  assert.doesNotMatch(green.out, /out of date/);
});

test("uninstall still removes a refreshed section cleanly", () => {
  const home = mkdtempSync(join(tmpdir(), "forge-memory-test-"));
  const target = write(home, ".claude/CLAUDE.md", "# my rules\n\nUse tabs.\n");
  assert.equal(run(home, ["install", "--harness", "claude-code"]).status, 0);
  editUserMd(home);
  assert.match(run(home, ["install", "--harness", "claude-code"]).out, /refreshed/);
  const r = run(home, ["uninstall", "--harness", "claude-code"]);
  assert.equal(r.status, 0, r.out);
  assert.equal(readFileSync(target, "utf8"), "# my rules\n\nUse tabs.\n");

  // A file install created from scratch is still deleted after refresh.
  assert.equal(run(home, ["install", "--harness", "codex"]).status, 0);
  editUserMd(home);
  assert.match(run(home, ["install", "--harness", "codex"]).out, /refreshed/);
  assert.equal(run(home, ["uninstall", "--harness", "codex"]).status, 0);
  assert.equal(existsSync(join(home, ".codex", "AGENTS.md")), false);
});

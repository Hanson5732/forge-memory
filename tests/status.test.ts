// status: store summary + wiring state, read-only.
// Runs the real CLI as a subprocess with an isolated HOME, like
// store.test.ts — never touches the real ~/.forge-memory.
import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync } from "node:fs";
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

test("status counts indexed memories and reports the store", () => {
  const home = mkdtempSync(join(tmpdir(), "forge-memory-test-"));
  const empty = run(home, ["status"]);
  assert.equal(empty.status, 0, empty.out);
  assert.match(empty.out, /0 memories indexed/);
  assert.match(empty.out, /\.forge-memory/);
  assert.equal(run(home, ["memory", "add", "Hanson prefers TypeScript for the harness"]).status, 0);
  assert.equal(run(home, ["memory", "add", "target companies include ByteDance and Tencent"]).status, 0);
  const after = run(home, ["status"]);
  assert.equal(after.status, 0, after.out);
  assert.match(after.out, /2 memories indexed/);
  assert.match(after.out, /USER\.md: \d+\/5000 chars/);
});

// homeDir: regression suite for the 2026-12-07 Windows publish
// failure. Node's os.homedir() ignores $HOME on Windows (it reads
// %USERPROFILE%), so suites that only set HOME ran the CLI against
// the developer's real home: counts mismatched the temp fixtures
// and parallel suites collided on the real index.db ("database is
// locked"), which prepublishOnly correctly turned into a blocked
// publish. homeDir() must honour $HOME, and the CLI subprocess
// must follow $HOME even when %USERPROFILE% points elsewhere.
import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { homeDir } from "../src/home.ts";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");

test("homeDir honours an explicit HOME", () => {
  const fake = mkdtempSync(join(tmpdir(), "forge-memory-home-"));
  const prev = process.env.HOME;
  process.env.HOME = fake;
  try {
    assert.equal(homeDir(), fake);
  } finally {
    if (prev === undefined) delete process.env.HOME;
    else process.env.HOME = prev;
  }
});

test("homeDir falls back to os.homedir() without HOME", () => {
  const prev = process.env.HOME;
  delete process.env.HOME;
  try {
    assert.equal(homeDir(), homedir());
  } finally {
    if (prev !== undefined) process.env.HOME = prev;
  }
});

test("CLI store follows HOME even when USERPROFILE points elsewhere", () => {
  const home = mkdtempSync(join(tmpdir(), "forge-memory-home-"));
  const decoy = mkdtempSync(join(tmpdir(), "forge-memory-decoy-"));
  const env = { ...process.env, HOME: home, USERPROFILE: decoy };
  delete env.DSH_HOME;
  const r = spawnSync("node", ["src/cli.ts", "memory", "add", "Windows isolation regression fact"], {
    cwd: ROOT,
    env,
    encoding: "utf8",
  });
  assert.equal(r.status, 0, `${r.stdout ?? ""}${r.stderr ?? ""}`);
  assert.ok(existsSync(join(home, ".forge-memory", "projects", "default", "MEMORY.md")));
  assert.equal(existsSync(join(decoy, ".forge-memory")), false, "USERPROFILE decoy must stay untouched");
});

test("install --all skips adapter-less harnesses instead of failing", () => {
  // Ambient-detection regression: a machine with Cursor installed
  // (home dir present, or CLI on PATH) used to make install --all
  // exit 1 via the stub adapter, failing the refresh suite on
  // developer machines while CI stayed green.
  const home = mkdtempSync(join(tmpdir(), "forge-memory-home-"));
  mkdirSync(join(home, ".cursor"), { recursive: true });
  mkdirSync(join(home, ".codex"), { recursive: true });
  writeFileSync(join(home, ".codex", "AGENTS.md"), "# my codex rules\n", "utf8");
  const env = { ...process.env, HOME: home, USERPROFILE: home };
  delete env.DSH_HOME;
  const r = spawnSync("node", ["src/cli.ts", "install", "--all"], { cwd: ROOT, env, encoding: "utf8" });
  const out = `${r.stdout ?? ""}${r.stderr ?? ""}`;
  assert.equal(r.status, 0, out);
  assert.match(out, /codex: .*forge-memory section/);
  assert.match(out, /cursor: skipped — no adapter yet/);
  const doc = spawnSync("node", ["src/cli.ts", "doctor"], { cwd: ROOT, env, encoding: "utf8" });
  assert.match(`${doc.stdout ?? ""}`, /cursor: .*no adapter yet/);
});

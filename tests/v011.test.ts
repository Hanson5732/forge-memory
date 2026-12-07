// v0.1.1 honesty fix: global import routing, CJK search, short
// CJK entries, USER.md cap reporting, and pre-fix index rebuild.
// Same discipline as the other suites: real CLI subprocess,
// isolated HOME, nothing touches the developer's real files.
import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { DatabaseSync } from "node:sqlite";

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

test("global import lands in USER.md and reaches Codex after install (CHECK A)", () => {
  const home = mkdtempSync(join(tmpdir(), "forge-memory-test-"));
  write(home, ".claude/CLAUDE.md", "- 默认用中文回复，代码注释用英文\n");
  write(home, ".codex/AGENTS.md", "提交前先跑全部测试，这是我自己的内容。\n");
  const imp = run(home, ["import", "--all"]);
  assert.equal(imp.status, 0, imp.out);
  const userMd = readFileSync(join(home, ".forge-memory", "USER.md"), "utf8");
  assert.match(userMd, /默认用中文回复/);
  const inst = run(home, ["install", "--harness", "codex"]);
  assert.equal(inst.status, 0, inst.out);
  const agents = readFileSync(join(home, ".codex", "AGENTS.md"), "utf8");
  // The imported Claude fact is now in Codex's startup context,
  // and the user's own text above the marker is untouched.
  assert.match(agents, /默认用中文回复，代码注释用英文/);
  assert.match(agents, /提交前先跑全部测试，这是我自己的内容。/);
});

test("project import stays in project MEMORY.md, not USER.md", () => {
  const home = mkdtempSync(join(tmpdir(), "forge-memory-test-"));
  write(home, ".codex/memories/build.md", "- Build the sandbox spike before the agent loop\n");
  const imp = run(home, ["import", "--harness", "codex"]);
  assert.equal(imp.status, 0, imp.out);
  assert.match(imp.out, /1 imported/);
  const proj = readFileSync(join(home, ".forge-memory", "projects", "codex", "MEMORY.md"), "utf8");
  assert.match(proj, /sandbox spike/);
  const userMd = readFileSync(join(home, ".forge-memory", "USER.md"), "utf8");
  assert.doesNotMatch(userMd, /sandbox spike/);
});

test("USER.md cap overflow is skipped and reported, in dry run and real run", () => {
  const home = mkdtempSync(join(tmpdir(), "forge-memory-test-"));
  // Pre-fill USER.md to just under the 5,000-char cap.
  write(home, ".forge-memory/USER.md", `# USER.md\n\n- ${"x".repeat(4940)}\n`);
  write(home, ".claude/CLAUDE.md", "- This global fact is far too long to fit under the remaining cap space\n");
  const dry = run(home, ["import"]);
  assert.equal(dry.status, 0, dry.out);
  assert.match(dry.out, /1 skipped \(USER\.md 5000-char cap\)/);
  const real = run(home, ["import", "--harness", "claude-code"]);
  assert.equal(real.status, 0, real.out);
  assert.match(real.out, /0 imported/);
  assert.match(real.out, /1 skipped \(USER\.md 5000-char cap\)/);
  const userMd = readFileSync(join(home, ".forge-memory", "USER.md"), "utf8");
  assert.doesNotMatch(userMd, /far too long/);
  assert.ok(userMd.length <= 5000);
});

test("Chinese substring and mixed queries match; absent words still miss", () => {
  const home = mkdtempSync(join(tmpdir(), "forge-memory-test-"));
  write(home, ".claude/CLAUDE.md", "- 默认用中文回复，代码注释用英文\n- 项目用 Node 24，不引入运行时依赖\n");
  assert.equal(run(home, ["import", "--all"]).status, 0);
  const zh = run(home, ["memory", "search", "中文回复"]);
  assert.match(zh.out, /默认用中文回复，代码注释用英文/);
  const en = run(home, ["memory", "search", "英文"]);
  assert.match(en.out, /代码注释用英文/);
  const mixed = run(home, ["memory", "search", "Node 依赖"]);
  assert.match(mixed.out, /项目用 Node 24/);
  const absent = run(home, ["memory", "search", "韩语"]);
  assert.match(absent.out, /\(no matches\)/);
});

test("short Chinese bullets import instead of being silently dropped", () => {
  const home = mkdtempSync(join(tmpdir(), "forge-memory-test-"));
  write(home, ".claude/CLAUDE.md", "- 提交前先跑测试\n- 回答先给结论\n- 好的\n");
  const imp = run(home, ["import", "--harness", "claude-code"]);
  assert.equal(imp.status, 0, imp.out);
  // 7- and 6-char Chinese sentences count (CJK counts double);
  // the 2-char fragment still does not.
  assert.match(imp.out, /2 found — 2 imported/);
  const found = run(home, ["memory", "search", "结论"]);
  assert.match(found.out, /回答先给结论/);
});

test("pre-v0.1.1 index is rebuilt from Markdown and becomes searchable", () => {
  const home = mkdtempSync(join(tmpdir(), "forge-memory-test-"));
  // Simulate a v0.1.0 store: Markdown entry + old-schema FTS table
  // holding the unsegmented body, no format marker.
  write(home, ".forge-memory/projects/default/MEMORY.md", "# MEMORY.md\n\n- 默认用中文回复，代码注释用英文\n");
  const db = new DatabaseSync(join(home, ".forge-memory", "index.db"));
  db.exec(`CREATE VIRTUAL TABLE memory_fts USING fts5(kind, project, body, tokenize='unicode61')`);
  db.prepare("INSERT INTO memory_fts (kind, project, body) VALUES ('project', 'default', ?)").run(
    "默认用中文回复，代码注释用英文",
  );
  db.close();
  const found = run(home, ["memory", "search", "中文回复"]);
  assert.equal(found.status, 0, found.out);
  assert.match(found.out, /默认用中文回复，代码注释用英文/);
  const status = run(home, ["status"]);
  assert.match(status.out, /1 memory indexed/);
});

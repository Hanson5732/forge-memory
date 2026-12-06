// DSH adapter (v0.1, fourth adapter — added Day 6).
// DeepSeek Harness has NO built-in long-term memory file: nothing
// reads ~/.dsh/MEMORY.md on startup (verified 2026-12-06 against
// DSH docs/blog + plugin layouts; an earlier stub assumed
// MEMORY.md, which would have wired a file nobody reads — the
// same trap as Pi). What DSH always loads is global instructions
// at ~/.dsh/AGENTS.md (the user-owned L0 layer), alongside
// ~/.agents/AGENTS.md and project AGENTS.md/CLAUDE.md.
// Memory plugins exist (dsh-plugin-memory: ~/.dsh/memory/,
// dsh-hybrid-memory: ~/.dsh/hybrid_memory/, @guowenzhang/dsh-memory:
// ~/.dsh/memory/{project}/) but their layouts diverge, so v0.1
// wires the one surface every DSH install reads: ~/.dsh/AGENTS.md.
// Like the other adapters, install() appends a clearly marked
// section and never overwrites the user's own content.
import { existsSync, readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";

export const SECTION = "<!-- forge-memory: shared memory below — edit ~/.forge-memory/USER.md, not this file -->";
export function dshHome(): string {
  return process.env.DSH_HOME ?? join(homedir(), ".dsh");
}
export function dshAgentsMd(): string {
  return join(dshHome(), "AGENTS.md");
}
export function installDsh(sharedUserMd: string): { ok: boolean; detail: string } {
  mkdirSync(dshHome(), { recursive: true });
  const target = dshAgentsMd();
  const suffix = " (DSH loads ~/.dsh/AGENTS.md as global instructions every session; no memory plugin needed)";
  if (!existsSync(target)) {
    writeFileSync(target, `${SECTION}\n\n${sharedUserMd}\n`, "utf8");
    return { ok: true, detail: `created ${target}${suffix}` };
  }
  const existing = readFileSync(target, "utf8");
  if (existing.includes(SECTION)) return { ok: true, detail: `${target} already wired${suffix}` };
  writeFileSync(target, `${existing.trimEnd()}\n\n${SECTION}\n\n${sharedUserMd}\n`, "utf8");
  return { ok: true, detail: `appended forge-memory section to ${target} (your content kept)${suffix}` };
}

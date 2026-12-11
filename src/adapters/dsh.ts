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
// section (see section.ts), refreshes it in place when USER.md
// changes, and never overwrites the user's own content.
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { homeDir } from "../home.ts";
import { wireSection } from "../section.ts";

export { SECTION } from "../section.ts";
export function dshHome(): string {
  return process.env.DSH_HOME ?? join(homeDir(), ".dsh");
}
export function dshAgentsMd(): string {
  return join(dshHome(), "AGENTS.md");
}
export function installDsh(sharedUserMd: string): { ok: boolean; detail: string } {
  mkdirSync(dshHome(), { recursive: true });
  const suffix = " (wired into ~/.dsh/AGENTS.md, DSH's global instructions file; DSH loads it every session — verified on-machine with the canary test (DSH 0.2.0-rc.2) — no memory plugin needed)";
  const r = wireSection(dshAgentsMd(), sharedUserMd);
  return { ok: r.ok, detail: `${r.detail}${suffix}` };
}

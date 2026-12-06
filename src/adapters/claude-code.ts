// Claude Code adapter (v0.1, first of Claude Code → Codex → Pi).
// Claude Code reads CLAUDE.md at session start (first 200 lines / 25 KB).
// install() links the shared USER.md content into ~/.claude/CLAUDE.md
// without overwriting a user's existing file — it appends a clearly
// marked forge-memory section, or reports a conflict for `doctor`.
import { existsSync, readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";

export const SECTION = "<!-- forge-memory: shared memory below — edit ~/.forge-memory/USER.md, not this file -->";
export function claudeHome(): string {
  return join(homedir(), ".claude");
}
export function installClaudeCode(sharedUserMd: string): { ok: boolean; detail: string } {
  const home = claudeHome();
  mkdirSync(home, { recursive: true });
  const target = join(home, "CLAUDE.md");
  if (!existsSync(target)) {
    writeFileSync(target, `${SECTION}\n\n${sharedUserMd}\n`, "utf8");
    return { ok: true, detail: `created ${target}` };
  }
  const existing = readFileSync(target, "utf8");
  if (existing.includes(SECTION)) return { ok: true, detail: `${target} already wired` };
  writeFileSync(target, `${existing.trimEnd()}\n\n${SECTION}\n\n${sharedUserMd}\n`, "utf8");
  return { ok: true, detail: `appended forge-memory section to ${target} (your content kept)` };
}

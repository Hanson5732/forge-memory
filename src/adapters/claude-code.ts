// Claude Code adapter (v0.1, first of Claude Code → Codex → Pi).
// Claude Code reads CLAUDE.md at session start (first 200 lines / 25 KB).
// install() wires the shared USER.md content into ~/.claude/CLAUDE.md
// as a marked section (see section.ts): appended without overwriting
// the user's file, refreshed in place when USER.md changes.
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { homeDir } from "../home.ts";
import { wireSection } from "../section.ts";

export { SECTION } from "../section.ts";
export function claudeHome(): string {
  return join(homeDir(), ".claude");
}
export function installClaudeCode(sharedUserMd: string): { ok: boolean; detail: string } {
  const home = claudeHome();
  mkdirSync(home, { recursive: true });
  return wireSection(join(home, "CLAUDE.md"), sharedUserMd);
}

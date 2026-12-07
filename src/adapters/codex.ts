// Codex adapter (v0.1, second of Claude Code → Codex → Pi).
// Codex reads AGENTS.md; install() wires the shared USER.md content
// into ~/.codex/AGENTS.md as a marked section (see section.ts):
// appended without overwriting the user's file, refreshed in place
// when USER.md changes. Mirrors claude-code.ts.
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { homeDir } from "../home.ts";
import { wireSection } from "../section.ts";

export { SECTION } from "../section.ts";
export function codexHome(): string {
  return join(homeDir(), ".codex");
}
export function installCodex(sharedUserMd: string): { ok: boolean; detail: string } {
  const home = codexHome();
  mkdirSync(home, { recursive: true });
  return wireSection(join(home, "AGENTS.md"), sharedUserMd);
}

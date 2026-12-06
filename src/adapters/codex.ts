// Codex adapter (v0.1, second of Claude Code → Codex → Pi).
// Codex reads AGENTS.md; install() appends the shared USER.md content
// into ~/.codex/AGENTS.md without overwriting a user's existing file —
// it appends a clearly marked forge-memory section, or reports already
// wired when the marker is present. Mirrors claude-code.ts.
import { existsSync, readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";

export const SECTION = "<!-- forge-memory: shared memory below — edit ~/.forge-memory/USER.md, not this file -->";
export function codexHome(): string {
  return join(homedir(), ".codex");
}
export function installCodex(sharedUserMd: string): { ok: boolean; detail: string } {
  const home = codexHome();
  mkdirSync(home, { recursive: true });
  const target = join(home, "AGENTS.md");
  if (!existsSync(target)) {
    writeFileSync(target, `${SECTION}\n\n${sharedUserMd}\n`, "utf8");
    return { ok: true, detail: `created ${target}` };
  }
  const existing = readFileSync(target, "utf8");
  if (existing.includes(SECTION)) return { ok: true, detail: `${target} already wired` };
  writeFileSync(target, `${existing.trimEnd()}\n\n${SECTION}\n\n${sharedUserMd}\n`, "utf8");
  return { ok: true, detail: `appended forge-memory section to ${target} (your content kept)` };
}

// forge-memory uninstall: the reverse of `install`. Removes the marked
// shared-memory section that install appended to each harness file.
//   - Your own content before the marker is kept untouched.
//   - If the file only held the forge-memory section, the file is deleted.
//   - Your memory store (~/.forge-memory) is never touched: uninstall only
//     unwires the harness files. Delete the store by hand if you want it gone.
//   - Never creates the store either: no ensureStore() here, so running
//     `uninstall` on a machine without forge-memory changes nothing.
import { existsSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { SECTION as CLAUDE_SECTION, claudeHome } from "./adapters/claude-code.ts";
import { SECTION as CODEX_SECTION, codexHome } from "./adapters/codex.ts";
import { SECTION as PI_SECTION, piUserMd } from "./adapters/pi.ts";
import { SECTION as DSH_SECTION, dshAgentsMd } from "./adapters/dsh.ts";

function targetFor(name: string): { file: string; section: string } | null {
  if (name === "claude-code") return { file: join(claudeHome(), "CLAUDE.md"), section: CLAUDE_SECTION };
  if (name === "codex") return { file: join(codexHome(), "AGENTS.md"), section: CODEX_SECTION };
  if (name === "pi") return { file: piUserMd(), section: PI_SECTION };
  if (name === "dsh") return { file: dshAgentsMd(), section: DSH_SECTION };
  return null;
}

export function uninstallOne(name: string): { ok: boolean; detail: string } {
  const t = targetFor(name);
  if (!t) return { ok: false, detail: `no adapter yet for ${name} — OpenCode / Cursor / Gemini are stubs in src/adapters/` };
  if (!existsSync(t.file)) return { ok: true, detail: `${t.file} not wired — nothing to remove` };
  const content = readFileSync(t.file, "utf8");
  const idx = content.indexOf(t.section);
  if (idx === -1) return { ok: true, detail: `no forge-memory section in ${t.file} — your content untouched` };
  // install() always appends the section last, so everything from the
  // marker onward is ours; everything before it is the user's.
  const kept = content.slice(0, idx).trimEnd();
  if (!kept) {
    rmSync(t.file);
    return { ok: true, detail: `removed ${t.file} (it only held the forge-memory section)` };
  }
  writeFileSync(t.file, `${kept}\n`, "utf8");
  return { ok: true, detail: `removed forge-memory section from ${t.file} (your content kept)` };
}

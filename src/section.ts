// The marked forge-memory section every adapter wires into a harness
// file. One shared implementation so install, doctor and uninstall
// all agree on what "the section" is:
//   - It starts at the SECTION marker and runs to end of file
//     (install always appends it last; uninstall cuts from the
//     marker onward, import stops reading at the marker).
//   - Its canonical rendering is renderSection(sharedUserMd).
//   - Staleness is an exact string comparison against that
//     rendering: install writes exactly this text, so any deviation
//     means the file no longer matches the current USER.md. Exact
//     comparison keeps refresh deterministic and idempotent —
//     after a refresh the file matches byte-for-byte, so the next
//     install is a no-op.
import { existsSync, readFileSync, writeFileSync } from "node:fs";

export const SECTION = "<!-- forge-memory: shared memory below — edit ~/.forge-memory/USER.md, not this file -->";

export function renderSection(sharedUserMd: string): string {
  return `${SECTION}\n\n${sharedUserMd}\n`;
}

export type SectionState = "absent" | "fresh" | "stale";

export function sectionState(content: string, sharedUserMd: string): SectionState {
  const idx = content.indexOf(SECTION);
  if (idx === -1) return "absent";
  return content.slice(idx) === renderSection(sharedUserMd) ? "fresh" : "stale";
}

// Wire the shared memory into one harness file:
//   - no file yet        → create it holding only the section
//   - file, no marker    → append the section (user content kept)
//   - marker, fresh      → no-op, already wired and up to date
//   - marker, stale      → replace only the marked section in
//     place; everything before the marker is preserved
//     byte-for-byte (no trimming on this path)
export function wireSection(target: string, sharedUserMd: string): { ok: boolean; detail: string } {
  if (!existsSync(target)) {
    writeFileSync(target, renderSection(sharedUserMd), "utf8");
    return { ok: true, detail: `created ${target}` };
  }
  const existing = readFileSync(target, "utf8");
  const idx = existing.indexOf(SECTION);
  if (idx === -1) {
    writeFileSync(target, `${existing.trimEnd()}\n\n${renderSection(sharedUserMd)}`, "utf8");
    return { ok: true, detail: `appended forge-memory section to ${target} (your content kept)` };
  }
  if (sectionState(existing, sharedUserMd) === "fresh") {
    return { ok: true, detail: `${target} already wired (up to date)` };
  }
  writeFileSync(target, existing.slice(0, idx) + renderSection(sharedUserMd), "utf8");
  return { ok: true, detail: `refreshed forge-memory section in ${target} (your content kept)` };
}

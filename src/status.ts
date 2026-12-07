// forge-memory status: a quick state summary (distinct from `doctor`,
// which is a health check with an exit code). Shows the store, how many
// memories are indexed, the USER.md size vs its cap, and per-harness
// wiring state. Read-only: it never writes a harness file.
import { doctor, type DoctorLine } from "./doctor.ts";
import { countMemories, coreSize, ensureStore, MAX_CORE_CHARS, STORE_DIR, USER_MD } from "./store.ts";

export interface Status {
  store: string;
  userMdChars: number;
  maxChars: number;
  memories: number;
  harnesses: DoctorLine[];
}

export function status(): Status {
  ensureStore();
  return {
    store: STORE_DIR,
    userMdChars: coreSize(USER_MD),
    maxChars: MAX_CORE_CHARS,
    memories: countMemories(),
    harnesses: doctor(),
  };
}

export function formatStatus(s: Status): string[] {
  const lines = [
    `store: ${s.store}`,
    `USER.md: ${s.userMdChars}/${s.maxChars} chars · ${s.memories} memor${s.memories === 1 ? "y" : "ies"} indexed`,
  ];
  for (const h of s.harnesses) {
    if (h.name === "store") continue;
    const mark = h.status === "ok" ? "✓" : h.status === "not-installed" || h.status === "unsupported" ? "·" : "✗";
    lines.push(`${mark} ${h.name}: ${h.detail}`);
  }
  return lines;
}

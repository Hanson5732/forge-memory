// forge-memory doctor: one line per harness + store health.
// Exit 0 only when every installed harness has a memory file wired.
import { existsSync } from "node:fs";
import { join } from "node:path";
import { detect } from "./detect.ts";
import { piUserMd } from "./adapters/pi.ts";
import { coreSize, ensureStore, MAX_CORE_CHARS, STORE_DIR, USER_MD } from "./store.ts";

export interface DoctorLine {
  name: string;
  status: "ok" | "missing" | "not-installed" | "oversize";
  detail: string;
}

export function doctor(): DoctorLine[] {
  ensureStore();
  const lines: DoctorLine[] = [];
  const userSize = coreSize(USER_MD);
  lines.push({
    name: "store",
    status: userSize > MAX_CORE_CHARS ? "oversize" : "ok",
    detail: `${STORE_DIR} USER.md ${userSize}/${MAX_CORE_CHARS} chars`,
  });
  for (const h of detect()) {
    if (!h.installed) {
      lines.push({ name: h.name, status: "not-installed", detail: "not found (no CLI, no home dir)" });
      continue;
    }
    // v0.1: the shared file is the source of truth; adapters symlink/copy
    // it into each harness home on `install`. Doctor checks the link target.
    // Exception: Pi has no native memory file — ~/.pi/MEMORY.md is never
    // read. The Pi adapter writes into the pi-hermes-memory extension's
    // USER.md, so doctor checks that path instead (see adapters/pi.ts).
    const target = h.name === "pi" ? piUserMd() : join(h.home, h.memoryFile);
    lines.push({
      name: h.name,
      status: existsSync(target) ? "ok" : "missing",
      detail: existsSync(target) ? `${target} present` : `${target} not wired yet — run: forge-memory install --harness ${h.name}`,
    });
  }
  return lines;
}

// forge-memory doctor: one line per harness + store health.
// Exit 0 only when every installed harness is wired with a fresh
// section: a harness whose marked section no longer matches the
// current USER.md is "stale" (wired but out of date) and fails,
// with the fix — re-run install, which refreshes it in place.
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { detect } from "./detect.ts";
import { piUserMd } from "./adapters/pi.ts";
import { dshAgentsMd } from "./adapters/dsh.ts";
import { sectionState } from "./section.ts";
import { coreSize, ensureStore, MAX_CORE_CHARS, STORE_DIR, USER_MD } from "./store.ts";

export interface DoctorLine {
  name: string;
  status: "ok" | "missing" | "not-installed" | "oversize" | "stale" | "unsupported";
  detail: string;
}

// Harnesses with a real adapter wire the marked section;
// OpenCode / Cursor / Gemini have no adapter yet and report as
// "unsupported" instead of failing the health check.
const WIRED = new Set(["claude-code", "codex", "pi", "dsh"]);

export function doctor(): DoctorLine[] {
  ensureStore();
  const lines: DoctorLine[] = [];
  const userSize = coreSize(USER_MD);
  lines.push({
    name: "store",
    status: userSize > MAX_CORE_CHARS ? "oversize" : "ok",
    detail: `${STORE_DIR} USER.md ${userSize}/${MAX_CORE_CHARS} chars`,
  });
  const shared = readFileSync(USER_MD, "utf8");
  for (const h of detect()) {
    if (!h.installed) {
      lines.push({ name: h.name, status: "not-installed", detail: "not found (no CLI, no home dir)" });
      continue;
    }
    // No adapter yet: we cannot wire it, so it must not fail the
    // health check forever. Report it plainly as unsupported.
    if (!WIRED.has(h.name)) {
      lines.push({ name: h.name, status: "unsupported", detail: `detected (via ${h.via}) — no adapter yet (planned), not wired` });
      continue;
    }
    // Doctor checks the file install wires. Exceptions to the plain
    // home/memoryFile join: Pi has no native memory file —
    // ~/.pi/MEMORY.md is never read, so the Pi adapter writes into
    // the pi-hermes-memory extension's USER.md (adapters/pi.ts);
    // DSH likewise wires ~/.dsh/AGENTS.md, honouring $DSH_HOME
    // (adapters/dsh.ts).
    const target = h.name === "pi" ? piUserMd() : h.name === "dsh" ? dshAgentsMd() : join(h.home, h.memoryFile);
    if (!existsSync(target)) {
      lines.push({
        name: h.name,
        status: "missing",
        detail: `${target} not wired yet — run: forge-memory install --harness ${h.name}`,
      });
      continue;
    }
    if (WIRED.has(h.name) && sectionState(readFileSync(target, "utf8"), shared) === "stale") {
      lines.push({
        name: h.name,
        status: "stale",
        detail: `${target} wired but out of date — re-run: forge-memory install --harness ${h.name}`,
      });
      continue;
    }
    lines.push({ name: h.name, status: "ok", detail: `${target} present` });
  }
  return lines;
}

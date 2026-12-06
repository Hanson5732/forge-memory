// Detect which harnesses are actually installed on this machine.
// Paths are the documented per-harness homes; a harness counts as
// "installed" when its CLI is on PATH or its home directory exists.
import { existsSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { execFileSync } from "node:child_process";

export interface Harness {
  name: string;
  cli: string;
  home: string;
  memoryFile: string;
  installed: boolean;
  via: "cli" | "home" | "none";
}

export const HARNESSES: Array<Omit<Harness, "installed" | "via">> = [
  { name: "claude-code", cli: "claude", home: join(homedir(), ".claude"), memoryFile: "CLAUDE.md" },
  { name: "codex", cli: "codex", home: join(homedir(), ".codex"), memoryFile: "AGENTS.md" },
  { name: "pi", cli: "pi", home: join(homedir(), ".pi"), memoryFile: "MEMORY.md" },
  // DSH has no native memory file; ~/.dsh/AGENTS.md is the global
  // instructions file it always loads (see adapters/dsh.ts).
  { name: "dsh", cli: "dsh", home: join(homedir(), ".dsh"), memoryFile: "AGENTS.md" },
  { name: "opencode", cli: "opencode", home: join(homedir(), ".config", "opencode"), memoryFile: "AGENTS.md" },
  { name: "cursor", cli: "cursor", home: join(homedir(), ".cursor"), memoryFile: ".cursorrules" },
  { name: "gemini", cli: "gemini", home: join(homedir(), ".gemini"), memoryFile: "GEMINI.md" },
];

function onPath(cli: string): boolean {
  try {
    execFileSync("which", [cli], { stdio: "ignore" });
    return true;
  } catch {
    return false;
  }
}

export function detect(): Harness[] {
  return HARNESSES.map((h) => {
    const cli = onPath(h.cli);
    const home = existsSync(h.home);
    return {
      ...h,
      installed: cli || home,
      via: cli ? "cli" : home ? "home" : "none",
    };
  });
}

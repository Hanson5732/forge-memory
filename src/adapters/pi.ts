// Pi adapter (v0.1, third of Claude Code → Codex → Pi).
// Pi has NO native memory file: vanilla Pi forgets everything between
// sessions, and ~/.pi/MEMORY.md is never read. Memory only works via an
// extension, and the layouts differ per extension:
//   - pi-hermes-memory (the mature one, ~30.5k/mo npm downloads, 732
//     tests): global memory at ~/.pi/agent/pi-hermes-memory/, with
//     USER.md (user profile, 5,000-char cap) + MEMORY.md.
//   - pi-memory / @pify/memory: ~/.pi/agent/memory/MEMORY.md.
// We write the shared USER.md into the pi-hermes-memory USER.md slot:
// same file, same semantics (global user profile), same 5,000-char cap
// as forge-memory's own store. It only takes effect if the user has the
// pi-hermes-memory extension installed — installPi() says so in its
// detail string instead of pretending vanilla Pi will read it.
// Like the other adapters, install() never overwrites existing content:
// it appends a clearly marked section, or reports already wired.
import { existsSync, readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";

export const SECTION = "<!-- forge-memory: shared memory below — edit ~/.forge-memory/USER.md, not this file -->";
export function piHome(): string {
  return join(homedir(), ".pi");
}
export function piMemoryDir(): string {
  return join(piHome(), "agent", "pi-hermes-memory");
}
export function piUserMd(): string {
  return join(piMemoryDir(), "USER.md");
}
export function installPi(sharedUserMd: string): { ok: boolean; detail: string } {
  const dir = piMemoryDir();
  mkdirSync(dir, { recursive: true });
  const target = piUserMd();
  const suffix = " (read by the pi-hermes-memory extension — install it in Pi for this to take effect)";
  if (!existsSync(target)) {
    writeFileSync(target, `${SECTION}\n\n${sharedUserMd}\n`, "utf8");
    return { ok: true, detail: `created ${target}${suffix}` };
  }
  const existing = readFileSync(target, "utf8");
  if (existing.includes(SECTION)) return { ok: true, detail: `${target} already wired${suffix}` };
  writeFileSync(target, `${existing.trimEnd()}\n\n${SECTION}\n\n${sharedUserMd}\n`, "utf8");
  return { ok: true, detail: `appended forge-memory section to ${target} (your content kept)${suffix}` };
}

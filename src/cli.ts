#!/usr/bin/env node
// forge-memory CLI v0.1 skeleton: detect / doctor / install (dry-run by
// default until the user confirms) / memory add + search.
// Run with Node 22.18+: `node src/cli.ts doctor` — no build step, no deps.
import { readFileSync } from "node:fs";
import { detect } from "./detect.ts";
import { doctor } from "./doctor.ts";
import { addMemory, ensureStore, searchMemory, USER_MD } from "./store.ts";
import { installClaudeCode } from "./adapters/claude-code.ts";
import { installCodex } from "./adapters/codex.ts";
import { installPi } from "./adapters/pi.ts";
import { installDsh } from "./adapters/dsh.ts";
import { uninstallOne } from "./uninstall.ts";
import { formatStatus, status } from "./status.ts";
import { allSources, formatReport, importFile, importSources, sourcesFor } from "./import.ts";

const [cmd, ...rest] = process.argv.slice(2);

function usage(): void {
  console.log(`forge-memory 0.1.2 — one-command shared memory for agent harnesses
Usage:
  forge-memory doctor                 check store + each harness
  forge-memory status                 show store, memory count + wiring
  forge-memory detect                 list installed harnesses
  forge-memory install --all          wire shared memory into every installed harness
  forge-memory install --harness codex  wire one harness (claude-code | codex | pi | dsh)
  forge-memory uninstall --all        remove the forge-memory section from every installed harness
  forge-memory uninstall --harness codex  unwire one harness (your memory store is kept)
  forge-memory import                 preview existing harness memory (dry run, changes nothing)
  forge-memory import --all           import CLAUDE.md / AGENTS.md / project memory into the shared store
  forge-memory import --harness codex   import from one harness (deduped, secret-scanned)
  forge-memory import --file notes.md   import one Markdown file
  forge-memory memory add <text>      add a project memory (secret-scanned)
  forge-memory memory search <query>  full-text search (SQLite FTS5)`);
}

if (cmd === "detect") {
  for (const h of detect()) console.log(`${h.installed ? "✓" : "·"} ${h.name} (${h.via}) ${h.home}`);
} else if (cmd === "status") {
  for (const l of formatStatus(status())) console.log(l);
} else if (cmd === "doctor") {
  const lines = doctor();
  for (const l of lines) console.log(`${l.status === "ok" ? "✓" : l.status === "not-installed" || l.status === "unsupported" ? "·" : "✗"} ${l.name}: ${l.detail}`);
  process.exitCode = lines.some((l) => l.status === "missing" || l.status === "oversize" || l.status === "stale") ? 1 : 0;
} else if (cmd === "install") {
  ensureStore();
  const shared = readFileSync(USER_MD, "utf8");
  const installOne = (name: string): { ok: boolean; detail: string } => {
    if (name === "claude-code") return installClaudeCode(shared);
    if (name === "codex") return installCodex(shared);
    if (name === "pi") return installPi(shared);
    if (name === "dsh") return installDsh(shared);
    return { ok: false, detail: `no adapter yet for ${name} — OpenCode / Cursor / Gemini are stubs in src/adapters/` };
  };
  const report = (name: string): void => {
    const r = installOne(name);
    console.log(`${r.ok ? "✓" : "✗"} ${name}: ${r.detail}`);
    if (!r.ok) process.exitCode = 1;
  };
  // --harness <name> (or --harness=<name>): wire one harness.
  // This is the command `doctor` tells the user to run, so it must work.
  const harnessFlag = rest.find((a) => a === "--harness" || a.startsWith("--harness="));
  if (harnessFlag) {
    const name = harnessFlag.includes("=")
      ? harnessFlag.split("=")[1]
      : rest[rest.indexOf("--harness") + 1];
    if (!name) {
      console.error("usage: forge-memory install --harness <claude-code|codex|pi|dsh>");
      process.exitCode = 2;
    } else {
      report(name);
    }
  } else if (rest.includes("--all")) {
    // Only wire harnesses actually installed on this machine; creating
    // ~/.claude etc. for tools the user never installed would be noise.
    // Harnesses without an adapter yet (OpenCode / Cursor / Gemini)
    // are skipped, not failures: "--all" means every supported
    // harness, and a stub being installed must not fail the run.
    const supported = new Set(["claude-code", "codex", "pi", "dsh"]);
    const installed = detect().filter((h) => h.installed).map((h) => h.name);
    if (installed.length === 0) console.log("No supported harness detected — nothing installed.");
    for (const name of installed) {
      if (supported.has(name)) report(name);
      else console.log(`· ${name}: skipped — no adapter yet (planned)`);
    }
  } else {
    console.log("Dry run: pass --all to wire every installed harness, or --harness <name> for one. Nothing changed.");
  }
} else if (cmd === "uninstall") {
  // Mirror of `install`: --harness <name> or --all. Never touches the
  // ~/.forge-memory store itself — only the marked section in each file.
  const report = (name: string): void => {
    const r = uninstallOne(name);
    console.log(`${r.ok ? "✓" : "✗"} ${name}: ${r.detail}`);
    if (!r.ok) process.exitCode = 1;
  };
  const harnessFlag = rest.find((a) => a === "--harness" || a.startsWith("--harness="));
  if (harnessFlag) {
    const name = harnessFlag.includes("=")
      ? harnessFlag.split("=")[1]
      : rest[rest.indexOf("--harness") + 1];
    if (!name) {
      console.error("usage: forge-memory uninstall --harness <claude-code|codex|pi|dsh>");
      process.exitCode = 2;
    } else {
      report(name);
      console.log("Note: ~/.forge-memory (your memory store) is kept.");
    }
  } else if (rest.includes("--all")) {
    // Mirror install --all: adapter-less harnesses are skipped,
    // not failures.
    const supported = new Set(["claude-code", "codex", "pi", "dsh"]);
    const installed = detect().filter((h) => h.installed).map((h) => h.name);
    if (installed.length === 0) console.log("No supported harness detected — nothing to remove.");
    for (const name of installed) {
      if (supported.has(name)) report(name);
      else console.log(`· ${name}: skipped — no adapter yet (planned)`);
    }
    if (installed.length > 0) console.log("Note: ~/.forge-memory (your memory store) is kept.");
  } else {
    console.log("Dry run: pass --all to remove the forge-memory section from every installed harness, or --harness <name> for one. Nothing changed.");
  }
} else if (cmd === "import") {
  // Migration in: pull existing CLAUDE.md / AGENTS.md / project
  // memory into the shared store. No flag = dry-run preview that
  // creates nothing, mirroring install/uninstall. Sources are
  // read-only; dedupe + secret scan live in src/import.ts.
  const fileFlag = rest.find((a) => a === "--file" || a.startsWith("--file="));
  const harnessFlag = rest.find((a) => a === "--harness" || a.startsWith("--harness="));
  const flagValue = (flag: string): string | undefined =>
    flag.includes("=") ? flag.split("=")[1] : rest[rest.indexOf(flag) + 1];
  const show = (reports: ReturnType<typeof importSources>, dryRun: boolean): void => {
    if (reports.length === 0) console.log("No importable memory files found — nothing to import.");
    for (const r of reports) console.log(`${dryRun ? "·" : "✓"} ${formatReport(r, dryRun)}`);
  };
  if (fileFlag) {
    const file = flagValue(fileFlag);
    if (!file) {
      console.error("usage: forge-memory import --file <path.md>");
      process.exitCode = 2;
    } else {
      try {
        show(importFile(file, false), false);
      } catch {
        console.error(`✗ cannot read ${file}`);
        process.exitCode = 1;
      }
    }
  } else if (harnessFlag) {
    const name = flagValue(harnessFlag);
    const sources = name ? sourcesFor(name) : null;
    if (!name) {
      console.error("usage: forge-memory import --harness <claude-code|codex|pi|dsh>");
      process.exitCode = 2;
    } else if (sources === null) {
      console.error(`✗ no importer yet for ${name} — OpenCode / Cursor / Gemini are stubs in src/adapters/`);
      process.exitCode = 1;
    } else {
      show(importSources(sources, false), false);
    }
  } else if (rest.includes("--all")) {
    show(importSources(allSources(), false), false);
  } else {
    show(importSources(allSources(), true), true);
    console.log("Dry run: pass --all to import, or --harness <name> / --file <path> for one source. Nothing changed.");
  }
} else if (cmd === "memory" && rest[0] === "add") {
  const text = rest.slice(1).join(" ");
  if (!text) { console.error("usage: forge-memory memory add <text>"); process.exitCode = 2; }
  else {
    const r = addMemory(text);
    console.log(r.ok ? "✓ saved to ~/.forge-memory/" : `✗ ${r.reason}`);
    process.exitCode = r.ok ? 0 : 1;
  }
} else if (cmd === "memory" && rest[0] === "search") {
  const q = rest.slice(1).join(" ");
  const rows = searchMemory(q);
  if (rows.length === 0) console.log("(no matches)");
  for (const row of rows) console.log(`- [${row.project}] ${row.body}`);
} else {
  usage();
  process.exitCode = cmd ? 2 : 0;
}

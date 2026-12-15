# forge-memory

Shared memory for coding agents. One command wires Claude Code, Codex, Pi and DSH to the same memory store, so a fact you teach one tool is remembered by the others.

[中文文档](README.zh-CN.md)

## The problem

Every coding agent keeps its own memory file. Claude Code reads `CLAUDE.md`, Codex and DSH read `AGENTS.md`, Pi needs a plugin. Switch tools and the new one knows nothing about you: your language preference, your project rules, the things you already explained twice. The usual fix is copying text between files by hand, and the copies drift apart within a week.

## What forge-memory does

forge-memory keeps one shared store in `~/.forge-memory/`: a global `USER.md` for facts about you (capped at 5,000 characters so it stays cheap to load) and a `MEMORY.md` per project. Storage is plain Markdown with a SQLite FTS index for search. No server, no account, works offline.

- **One-command wiring.** `install --all` detects which harnesses you have and appends a marked section to the file each one actually reads at startup. Your own text above the marker is kept byte-for-byte. Re-running install refreshes the section in place when the memory changed; `doctor` tells you when a section is stale.
- **Import what you already have.** `import` previews first and creates nothing. It collects entries from your existing `CLAUDE.md` / `AGENTS.md` and harness memory files, skips exact duplicates (re-running is a no-op), and blocks entries that look like secrets, reporting only the pattern name, never the secret itself. Source files are never modified.
- **Chinese search that works.** Full-text search tokenizes CJK text per character, so `memory search 中文回复` finds "默认用中文回复". Most FTS setups silently fail on spaceless Chinese; this one was built and tested for it.
- **Clean exit.** `uninstall` removes only the marked section. Your files go back to your own text, and the memory store stays where it is.
- **DSH without a plugin.** DSH has no native memory file, so the adapter wires `~/.dsh/AGENTS.md`, which DSH loads every session. Verified on a real machine with a canary test (DSH 0.2.0-rc.2).

## How it compares

Cross-harness memory already exists. The differences are in what you have to install and maintain:

- **memsearch** does semantic search across harnesses, but the first run downloads an embedding model of about 558 MB, and you need Python and Milvus configured, with a separate install per platform.
- **pi-hermes-memory** is mature and well tested, but it only serves Pi.
- **harnmem** shares a Markdown store across harnesses, but each harness is wired up manually.
- **One-way migration tools** (including Codex's built-in import) copy memory once. After that the copies drift again.

forge-memory's bet is the opposite of memsearch's: no model download, no database server, no per-platform setup. One `npx` command, zero runtime dependencies, Markdown you can read and diff. The trade-off is honest: search is keyword-based FTS, not semantic. If you need vector recall over a huge memory corpus, use memsearch. If you want your four tools to stop forgetting you, this is the smaller tool.

## Requirements

- Node.js >= 22.18 (uses the built-in `node:sqlite`; nothing else to install)
- Zero runtime dependencies. No Docker, no API key, no network needed after install
- macOS, Linux or Windows
- Supported harnesses: Claude Code, Codex, DSH, and Pi (Pi has no native memory file, so its adapter writes to the pi-hermes-memory extension's `USER.md` and needs that extension installed). OpenCode and Cursor adapters are planned, not built yet; `--all` skips them instead of failing.

## Commands

Install and wire every harness you have:

```shell
npx forge-memory-cli install --all
npx forge-memory-cli doctor
```

Bring in memory you already wrote. Preview first, it changes nothing:

```shell
npx forge-memory-cli import          # dry run: shows what would be imported, blocks secrets
npx forge-memory-cli import --all    # actually import; safe to re-run, duplicates are skipped
npx forge-memory-cli install --all   # push the shared memory into every harness
```

Day to day:

```shell
npx forge-memory-cli memory search 中文回复   # full-text search, Chinese substrings match
npx forge-memory-cli status                   # store size, which harnesses are wired
npx forge-memory-cli doctor                   # flags stale wiring; re-run install to refresh
npx forge-memory-cli uninstall --all          # remove the marked sections, keep your text and store
```

Every command also takes `--harness <name>` to act on one harness. The npm package is `forge-memory-cli`; the command it installs is `forge-memory`. To run from source instead:

```shell
git clone https://github.com/Hanson5732/forge-memory
cd forge-memory
node src/cli.ts install --all
```

## Demo

![Import preview: secret blocked, nothing created](docs/demo/beat-1.svg)

![One command wires every harness](docs/demo/beat-3.svg)

Full walkthrough, six beats with transcript: [docs/demo.md](docs/demo.md). The screenshots are real output from the published package in an isolated home directory.

## Notes

- Refresh is manual: edit `USER.md`, re-run `install`. There is no file watching or auto-sync.
- Secret scanning is regex-based. It catches known key formats before they land in memory; it is a guardrail, not a security boundary.
- MIT licensed.

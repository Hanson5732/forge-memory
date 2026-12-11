# forge-memory

One-command shared memory for your coding agent harnesses.

```bash
# Node >= 22.18, zero runtime dependencies:
npx forge-memory-cli install --all
npx forge-memory-cli doctor
# or run from source: node src/cli.ts install --all
```

Write a global fact in any harness, run `import` + `install` once, and every other harness remembers it at next startup — no more hand-copying `CLAUDE.md` / `AGENTS.md`.

- **Zero heavy dependencies:** Markdown + SQLite FTS only. No Milvus, no 558 MB embedding model, no Docker, no API key. Works offline.
- **One CLI:** auto-detects installed Claude Code / Codex / Pi / DSH, installs the same shared memory into each, imports existing memory files into the shared store with dedupe, and `doctor` verifies the wiring. OpenCode and Cursor adapters are planned, not built yet.
- **Chinese-first:** Chinese README and demo first; DSH is a first-class adapter; Chinese full-text search matches substrings (`memory search 中文回复` finds "默认用中文回复"). See [README.zh-CN.md](README.zh-CN.md).

## Demo (90 seconds)

![Import preview: secret blocked, nothing created](docs/demo/beat-1.svg)

![One command wires every harness](docs/demo/beat-3.svg)

Full walkthrough with all six beats: [docs/demo.md](docs/demo.md). Screenshots are real output from the published 0.1.3 in an isolated home directory.

Status: v0.1.3 — CLI + `detect` + `doctor` + `status` + `import` + `uninstall` + secret scan + SQLite FTS store + Claude Code, Codex, Pi and DSH adapters (`install` / `uninstall` / `import` all take `--all` or `--harness <name>`; 36 tests pass). v0.1.2 fixes Windows home isolation (a unified homeDir() honours $HOME, tests set HOME+USERPROFILE, SQLite busy_timeout, adapter-less harnesses are skipped by --all/doctor instead of failing them, Node floor lowered to >=22.18; the first npm release, 0.1.1, shipped pre-fix and is superseded). v0.1.1 fixed two honesty gaps: each harness's top-level instructions file (`CLAUDE.md` / `AGENTS.md` / …) now imports into the global `USER.md`, so after `install` the other harnesses remember those facts at startup (project memory still goes to project `MEMORY.md`; entries that would exceed USER.md's 5,000-char cap are skipped and reported, never dropped quietly); and Chinese search now uses CJK unigram segmentation, so substring queries match and pre-v0.1.1 indexes rebuild automatically from the Markdown store. `import` migrates existing `CLAUDE.md` / `AGENTS.md` / Claude project auto-memory / DSH plugin memory into the shared store: dry-run preview by default (creates nothing), exact duplicates skipped so re-running is a no-op, secret-looking entries blocked by pattern name, and the section `install` appended is never re-imported. `uninstall` removes only the marked forge-memory section, keeps your own content, and never touches `~/.forge-memory` itself. Pi writes into the pi-hermes-memory extension's `USER.md` — Pi has no native memory file, so the extension must be installed for it to take effect. DSH likewise has no native memory file, so its adapter wires `~/.dsh/AGENTS.md`, DSH's global instructions file — no memory plugin needed; DSH loads it at every session start, so a fresh DSH session picks up the shared facts automatically (verified on-machine with the canary test, DSH 0.2.0-rc.2, 2026-12-11). Re-running `install` refreshes the marked section in place when `USER.md` changes (your own content before the marker is kept byte-for-byte), and `doctor` flags a wired-but-stale section as out of date until you re-run install. v0.1.3 is a metadata release (repository/homepage/keywords) carrying the on-machine-verified DSH wording; no behavior change from 0.1.2. Published on npm as `forge-memory-cli` (the command is still `forge-memory`).

# forge-memory

One-command shared memory for your coding agent harnesses.

```bash
# Not on npm yet — run from source (Node >= 22.18, zero runtime dependencies):
node src/cli.ts install --all
node src/cli.ts doctor
```

Write a global fact in any harness, run `import` + `install` once, and every other harness remembers it at next startup — no more hand-copying `CLAUDE.md` / `AGENTS.md`.

- **Zero heavy dependencies:** Markdown + SQLite FTS only. No Milvus, no 558 MB embedding model, no Docker, no API key. Works offline.
- **One CLI:** auto-detects installed Claude Code / Codex / Pi / DSH, installs the same shared memory into each, imports existing memory files into the shared store with dedupe, and `doctor` verifies the wiring. OpenCode and Cursor adapters are planned, not built yet.
- **Chinese-first:** Chinese README and demo first; DSH is a first-class adapter; Chinese full-text search matches substrings (`memory search 中文回复` finds "默认用中文回复"). See [README.zh-CN.md](README.zh-CN.md).

Status: v0.1.1 — CLI + `detect` + `doctor` + `status` + `import` + `uninstall` + secret scan + SQLite FTS store + Claude Code, Codex, Pi and DSH adapters (`install` / `uninstall` / `import` all take `--all` or `--harness <name>`; 36 tests pass). v0.1.1 fixes two honesty gaps: each harness's top-level instructions file (`CLAUDE.md` / `AGENTS.md` / …) now imports into the global `USER.md`, so after `install` the other harnesses remember those facts at startup (project memory still goes to project `MEMORY.md`; entries that would exceed USER.md's 5,000-char cap are skipped and reported, never dropped quietly); and Chinese search now uses CJK unigram segmentation, so substring queries match and pre-v0.1.1 indexes rebuild automatically from the Markdown store. `import` migrates existing `CLAUDE.md` / `AGENTS.md` / Claude project auto-memory / DSH plugin memory into the shared store: dry-run preview by default (creates nothing), exact duplicates skipped so re-running is a no-op, secret-looking entries blocked by pattern name, and the section `install` appended is never re-imported. `uninstall` removes only the marked forge-memory section, keeps your own content, and never touches `~/.forge-memory` itself. Pi writes into the pi-hermes-memory extension's `USER.md` — Pi has no native memory file, so the extension must be installed for it to take effect. DSH likewise has no native memory file, so its adapter wires `~/.dsh/AGENTS.md`, DSH's global instructions file — no memory plugin needed; after installing, open a fresh DSH session to confirm it picked up the shared facts. Re-running `install` refreshes the marked section in place when `USER.md` changes (your own content before the marker is kept byte-for-byte), and `doctor` flags a wired-but-stale section as out of date until you re-run install. Not yet published to npm.

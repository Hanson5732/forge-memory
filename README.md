# forge-memory

One-command shared memory for your coding agent harnesses.

```bash
# Not on npm yet — run from source (Node >= 24, zero runtime dependencies):
node src/cli.ts install --all
node src/cli.ts doctor
```

Write a fact in Claude Code; open Codex and it remembers it — no more hand-copying `CLAUDE.md` / `AGENTS.md`.

- **Zero heavy dependencies:** Markdown + SQLite FTS only. No Milvus, no 558 MB embedding model, no Docker, no API key. Works offline.
- **One CLI:** auto-detects installed Claude Code / Codex / Pi / DSH, installs the same shared memory into each, imports existing memory files into the shared store with dedupe, and `doctor` verifies the wiring. OpenCode and Cursor adapters are planned, not built yet.
- **Chinese-first:** Chinese README and demo first; DSH is a first-class adapter. See [README.zh-CN.md](README.zh-CN.md).

Status: v0.1 skeleton (Day 7) — CLI + `detect` + `doctor` + `status` + `import` + `uninstall` + secret scan + SQLite FTS store + Claude Code, Codex, Pi and DSH adapters (`install` / `uninstall` / `import` all take `--all` or `--harness <name>`; 26 tests pass). `import` migrates existing `CLAUDE.md` / `AGENTS.md` / Claude project auto-memory / DSH plugin memory into the shared store: dry-run preview by default (creates nothing), exact duplicates skipped so re-running is a no-op, secret-looking entries blocked by pattern name, and the section `install` appended is never re-imported. `uninstall` removes only the marked forge-memory section, keeps your own content, and never touches `~/.forge-memory` itself. Pi writes into the pi-hermes-memory extension's `USER.md` — Pi has no native memory file, so the extension must be installed for it to take effect. DSH likewise has no native memory file, so its adapter wires `~/.dsh/AGENTS.md`, the global instructions file DSH loads every session — no memory plugin needed. Re-running `install` refreshes the marked section in place when `USER.md` changes (your own content before the marker is kept byte-for-byte), and `doctor` flags a wired-but-stale section as out of date until you re-run install. Not yet published to npm.

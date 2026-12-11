# forge-memory — 90-second demo (screenshots + transcript)

Every harness remembers alone. forge-memory wires them into one shared memory.

The screenshots below are real terminal output from the published `forge-memory-cli@0.1.3` run in an isolated home directory (2026-12-11). Seed files: Claude Code's `CLAUDE.md` holds two facts ("默认用中文回复，代码注释用英文", "项目用 Node 22，不引入运行时依赖") plus one fake secret entry; Codex and DSH each hold one line of the user's own text. Node's experimental-SQLite warning lines are trimmed for readability; nothing else is edited.

## 1 · Preview first — nothing is created

![Beat 1: import preview](demo/beat-1.svg)

Dry-run first. Existing memory is found, secret-looking entries are blocked by pattern name (never printed), and `~/.forge-memory` is not created yet.

先预览，什么都不建。已有的记忆被找出来，疑似密钥的条目按模式名拦下，密钥本身不打印。

## 2 · Import is idempotent; Chinese search hits

![Beat 2: import and Chinese search](demo/beat-2.svg)

Import is idempotent — re-running it is a no-op. Chinese full-text search matches substrings directly.

导入是幂等的，重复跑不会重复记。中文全文搜索直接命中。

## 3 · One command wires every harness

![Beat 3: install --all](demo/beat-3.svg)

One command. Claude's global memory now loads in Codex and DSH at session start; your own text above the marker is kept byte-for-byte. DSH loading was verified on-machine with a canary test (DSH 0.2.0-rc.2, 2026-12-11).

一条命令，Claude 的全局记忆进了 Codex 和 DSH 的启动上下文，你自己的内容一个字不动。DSH 真实加载已用暗号法在本机实测通过。

## 4 · doctor flags stale wiring

![Beat 4: doctor stale](demo/beat-4.svg)

Edit the shared memory and `doctor` flags the wired sections as out of date (exit code 1).

记忆改了，doctor 会喊过期。

## 5 · Re-run install refreshes in place

![Beat 5: refresh](demo/beat-5.svg)

One re-run of `install` refreshes the marked sections in place; `doctor` is green again.

重跑 install 原地刷新，doctor 全绿。

## 6 · Uninstall removes only the marked section

![Beat 6: uninstall](demo/beat-6.svg)

Uninstall removes only the marked section. Your files return to your own text, and the memory store stays.

不想要了，一条命令拆干净，记忆库本身保留。

---

Zero heavy dependencies. Markdown + SQLite. MIT. On npm — `npx forge-memory-cli install --all` is the whole setup. OpenCode is planned, not claimed.

零重依赖，只有 Markdown 和 SQLite，MIT 开源，已发布到 npm——`npx forge-memory-cli install --all` 一条命令。OpenCode 适配器在路上，计划中的事不说成已完成。

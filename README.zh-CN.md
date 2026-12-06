# forge-memory

一键为你装好的所有 Agent harness 安装同一套记忆。

```bash
# 还没发到 npm，先从源码跑（Node >= 24，零运行时依赖）：
node src/cli.ts install --all
node src/cli.ts doctor
```

在 Claude Code 里写下一条记忆，打开 Codex 它还记得 —— 不用再手动搬 `CLAUDE.md` / `AGENTS.md`。

## 为什么不是又一个记忆插件

- **零重依赖：** 只有 Markdown + SQLite（FTS 全文检索）。不用 Milvus、不用下载 558 MB 模型、不用 Docker、不用 API Key，离线也能用。
- **一条命令：** 自动检测已装的 Claude Code / Codex / Pi / DSH，装好同一套共享记忆，把已有的记忆文件去重导入共享库，`doctor` 自检接线。OpenCode、Cursor 适配器还在计划中，没做。
- **中文优先：** 中文 README 和演示先行，DSH 作一等适配器。

竞品已经有跨 harness 记忆（memsearch、harnmem 等），但要么重、要么每个平台单独装、要么只做某一个 harness。forge-memory 赢在安装体验。

## v0.1 范围

命令：`install` / `uninstall` / `doctor` / `import` / `status`，`memory add/search`。
适配器：Claude Code、Codex、Pi、DSH 已实现；OpenCode、Cursor 计划中。
存储：`~/.forge-memory/` —— 全局 `USER.md` + 每个项目 `MEMORY.md`，SQLite FTS 索引，核心文件 5000 字符上限，写入前扫密钥。

## 90 秒演示（要录的）

全新机器 → `npx forge-memory install --all` → 在 Claude Code 写一条事实 → 打开 Codex，它记得 → `forge-memory doctor` 全绿。

## 状态

v0.1 骨架（Day 7）：CLI + `detect` + `doctor` + `status` + `import` + `uninstall` + 密钥扫描 + SQLite FTS 存储 + Claude Code、Codex、Pi 与 DSH 适配器（`install` / `uninstall` / `import` 都支持 `--all` 或 `--harness <name>`，26 个测试通过）。`import` 把已有的 `CLAUDE.md` / `AGENTS.md` / Claude 项目自动记忆 / DSH 插件记忆迁进共享记忆库：默认先预览（什么都不建），重复条目自动跳过、重复跑是空操作，像密钥的条目按模式名拦截（不打印密钥本身），`install` 追加的段落不会被重复导入。`uninstall` 只删标记过的 forge-memory 段落，保留你自己的内容，不动 `~/.forge-memory` 本身。Pi 没有原生记忆文件，适配器写到 pi-hermes-memory 插件的 `USER.md`，需装该插件才生效。DSH 同样没有原生记忆文件，适配器接的是它每会话都加载的全局指令文件 `~/.dsh/AGENTS.md`，不用装任何记忆插件。改了 USER.md 后重新跑 `install` 会原地刷新标记段落（标记前你自己的内容逐字保留），`doctor` 会把过期的段落报为 out of date 并提示重跑 install。尚未发布到 npm。

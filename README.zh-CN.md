# forge-memory

一键为你装好的所有 Agent harness 安装同一套记忆。

```bash
# Node >= 22.18，零运行时依赖：
npx forge-memory-cli install --all
npx forge-memory-cli doctor
# 也可以从源码跑：node src/cli.ts install --all
```

全局记忆写进任何一个 harness，跑一次 `import` + `install`，其他 harness 下次启动都记得 —— 不用再手动搬 `CLAUDE.md` / `AGENTS.md`。

## 为什么不是又一个记忆插件

- **零重依赖：** 只有 Markdown + SQLite（FTS 全文检索）。不用 Milvus、不用下载 558 MB 模型、不用 Docker、不用 API Key，离线也能用。
- **一条命令：** 自动检测已装的 Claude Code / Codex / Pi / DSH，装好同一套共享记忆，把已有的记忆文件去重导入共享库，`doctor` 自检接线。OpenCode、Cursor 适配器还在计划中，没做。
- **中文优先：** 中文 README 和演示先行，DSH 作一等适配器；中文全文搜索按子串命中（`memory search 中文回复` 能找到「默认用中文回复」）。

竞品已经有跨 harness 记忆（memsearch、harnmem 等），但要么重、要么每个平台单独装、要么只做某一个 harness。forge-memory 赢在安装体验。

## v0.1 范围

命令：`install` / `uninstall` / `doctor` / `import` / `status`，`memory add/search`。
适配器：Claude Code、Codex、Pi、DSH 已实现；OpenCode、Cursor 计划中。
存储：`~/.forge-memory/` —— 全局 `USER.md` + 每个项目 `MEMORY.md`，SQLite FTS 索引，核心文件 5000 字符上限，写入前扫密钥。

## 90 秒演示（截图版）

![预览导入：密钥被拦，什么都不建](docs/demo/beat-1.svg)

![一条命令接通所有 harness](docs/demo/beat-3.svg)

六拍完整版（截图 + 中英文字稿）：[docs/demo.md](docs/demo.md)。截图是已发布 0.1.3 在隔离 HOME 里的真实输出（2026-12-11）。

## 状态

v0.1.3：CLI + `detect` + `doctor` + `status` + `import` + `uninstall` + 密钥扫描 + SQLite FTS 存储 + Claude Code、Codex、Pi 与 DSH 适配器（`install` / `uninstall` / `import` 都支持 `--all` 或 `--harness <name>`，36 个测试通过）。v0.1.2 修了 Windows home 隔离（统一 homeDir() 优先认 $HOME，测试同时设 HOME 和 USERPROFILE，SQLite 加 busy_timeout，--all/doctor 跳过还没适配器的 harness 不再误报失败，Node 下限降到 >=22.18；npm 首发版 0.1.1 发的是修复前构建，已被本版取代）。v0.1.1 修了两个诚实性缺口：各 harness 顶层指令文件（`CLAUDE.md` / `AGENTS.md` 等）导入时进全局 `USER.md`，`install` 后其他 harness 启动即记得（项目级记忆仍进项目 `MEMORY.md`；`USER.md` 超过 5000 字符上限的条目会被跳过并在报告里明说）；中文搜索改用 CJK 单字分词，子串查询能命中，旧索引会从 Markdown 自动重建。`import` 把已有的 `CLAUDE.md` / `AGENTS.md` / Claude 项目自动记忆 / DSH 插件记忆迁进共享记忆库：默认先预览（什么都不建），重复条目自动跳过、重复跑是空操作，像密钥的条目按模式名拦截（不打印密钥本身），`install` 追加的段落不会被重复导入。`uninstall` 只删标记过的 forge-memory 段落，保留你自己的内容，不动 `~/.forge-memory` 本身。Pi 没有原生记忆文件，适配器写到 pi-hermes-memory 插件的 `USER.md`，需装该插件才生效。DSH 同样没有原生记忆文件，适配器接的是它的全局指令文件 `~/.dsh/AGENTS.md`，不用装任何记忆插件；DSH 每个会话启动时都会加载它，新会话自动读到共享事实（已用暗号法在本机实测通过，DSH 0.2.0-rc.2，2026-12-11）。改了 USER.md 后重新跑 `install` 会原地刷新标记段落（标记前你自己的内容逐字保留），`doctor` 会把过期的段落报为 out of date 并提示重跑 install。v0.1.3 是元数据版（补 repository/homepage/keywords），带上本机实测通过的 DSH 强版措辞，行为与 0.1.2 一致。已发布到 npm：包名 `forge-memory-cli`，命令仍是 `forge-memory`。

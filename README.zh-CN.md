# forge-memory

给 coding agent 用的共享记忆。一条命令把 Claude Code、Codex、Pi、DSH 接到同一套记忆库，你教给一个工具的事实，其他工具也记得。

[English](README.md)

## 问题

每个 coding agent 都有自己的记忆文件。Claude Code 读 `CLAUDE.md`，Codex 和 DSH 读 `AGENTS.md`，Pi 要靠插件。换个工具，新工具对你一无所知：你的语言偏好、项目规矩、已经解释过两遍的事。常见的办法是手动在几个文件之间复制粘贴，然后这些副本一周内就开始不一致。

## forge-memory 做什么

forge-memory 在 `~/.forge-memory/` 维护一套共享记忆库：全局 `USER.md` 存关于你的事实（5000 字符硬上限，保证加载成本低），每个项目一份 `MEMORY.md`。存储是纯 Markdown，检索走 SQLite FTS 索引。没有服务器、不用注册账号，离线可用。

- **一条命令接线。** `install --all` 自动检测你装了哪些 harness，把标记段追加到每个工具启动时真正会读的文件里。标记上方你自己的原文逐字保留。记忆改了之后重跑 install 原地刷新；`doctor` 会告诉你哪段过期了。
- **导入已有的记忆。** `import` 默认先预览，什么都不建。它收集你现有 `CLAUDE.md` / `AGENTS.md` 和各 harness 记忆文件里的条目，重复的自动跳过（重复跑是空操作），像密钥的条目按模式名拦截，只报模式名、不打印密钥本身。源文件永不修改。
- **中文搜索能用。** 全文检索对中文按单字分词，`memory search 中文回复` 能找到「默认用中文回复」。多数 FTS 配置对无空格中文是静默失效的，这个是专门为中文做并测过的。
- **干净卸载。** `uninstall` 只删标记段。你的文件回到只有你自己的内容，记忆库本身保留。
- **DSH 不用装插件。** DSH 没有原生记忆文件，适配器接的是 `~/.dsh/AGENTS.md`，DSH 每个会话启动都会加载。已用暗号法在真机实测通过（DSH 0.2.0-rc.2）。

## 和竞品比

跨 harness 记忆不是空白市场，区别在你要装什么、维护什么：

- **memsearch** 能做跨 harness 语义搜索，但首次运行要下载约 558 MB 的 embedding 模型，还要配 Python 和 Milvus，每个平台单独装。
- **pi-hermes-memory** 成熟、测试充分，但只服务 Pi 一个工具。
- **harnmem** 是跨 harness 的共享 Markdown 库，但每个 harness 要手动接线。
- **单向迁移工具**（包括 Codex 自带的 import）只复制一次，之后副本照样漂移。

forge-memory 的取向和 memsearch 相反：不下模型、不跑数据库服务、不用逐平台配置。一条 `npx` 命令，零运行时依赖，记忆是能直接读、能 diff 的 Markdown。代价也说清楚：检索是关键词 FTS，不是语义检索。如果你需要对海量记忆做向量召回，用 memsearch；如果你只是想让四个工具别再把你忘了，这个工具更小。

## 运行要求

- Node.js >= 22.18（用内置的 `node:sqlite`，不用再装别的）
- 零运行时依赖。不用 Docker、不用 API Key，装好后不用联网
- macOS、Linux、Windows 都可以
- 支持的 harness：Claude Code、Codex、DSH，以及 Pi（Pi 没有原生记忆文件，适配器写到 pi-hermes-memory 插件的 `USER.md`，需要先装该插件）。OpenCode、Cursor 适配器在计划中，还没做；`--all` 会跳过它们，不会报错。

## 命令

安装并接通你所有的 harness：

```shell
npx forge-memory-cli install --all
npx forge-memory-cli doctor
```

导入你已经写好的记忆。先预览，不改任何东西：

```shell
npx forge-memory-cli import          # 预览：显示将导入什么，密钥条目会被拦下
npx forge-memory-cli import --all    # 真正导入；可重复跑，重复条目自动跳过
npx forge-memory-cli install --all   # 把共享记忆推到每个 harness
```

日常使用：

```shell
npx forge-memory-cli memory search 中文回复   # 全文搜索，中文子串能命中
npx forge-memory-cli status                   # 记忆库大小、哪些 harness 已接线
npx forge-memory-cli doctor                   # 检查过期接线；重跑 install 刷新
npx forge-memory-cli uninstall --all          # 删标记段，保留你的原文和记忆库
```

每个命令都支持 `--harness <name>` 只处理单个 harness。npm 包名是 `forge-memory-cli`，装好的命令叫 `forge-memory`。也可以从源码跑：

```shell
git clone https://github.com/Hanson5732/forge-memory
cd forge-memory
node src/cli.ts install --all
```

## 演示

![预览导入：密钥被拦，什么都不建](docs/demo/beat-1.svg)

![一条命令接通所有 harness](docs/demo/beat-3.svg)

六拍完整版（截图 + 中英文字稿）：[docs/demo.md](docs/demo.md)。截图是已发布包在隔离 HOME 里的真实输出。

## 说明

- 刷新是手动的：改了 `USER.md`，重跑 `install`。没有文件监听，也没有自动同步。
- 密钥扫描是正则匹配，能拦住已知形态的密钥进记忆库；它是防呆，不是安全边界。
- MIT 开源。

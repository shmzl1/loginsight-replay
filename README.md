# CodexTrace

CodexTrace 是一个可扩展的 Agent 日志解析平台。平台通过 Java SPI 发现已安装的解析器，并为实现 `AgentLogParser` 的插件建立独立看板。目前已实现两个插件。

- **JSON 日志解析插件（`jsonl`）**逐行解析符合约定的 JSONL。每行包含 `timestamp`、`requestId`、`service`、`level`、`message` 五个字符串字段。插件校验字段、转换时间、统一日志级别，然后返回 `ParsedEvent`。故障回放可用这些记录还原请求时间线，Agent 看板也可用它们导入队友分享的会话片段。
- **Codex 原生日志解析插件（`codex`）**提供原生会话的目录、文件规则和解析方法。开发者在首页点击 **Codex**，就能按项目、会话和轮次查看任务状态与 Token，搜索旧对话，并把选中的上下文带回 VS Code 或命令行会话。

| 实际需求                                                                                                                      | CodexTrace 怎样解决                                                                                                        |
| ----------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| **同时跟进多个任务** 。一个会话在改代码，另一个在跑测试，需要知道哪边已经可以看结果。                                   | 在同一页按项目列出会话，随本地日志更新轮次状态。点开任务卡，就能查看该轮的用户要求、Codex 回复和执行记录。                 |
| **弄清 Token 花在哪一步** 。一次开发可能经过需求澄清、代码修改和反复排查，只看总量很难定位消耗较高的环节。              | 用柱状图展示每轮用量。点击较高的柱子，直接对照当时给了什么要求、运行了什么命令，以及 Codex 返回了什么结果。                |
| **把以前的解决过程带回当前任务** 。再次遇到类似报错时，往往只记得关键词，真正需要的也只是当时定位原因和验证修复的几轮。 | 跨会话搜索提问、回复、命令和输出，直接定位命中轮次。可加选相邻轮次、去掉无关段落，复制到当前 Codex 对话，或导出 Markdown。 |

例如，开发者发现“同一轮 Token 柱顶数字和日志对不上”，可以先点开这一轮核对读数，再搜索旧对话里的“上一轮累计值”，选出当时**怎样定位、怎样验证**的两轮记录，带回当前任务继续排查。如果这次问题是队友解决的，对方也可以只导出相关片段，通过独立 JSONL 插件导入看板，无需共享整段会话。

## 快速开始

**直接运行课程发行包。** 安装 Java 17 或更新版本，使用课程提供的 `15组_CodexTrace.zip`。完整解压后，在 `15组_CodexTrace/release/CodexTrace` 目录打开 PowerShell，执行：

```powershell
.\app\replay.cmd
```

打开终端显示的回环地址（默认 `http://127.0.0.1:8080/`），按 **Ctrl+C** 停止服务。课程包 v0.3.0 提供 Codex 看板和兼容故障回放。要演示 Agent 选择首页或会话片段导入，请使用下面的当前源码构建方式，或使用已包含这些功能的发行物。

**从源码构建并运行。** Windows 用户安装 JDK 17 和 Maven 3.9，在准备存放工程的目录打开 PowerShell。前两行克隆仓库并进入根目录，后两行构建项目并在启动时加载 JSON 日志解析插件。

```powershell
git clone https://github.com/shmzl1/loginsight-replay.git
cd loginsight-replay
mvn -B -ntp package
.\app\replay.cmd 8081 plugins/jsonl/target/loginsight-jsonl-0.3.0.jar
```

构建显示 `BUILD SUCCESS` 后执行最后一行，打开 **[http://127.0.0.1:8081/](http://127.0.0.1:8081/)**，在首页点击 **Codex** 进入任务看板。首页按启动时发现的 Agent 插件列出入口。保持终端打开，按 **Ctrl+C** 停止。下次在同一目录执行最后一行即可。如果用 GitHub 的 **Code → Download ZIP** 下载源码，解压后在含顶层 `pom.xml` 的目录执行最后两行。macOS/Linux 将 `.\app\replay.cmd` 换成 `sh app/replay.sh`，参数相同。

**Codex 看板里没有会话？** 点「离线样例」即可试用。如果你已有本地 Codex 会话，默认读取用户目录下的 `.codex/sessions`；设置了 `CODEX_HOME` 时读取它下面的 `sessions`。若想选用自定义目录和空闲端口，可在发行目录或已构建的仓库根目录运行：

```powershell
.\app\replay.cmd 0 --sessions "$HOME\我的 Codex 记录\sessions"
```

使用终端实际打印的地址。服务仅监听 `127.0.0.1`。

## 使用看板

| 你想做什么          | 在看板上怎么操作                                                                                                                                        |
| ------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 看哪些任务在运行    | 打开「实时看板」，在 VS Code 的 Codex 侧栏继续一个会话。看板每 3 秒检查一次本地记录；左侧显示各会话的状态。「本轮已结束」指这一轮已结束，会话仍可继续。 |
| 看哪轮 Token 用得多 | 选中任务，比较各轮柱高和柱顶读数。点柱子即可对照该轮的提问和回复；右上角显示整个会话的累计用量。                                                        |
| 找回上次的解决办法  | 在当前任务顶部搜索旧对话里的关键词。点开命中的轮次，按需加选相邻轮、取消无关段落。核对预览后复制到当前 Codex 对话，或下载 Markdown。                    |

**功能范围。** 平台只读本机会话，使用进程内存索引。实时看板按 Agent 分开读取记录，离线回放使用固定样例。用户可查询状态、逐轮用量、可见的命令与输出，搜索同一 Agent 下其他会话及导入片段；故障回放按 `requestId` 关联日志并定位原文。当前范围不含跨机器同步、插件热加载和基于 Token 的费用估算。

**Token 显示。** Codex 提供轮次快照时，柱顶取 `turn_token_usage.total_tokens`，会话累计取 `thread_token_usage.total_tokens`。只有累计快照时，仅在存在可信的上一轮累计基线且累计值增长时计算差值。重复快照不叠加，缓存输入也不另加。缺少数据时，会话累计显示「无用量记录」，轮次显示「无记录」；共享片段显示「未提供」。

### 和同学分享几轮对话

1. **发送方**在历史搜索中选好轮次，检查是否含私人信息，点「导出会话片段（JSONL）」。
2. **接收方**按上面的完整启动命令打开看板。点顶部搜索框 →「导入会话片段」，选择收到的文件。也可以直接试用 [excel-id.jsonl](samples/shared/excel-id.jsonl)。
3. **查看结果**：左侧「已导入的会话」会出现“Excel 打开 CSV 后学号前导零丢失”。点开可查看两轮原文。样例没有 Token 字段，因此显示「未提供」。

此入口接收 CodexTrace 导出的共享片段。导入结果保存在服务内存里，刷新网页仍在，重启服务后要重新导入。卡片上的「删除」只移除看板里的记录，保留原文件和本机 Codex 对话。

## 项目架构

```mermaid
flowchart TD
    JAR["宿主类路径与启动参数中的插件 JAR"] --> REG["ParserRegistry：ServiceLoader 发现 LogParser"]
    REG -->|agents 筛选 AgentLogParser| HOME["首页 GET /api/agents"]
    HOME -->|点击 Codex| PAGE["/board?agent=codex"]
    PAGE -->|查询携带 agent| BOARD["该 Agent 的 TaskBoard"]
    LOG["Codex 原生会话日志"] --> CODEX["RolloutParser.readEvent"]
    CODEX -->|按轮次聚合| BOARD
    FILE["约定格式的 JSONL 文件"] --> JSONL["JsonlLogParser.parse：逐行生成 ParsedEvent"]
    REG -->|按 jsonl 格式选择| JSONL
    JSONL --> REPLAY["故障回放：按请求统计、排序和定位原文"]
    JSONL --> SHARE["共享导入：校验片段并恢复标题、轮次与角色"]
    SHARE -->|按请求中的 agent 添加| BOARD
    BOARD --> VIEW["任务状态、Token、搜索和上下文导出"]
```

[api](api) 定义解析接口，[core](core) 负责插件发现和基础回放分析。[Codex 插件](plugins/codex) 读取本机日志，[JSONL 插件](plugins/jsonl) 逐行生成统一记录。[app](app) 提供本地 HTTP 服务和网页。每个 Agent 的 `TaskBoard` 分别维护文件游标、会话索引和导入片段，同名会话 ID 也只在各自的看板内查询。模块职责、数据流和测试设计见 [设计文档](docs/DESIGN.docx)。

## 平台核心与插件扩展

### 平台如何加载和使用插件

服务启动时，`ParserRegistry` 通过 Java SPI 的 `ServiceLoader` 读取应用依赖和额外插件 JAR 中的注册文件，按插件声明的格式 ID 登记解析器。用户导入文件时，平台按格式 ID 选择解析器，逐行交给它处理。实现了 `AgentLogParser` 的插件还会在首页获得一个入口，用户点进去后，看板按该插件提供的目录和文件规则读取会话。[插件发现与选择](core/src/main/java/org/loginsight/core/ParserRegistry.java)

- **JSON 日志解析插件**逐行读取约定格式的 JSONL，把每行的时间、请求 ID、服务、级别和消息转成一条统一记录。故障回放用这些记录还原请求时间线。导入队友分享的会话时，看板用同一个插件读文件，再按共享格式还原会话标题、轮次和发言人。
- **Codex 日志解析插件**读取 Codex 的原生会话日志。从首页点 **Codex**，可以查看多个任务的状态，点 Token 柱查看某一轮的用量和对话，也可以搜索旧对话，选中需要的轮次后复制上下文或导出 Markdown。

### 如何添加自己的插件

**想支持一种新日志格式，参考 JSONL 插件。**

1. 实现 `LogParser`，提供公开的无参构造器。`format()` 返回唯一的格式 ID，`parse(line)` 把一行日志转成 `ParsedEvent`，遇到坏行时抛出 `ParseException` 并说明原因。[公开接口](api/src/main/java/org/loginsight/api/LogParser.java) · [JSONL 实现](plugins/jsonl/src/main/java/org/loginsight/plugin/jsonl/JsonlLogParser.java) · [插件源码与测试](plugins/jsonl/src)
2. 在插件模块的 `src/main/resources/META-INF/services/org.loginsight.api.LogParser` 中写入实现类的完整类名，每行一个。Maven 会把这个文件放进 JAR 的 `META-INF/services/`。JSONL 插件登记的是 `org.loginsight.plugin.jsonl.JsonlLogParser`。[JSONL 注册文件](plugins/jsonl/src/main/resources/META-INF/services/org.loginsight.api.LogParser)
3. 先按「快速开始」构建应用。在**含顶层 `pom.xml` 的仓库根目录**打开 PowerShell，按 Ctrl+C 停止旧服务后，执行下面的命令。前两行安装公开 API 并独立打包 JSONL 插件，最后一行加载生成的 JAR。换成自己的插件时，替换模块 POM 和产物 JAR 的路径。

```powershell
mvn -pl api -am install
mvn -f plugins/jsonl/pom.xml clean package
.\app\replay.cmd 8081 plugins/jsonl/target/loginsight-jsonl-0.3.0.jar
```

验证 JSONL 示例时，打开 8081 首页，点 **Codex → 顶部搜索框 → 导入会话片段**，选择 `excel-id.jsonl`。左侧应出现「Excel 打开 CSV 后学号前导零丢失」，搜索“学号前导零”能定位第 2 轮。验证自己的新格式时，向 `POST /api/import` 发送 JSON，填写 `file`（文件名）、`format`（自己的格式 ID）和 `content`（样例原文），核对返回的 `imported` 是否等于样例行数。共享会话入口固定使用 `jsonl`。[共享样例](samples/shared/excel-id.jsonl) · [JSONL 解析与 JAR 测试](plugins/jsonl/src/test/java/org/loginsight/plugin/jsonl/JsonlLogParserTest.java) · [导入接口用例](app/tests/replay_e2e.py)

**想接入另一个 Agent，参考 Codex 插件。**

实现 `AgentLogParser`，提供公开的无参构造器。这个接口让平台知道首页显示什么名字、去哪里找会话，以及哪些日志行可以展示。[公开接口](api/src/main/java/org/loginsight/api/AgentLogParser.java) · [Codex 的 RolloutParser](plugins/codex/src/main/java/org/loginsight/plugin/codex/RolloutParser.java)

| 方法 | 插件需要提供什么 |
| --- | --- |
| `format()`、`displayName()` | 唯一、稳定的格式 ID（例如 `codex`）和首页显示名（例如 `Codex`）。 |
| `sessionsDirectory()`、`matchesSessionFile(path, sessionId)` | 默认日志目录和文件匹配规则。空 ID 表示读取匹配的所有会话；Codex 匹配 `rollout-*.jsonl`，指定 ID 时还检查文件名后缀。宿主的 `--sessions` 可覆盖默认目录。 |
| `readEvent(line)` | 解码一行日志，返回 `Optional<ParsedEvent>`；无关行返回空值。时间取自原记录，`requestId` 放轮次 ID，`service` 放事件类别，`message` 放 JSON 正文。例：`user` 事件正文为 `{"kind":"user","text":"原始提问"}`。用 `session` 提供会话 ID 和项目目录，`start/end` 标记轮次边界，`usage` 仅填写已知的 `turnTotal`（本轮累计）及 `total`（会话累计）。 |
| 可选的 `sessionTitles(sessionsDir)`、`matchesDemoFile(path)` | 解析本插件的标题索引，或指定离线文件规则。默认无标题索引，离线样例位于 `samples/<格式 ID>/`。 |

在插件模块的同一个 SPI 文件 `src/main/resources/META-INF/services/org.loginsight.api.LogParser` 中登记实现类的完整类名。Codex 登记的是 `org.loginsight.plugin.codex.RolloutParser`。[Codex 注册文件](plugins/codex/src/main/resources/META-INF/services/org.loginsight.api.LogParser) · [插件 POM](plugins/codex/pom.xml)

从仓库根目录执行以下命令，安装同版本的父 POM 和公开 API，再单独构建示例插件。开发自己的插件时，把第二行换成自己模块的 POM 路径。

```powershell
mvn -B -ntp -pl api -am install
mvn -B -ntp -f plugins/codex/pom.xml clean package
```

默认构建已将 Codex 放入 `app/target/lib/`。为新 Agent 选一个独立的格式 ID。按 Ctrl+C 停止旧服务，从已构建的仓库根目录执行下例，将第一个 JAR 路径替换为新插件的实际产物。端口后可以列出多个 JAR，第二个 JAR 用于导入共享会话。

```powershell
.\app\replay.cmd 8081 .\plugins\my-agent\target\my-agent.jar .\plugins\jsonl\target\loginsight-jsonl-0.3.0.jar
```

重启后打开 `http://127.0.0.1:8081/`，首页应出现 `displayName()` 返回的名称。点进去，确认看板能读出该 Agent 的一条已知会话，并能搜到其中的原文。以后若要接入 Claude Code，也可以按这条路径编写插件。

**第三方接入用例。** 测试将 FixtureAgent 独立编译成临时 SPI JAR，和 JSONL JAR 一起加载。首页目录应列出 Codex 和 Fixture Agent 两个 Agent。测试插件读取自己的 `.trace` 文件；即使使用与 Codex 相同的会话 ID，也只能查到各自的项目和正文。向 Fixture Agent 看板导入 Excel 样例后，“学号前导零”仅在该板命中第 2 轮。[测试插件](app/tests/fixtures/FixtureAgent.java) · [集成断言](app/tests/board_e2e.py)

## 开发与贡献

从当前 `main` 创建功能分支。外部贡献者可先 Fork，再克隆自己的仓库。修改代码时补上对应测试，提交 PR 时说明改动、关联 Issue，并写出实际运行过的检查。审查人在 PR 中就实际行为、边界、测试或接口提出具体意见，作者修改或说明取舍；若产生新提交，审查人复核后可直接合并，并在同一 PR 记录处理结果。课程小组采用 B 审 A、D 审 B、A 审 C、C 审 D 的安排，每成员至少提交一项实质代码或测试，并至少审查一次队友。

在**仓库根目录**运行以下检查。Python 脚本需要 Python 3。

```powershell
mvn -B -ntp clean verify
python app/tests/replay_e2e.py
python app/tests/board_e2e.py
python classroom/test_project_sessions.py
```

Maven 运行 JUnit、Checkstyle 并构建各模块。Python 脚本覆盖回放接口、看板和课堂样例投影。浏览器复制粘贴、Markdown 导出的回归步骤见 [CI 工作流](.github/workflows/verify.yml)，执行结果见 [Actions](https://github.com/shmzl1/loginsight-replay/actions/workflows/verify.yml)。

| 用例类别 | 可核对的输入与断言 |
| --- | --- |
| 正常 | 导入 campus.txt 时 R-17 有 3 项、1 条 ERROR；读取 list-lab 时两轮用量应为 30,043 和 15,239。[回放接口](app/tests/replay_e2e.py) · [看板接口](app/tests/board_e2e.py) |
| 失败或边界 | JSON 对象末尾追加多余内容会抛出 ParseException；用例还检查网页导入坏行时返回文件名和物理行号，先前导入的数据仍可查询。[JSONL 测试](plugins/jsonl/src/test/java/org/loginsight/plugin/jsonl/JsonlLogParserTest.java) · [回放接口](app/tests/replay_e2e.py) |
| 插件接入 | 通过隔离的类加载器验证 JSONL 提供者确实来自指定 JAR；通过上节的 FixtureAgent 验证新看板入口及数据隔离。[JAR 测试](plugins/jsonl/src/test/java/org/loginsight/plugin/jsonl/JsonlLogParserTest.java) · [多 Agent 测试](app/tests/board_e2e.py) |

## 许可证

项目使用 [MIT 许可证](LICENSE)，便于教学复用、修改和独立编写插件。分发项目代码时请保留版权与许可声明。发行物附 org.json 的 Public Domain 声明，随包字体使用 [SIL Open Font License](app/src/main/resources/META-INF/licenses/NotoSansSC-OFL.txt)。JUnit 5 用于测试，Maven 插件用于构建，Checkstyle 用于代码检查。页面布局参考 Plane 的工作项层次与 AFFiNE 的工作空间导航，界面和交互在本仓库实现。

## 附录：课程验收与分工记录

### 发行物与现场核对

使用课程提供的 `15组_CodexTrace.zip` 时，安装 Java 17，完整解压后进入 `15组_CodexTrace/release/CodexTrace`，运行 `.\app\replay.cmd`，打开终端打印的地址。课程发行包不需要 Maven。源码 ZIP 需要先构建。Agent 选择首页、共享片段导入、分组和删除均在 v0.3.0 标签之后加入。

| 验收项     | 操作与判断依据                                                                                                                                                |
| ---------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 状态和用量 | 在 VS Code 继续专用会话，观察任务卡与新一轮的用量。离线时播放固定样例到结束，list-lab 的两轮分别为 30,043 和 15,239，累计 45,282。                            |
| 搜索和导出 | 在验收专用样例中搜索“可信的上一轮累计值”，找到旧对话，选择两轮并复制，粘贴到当前会话。对照预览核对导出的 Markdown。[样例与演示步骤](samples/codex/README.md) |
| 独立插件   | 从同一构建目录先运行 `.\app\replay.cmd 8080`，用同一份 excel-id.jsonl 导入，应提示未启用 JSONL 插件。再按快速开始的最后一行启动带插件的实例，应能看到两轮。 |
| 质量与交付 | 打开真实测试断言、对应提交的 CI 和下方的 Review 记录。解压发行物后按包内说明运行，核对 release/RELEASE.md 的版本和摘要。                                      |

### 版本与兼容入口

| 版本                                                             | 内容                                                                                                                   |
| ---------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| [v0.1.0](https://github.com/shmzl1/loginsight-replay/tree/v0.1.0) | 四人协作完成基础日志解析、独立 JSONL 插件、本地故障回放与端到端验证。                                                  |
| [v0.2.0](https://github.com/shmzl1/loginsight-replay/tree/v0.2.0) | 加入 Codex 会话看板及课堂演示流程。[该版 CI 记录](https://github.com/shmzl1/loginsight-replay/actions/runs/47787270375) |
| [v0.3.0](https://github.com/shmzl1/loginsight-replay/tree/v0.3.0) | CodexTrace 看板、可移植发行目录和启动说明。                                                                            |
| 当前 main                                                        | 按 SPI 生成 Agent 入口，隔离各看板的会话、历史检索和共享片段导入。                                                           |

原有「故障回放」保留在首页右上角。导入 [campus.txt](samples/campus.txt) 后，`R-17` 有 **3 条事件、1 条 ERROR**；启用 JSONL 插件并追加 [quota.jsonl](samples/quota.jsonl) 后，变为 **5 条事件、2 条 ERROR**。R-17 的 5 项依次来自 campus 第 1、3 行、quota 第 1、2 行和 campus 第 5 行；R-18 的事件单独归到自己的时间线。点击「获取连接超时」可定位到 `quota.jsonl` 第 2 行完整原文。事件按时间、文件导入次序和物理行号排序。网页导入的 UTF-8 JSON 请求上限为 8 MiB；遇到坏行会放弃本次文件导入，保留此前成功导入的数据。

### 团队分工与协作记录

| 成员 | 主要贡献                                                                                                          | 任务与交付                                                                                                                                                                                                                                                        |
| ---- | ----------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| A    | 公开解析接口、SPI 发现与调度；后续接入 Codex 日志，完成任务看板、逐轮 Token、历史搜索、上下文导出和共享片段导入。 | [Issue #1](https://github.com/shmzl1/loginsight-replay/issues/1) · [契约 #5](https://github.com/shmzl1/loginsight-replay/pull/5) · [测试 #9](https://github.com/shmzl1/loginsight-replay/pull/9) · [看板 #11](https://github.com/shmzl1/loginsight-replay/pull/11) |
| B    | 基础文本解析、按请求编号关联事件、回放排序和错误统计。                                                            | [Issue #2](https://github.com/shmzl1/loginsight-replay/issues/2) · [PR #6](https://github.com/shmzl1/loginsight-replay/pull/6)                                                                                                                                     |
| C    | 独立 JSONL 插件、SPI 注册、输入校验及独立 JAR 测试。                                                              | [Issue #3](https://github.com/shmzl1/loginsight-replay/issues/3) · [PR #7](https://github.com/shmzl1/loginsight-replay/pull/7)                                                                                                                                     |
| D    | 本地故障回放网页、发行启动器、原文定位和 HTTP 端到端验证。                                                        | [Issue #4](https://github.com/shmzl1/loginsight-replay/issues/4) · [PR #8](https://github.com/shmzl1/loginsight-replay/pull/8)                                                                                                                                     |

### 成员贡献与 AI 核验（原交付记录）

| 姓名/学号（本人补充） | 本人改动及 Commit/PR                                                                                                                                                                                                                                                                                                                                                       | 审查他人的改动及结果                                                                                                                                                                                                                                                                                                                                                                          | 关键决策与 AI 核验                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| --------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| A                     | 初始化；[公开契约与 SPI 发现 PR #5](https://github.com/shmzl1/loginsight-replay/pull/5)、[边界测试 #9](https://github.com/shmzl1/loginsight-replay/pull/9)                                                                                                                                                                                                                   | 审查 [C 的 #7](https://github.com/shmzl1/loginsight-replay/pull/7#pullrequestreview-6033558052)，复测尾随内容、字段类型和 JAR 来源后[批准合并](https://github.com/shmzl1/loginsight-replay/pull/7#pullrequestreview-6106443290)；[复核 #10 留痕](https://github.com/shmzl1/loginsight-replay/pull/10#pullrequestreview-6214867590)。                                                             | 采用 AI 建议，将测试提供者仅注册在 test 资源中。JDK 17 实测 5 项测试通过，生产 JAR 未包含测试提供者。临时副本改错重名检查后 1 项失败，恢复后全部通过。                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| B                     | [基础文本解析与请求回放](https://github.com/shmzl1/loginsight-replay/tree/feat/text-replay)，提交 `ff31fef`                                                                                                                                                                                                                                                               | 审查 [A 的 PR #5](https://github.com/shmzl1/loginsight-replay/pull/5)，提出补充 `format()` 空白或 `null` 测试的意见；PR 已合并到 `main`                                                                                                                                                                                                                                                  | 采用将来源、文件、行号和原文保存在回放记录中的建议；用 16 项 Maven 测试和 `campus.txt` 行号核对，结果通过                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| C                     | 分支 `feat/jsonl-plugin`；提交 `5fe8254`（插件实现）、`0774def`（首轮留痕）、`ac43233`（按 A 审查修复三项）、`2487cfe`（合入 main 并解决 README 冲突）；[JSONL 独立解析插件 PR #7](https://github.com/shmzl1/loginsight-replay/pull/7)（关联 Issue #3）。新增 `JsonlLogParser`（格式标识 `jsonl`）、SPI 登记与 14 项测试，其中 JAR 用例改由构建注入真实产物。 | 审查 [D 的 PR #8](https://github.com/shmzl1/loginsight-replay/pull/8)（交叉审查：C 审 D），提出 3 项必改 + 4 项建议：[审查意见](https://github.com/shmzl1/loginsight-replay/pull/8#pullrequestreview-6124936773)。D 同意由审查人直接修订，修订提交 `78e77c0` 逐条落实后[复核通过](https://github.com/shmzl1/loginsight-replay/pull/8#pullrequestreview-6124941326)并合并（main `7f4b780`）。 | 采纳 A 的三条审查意见：尾随内容用 `JSONTokener` 严格拒绝；非字符串字段按公开契约转 `ParseException` 并带字段名；`plugin.jar` 由 surefire 注入、`jar` 目标提前到 `process-test-classes`，测试在隔离类加载器中断言提供者 CodeSource 指向该 JAR。JDK 21（`release` 17）+ Maven 3.9.16 实测 `clean verify` 全绿：core 18 项、jsonl 14 项，Checkstyle 0 违规；独立打包 JAR 仅含插件类与 SPI，未打入 API 与 `org.json`；在 D 的宿主工程跑 `app/tests/replay_e2e.py` 2 项通过（插件启用、停用后文本仍可分析）。故障注入：格式标识改 `json` 失败 3 项，去掉尾随校验失败 2 项，`plugin.jar` 指向不存在文件失败 1 项，恢复后复跑通过。审查 #8 时实测启动器在 Git Bash 下因 MSYS 路径转换报 `ClassNotFoundException`，改为 `cygpath -w` 拼 Windows 风格 classpath，并用 `.gitattributes` 固定 `*.cmd`/`*.sh` 行尾；`app/tests/replay_e2e.py` 已纳入 CI。 |
| D                     | 提交本地 Web 回放、发行启动器与端到端测试，覆盖文本和 JSONL 导入、错误分布、请求时间线和原文定位。[提交 0ea99cf](https://github.com/shmzl1/loginsight-replay/commit/0ea99cf)（Web 回放与启动器）、`6f9b456`（同步 `main` 并解决冲突） · [PR #8](https://github.com/shmzl1/loginsight-replay/pull/8)                                                                     | 审查 [B 的 PR #6](https://github.com/shmzl1/loginsight-replay/pull/6)，核对请求去重和同时间戳排序，[审查通过](https://github.com/shmzl1/loginsight-replay/pull/6#pullrequestreview-5975655677)。                                                                                                                                                                                                | 复用 B 的回放分析接口，用可选插件 JAR 启停 JSONL。Maven 32 项单元测试（core 18、jsonl 14）、2 项 HTTP 端到端测试通过，端到端测试已纳入 CI 的 verify 工作流。Edge 核对了文本第 5 行和 JSONL 第 2 行的完整原文。在 B 的临时副本反转同时间戳事件的行号排序，预期失败 1 项，恢复后 core 18 项测试通过。                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |

A 的故障注入示例：在临时副本将 ParserRegistry 的重名判断由 > 1 改为 > 2，运行 core 测试时重名用例失败；恢复判断后复跑通过。

# CodexTrace

CodexTrace 是一个可扩展的 Agent 日志解析平台。开发者同时跟进多个本地任务时，可以在浏览器里查看进度、比较每轮 Token 用量，再从历史会话中找回解决过类似问题的几轮对话，带回当前任务。

- **Codex 原生日志解析插件**读取 VS Code 或命令行产生的 Codex 会话。点击首页的 **Codex**，即可查看任务状态、逐轮用量、历史对话和执行记录，复制或导出上下文。
- **JSON 日志解析插件**（JSONL）逐行读取约定格式的 JSON 日志。故障回放用它接收其他服务的日志，按请求还原跨服务时间线。看板也用它导入队友分享的会话片段。

[GitHub 仓库](https://github.com/shmzl1/loginsight-replay) · [快速开始](#快速开始) · [功能与使用](#功能与使用) · [插件扩展](#平台核心与插件扩展) · [测试与持续集成](#测试与持续集成) · [课堂验收](#发行物与现场核对)

| 实际需求 | CodexTrace 怎样解决 |
| --- | --- |
| **同时跟进多个任务**<br>一个会话在改代码，另一个在跑测试，需要知道哪边已经可以看结果。 | 在同一页按项目列出会话，随本地日志更新轮次状态。点开任务卡，就能查看该轮的用户要求、Codex 回复和执行记录。 |
| **弄清 Token 花在哪一步**<br>一次开发可能经过需求澄清、代码修改和反复排查，只看总量很难定位消耗较高的环节。 | 用柱状图展示每轮用量。点击较高的柱子，直接对照当时给了什么要求、运行了什么命令，以及 Codex 返回了什么结果。 |
| **把以前的解决过程带回当前任务**<br>再次遇到类似报错时，往往只记得关键词，真正需要的也只是当时定位原因和验证修复的几轮。 | 跨会话搜索提问、回复、命令和输出，直接定位命中轮次。可加选相邻轮次、去掉无关段落，复制到当前 Codex 对话，或导出 Markdown。 |

例如，开发者发现“同一轮 Token 柱顶数字和日志对不上”，可以先点开这一轮核对读数，再搜索旧对话里的“上一轮累计值”，选出当时怎样定位、怎样验证的两轮记录，带回当前任务继续排查。如果解决办法来自队友，对方可以只导出相关片段。

## 快速开始

**CodexTrace 0.4.1** 将本组开发的日志回放工具扩展为按 Agent 进入的看板。首页由插件生成，各看板分别管理会话与共享片段。发行物附有专用 Token 排查记录，可以在没有本机 Codex 会话的电脑上完整演示。

### 运行环境

| 使用方式 | 所需环境 | 执行目录 |
| --- | --- | --- |
| 从源码构建 | JDK 17、Maven 3.9，首次构建需能获取 Maven 依赖 | 含顶层 `pom.xml` 的仓库根目录 |
| 运行已构建的发行物 | Java 17 或更新版本，终端能找到 `java` | 含 `app`、`plugins`、`samples` 的可运行目录 |
| 浏览看板 | 支持现代 JavaScript 的浏览器，如 Edge 或 Chrome | 打开终端打印的本机地址 |

运行看板无需安装 Node.js 或 Python。查看实时数据需要本机已有支持的会话日志。随包样例可在本地回放，无需登录、启动 Codex 或调用模型。

### 下载源码并构建

在准备存放项目的目录打开 PowerShell，克隆仓库并进入根目录。

```powershell
git clone https://github.com/shmzl1/loginsight-replay.git
cd loginsight-replay
```

也可在仓库页点 **Code → Download ZIP**，解压后进入含顶层 `pom.xml` 的目录。两种方式取得的都是源码。在仓库根目录执行构建，看到 `BUILD SUCCESS` 后再启动。

```powershell
mvn -B -ntp package
```

在同一目录启动应用并加载 JSONL 插件。这里使用端口 8081，便于直接试用共享导入和跨服务回放。

```powershell
.\app\replay.cmd 8081 .\plugins\jsonl\target\loginsight-jsonl-0.4.1.jar
```

macOS 和 Linux 用户在仓库根目录执行对应的启动命令。

```sh
sh app/replay.sh 8081 plugins/jsonl/target/loginsight-jsonl-0.4.1.jar
```

### 运行发行物

完整解压 `15组_CodexTrace.zip`，进入 `15组_CodexTrace\release\CodexTrace`，在该目录打开 PowerShell。应用、运行依赖、两个解析插件、网页和样例已经随包提供。安装 Java 17 后即可启动。

**课堂演示**建议直接使用以下命令。它同时加载 JSONL 插件和两条固定的公开会话，适用于 Token 历史搜索和 Excel 片段导入。浏览器打开 [http://127.0.0.1:8081/](http://127.0.0.1:8081/)，点击 **Codex**。此时「实时看板」只读取指定的样例目录，左侧可以切换「离线样例」播放三项公开任务。

```powershell
.\app\replay.cmd 8081 .\plugins\jsonl\target\loginsight-jsonl-0.4.1.jar --sessions .\samples\token-demo
```

**查看自己的会话**时，在同一目录用默认命令启动，打开 [http://127.0.0.1:8080/](http://127.0.0.1:8080/)。默认启用基础文本解析和 Codex 插件。要同时导入 JSONL，使用前面源码启动步骤里的 8081 命令，省略 `--sessions` 即可使用本机会话目录。

```powershell
.\app\replay.cmd
```

`app/replay.cmd` 与 `app/replay.sh` 按脚本位置查找 `app/target/loginsight-app-0.4.1.jar`、`app/target/lib/` 和 `samples/`。插件参数中的相对路径从启动目录解析。发行物的提交、Tag、文件摘要和验证结果见并列的 `release/RELEASE.md`。[Maven 版本定义](pom.xml)

### 打开首页和指定会话目录

1. 保持终端打开，访问它打印的地址。默认启动为 [http://127.0.0.1:8080/](http://127.0.0.1:8080/)，上面的带插件示例为 [http://127.0.0.1:8081/](http://127.0.0.1:8081/)。
2. 首页显示「已安装的 Agent」。点 **Codex → 进入看板**，左侧是任务列表，中间是逐轮 Token 图和对话。右上角的「故障回放」用于分析应用日志。JSONL 插件通过导入操作使用。
3. 没有会话时，页面显示查找过的目录。点「打开本地样例」或左侧「离线样例」，应看到「演示数据 · 离线回放」和三个样例项目。点「播放」后可暂停或「重新开始」。
4. 在启动终端按 **Ctrl+C** 停止服务。端口被占用时可换成其他空闲端口，或用 `0` 让系统分配。服务仅监听 `127.0.0.1`。

Codex 会话目录依次取启动参数 `--sessions`、`CODEX_HOME` 下的 `sessions`、当前用户目录下的 `.codex/sessions`。传入的是会话目录本身，路径包含空格时加引号。以下示例在已构建的仓库根目录或发行物的可运行目录执行。

```powershell
.\app\replay.cmd 0 --sessions "$HOME\我的 Codex 记录\sessions"
```

端口之后可以传一个或多个插件 JAR。自定义目录与插件可同时启用，按终端实际打印的地址访问。[启动脚本](app/replay.cmd) · [跨平台脚本](app/replay.sh) · [应用说明](app/README.md)

## 功能与使用

### 跟进任务与查看逐轮 Token

| 你想做什么 | 在看板上怎么操作 |
| --- | --- |
| 看哪些任务在运行 | 打开「实时看板」，在 VS Code 的 Codex 侧栏继续一个会话。看板每 3 秒检查一次本地记录；左侧显示各会话的状态。「本轮已结束」指这一轮已结束，会话仍可继续。 |
| 看哪轮 Token 用得多 | 选中任务，比较各轮柱高和柱顶读数。点柱子即可对照该轮的提问和回复；右上角显示整个会话的累计用量。 |
| 找回上次的解决办法 | 在当前任务顶部搜索旧对话里的关键词。点开命中的轮次，按需加选相邻轮、取消无关段落。核对预览后复制到当前 Codex 对话，或下载 Markdown。 |

在「轮次对话」中可以用下拉框切换轮次。问答按原顺序展示，命令及输出在「执行记录」中展开。停留在旧轮次时，点击「第 N 轮已更新」可查看新内容。结束一次回复后，仍能在原会话继续提问。

**状态来源。** 实时看板递归读取 `rollout-*.jsonl`，只处理已写完的行。`task_started` 和 `task_complete` 分别标记本轮开始和结束，`turn_aborted` 表示中断。接口能识别部分请求用户输入的事件。页面不会仅凭静默时间或普通询问判定需要审批。后台 Guardian 审批会话按来源标记过滤。同一路径的日志被替换后，看板重建该文件的读取位置和会话索引，重新核对来源。

**用量来源。** 柱高和柱顶数字对应单轮，图表右上角显示会话累计。可对照 [Codex 解析器](plugins/codex/src/main/java/org/loginsight/plugin/codex/RolloutParser.java) 和 [轮次聚合](app/src/main/java/org/loginsight/app/BoardSession.java) 核对。

| 日志提供的数据 | 看板如何显示 |
| --- | --- |
| 明确的本轮快照 | 优先使用 `turn_token_usage.total_tokens`。它是本轮截至该时刻的值，同一轮的新快照更新原值。负数、带小数部分的数值和超出 64 位有符号整数范围的计数会被忽略。合法的 0 仍显示为 0。 |
| 会话累计 | 读取 `thread_token_usage.total_tokens` 或 `token_count` 事件中 `info.total_token_usage.total_tokens`。重复快照不相加，已包含的缓存输入不重复计入。 |
| 仅有累计快照 | 只有上一轮已结束、有可信的累计基线且当前累计更大时，才用两者之差计算本轮用量。没有可靠差值时保留缺失状态。 |
| 未提供用量 | 会话累计显示「无用量记录」，轮次显示「无记录」。导入的共享片段显示「未提供」，不参与本机用量计算。 |

### 搜索旧对话并带走上下文

1. 选中正在处理的任务，在顶部「搜索历史对话、命令或输出」输入关键词。搜索覆盖同一 Agent、当前模式下其他已读会话的提问、回复、命令和输出，也包括该看板已导入的共享片段。**当前会话会被排除。**
2. 查看项目、标题、日期、轮次和高亮原句。同一轮的命中会合并，按匹配内容块数、时间降序排列，最多显示 100 轮。点开结果直接定位命中原文，当前任务仍保留在主区域。
3. 默认选中命中的一轮。勾选上一轮或下一轮，展开「查看原文与选择内容」取消无关段落。核对「上下文预览」中的项目、来源会话、轮次、时间及正文。
4. 点「复制上下文」，看到复制成功提示后粘贴到当前 VS Code 或命令行会话继续追问。点「导出 Markdown」可保存相同内容。剪贴板不可用时仍能下载 Markdown。

### 场景一 找回 Token 显示异常的排查过程

当前任务遇到柱顶数字与日志不一致时，可以搜索过去的排查方法。默认「离线样例」只读取 `samples/codex/` 顶层三个文件。[两轮排查记录](samples/codex/token-history/rollout-token-history-demo.jsonl) 位于子目录，使用「实时看板」的目录读取功能载入。

**使用发行物**时，按[课堂演示命令](#运行发行物)启动即可。在 `release/CodexTrace` 目录也可以单独启动以下 8082 实例，直接读取预置的两条记录。

```powershell
.\app\replay.cmd 8082 --sessions .\samples\token-demo
```

**使用源码**时，在已构建的仓库根目录执行以下命令。将 `release-notes` 复制为实时读取器能识别的文件名，用它代表当前任务。两条记录都来自仓库公开样例。

```powershell
New-Item -ItemType Directory -Force -Path .\target\token-demo | Out-Null
Copy-Item .\samples\codex\release-notes.jsonl .\target\token-demo\rollout-release-notes.jsonl
Copy-Item .\samples\codex\token-history\rollout-token-history-demo.jsonl .\target\token-demo\
.\app\replay.cmd 8082 --sessions .\target\token-demo
```

进入刚启动的实例。若终端设置过 `CODEXTRACE_SESSION_ID`，请在未限定单一会话的终端启动，以便同时显示两条记录。

1. 打开终端打印的首页，进入 **Codex → 实时看板**。先选 `release-notes` 下的「整理发布验收清单」。
2. 搜索 **可信的上一轮累计值**，点击「只修当前会话的 Token 显示」第 1 轮。原文要求依次核对原始用量、`/api/board` 的 `turns[].tokens` 和柱顶数字。
3. 加选第 2 轮。预览中应有修复前接口返回 `null`、派生会话元数据覆盖主会话的原因，以及修复后接口与柱顶均为 **1,299,453 Token** 的记录。该数字来自历史回复正文，这份节选本身没有用量事件。
4. 复制两轮上下文，粘贴到当前 Codex 会话继续追问。可同时下载 Markdown 对照内容。[样例来源与字段说明](samples/codex/README.md)

### 场景二 导入队友分享的 Excel 学号问题

**发送方**在历史搜索里选中要分享的轮次和内容，检查标题、正文和命令输出中的私人信息，点击「导出会话片段（JSONL）」。文件只包含选中的非空段落及还原标题、轮次、角色和时间所需的字段。如果标题来自未勾选的提问，预览和导出将使用「共享会话」作为标题。显式命名的标题保留。分享时会遮蔽部分常见路径、账户和凭据，仍应人工检查文件。

**接收方**使用快速开始中加载 JSONL 插件的 8081 实例。在同一个 Codex 看板操作。

1. 点顶部搜索框 →「导入会话片段」，选择收到的文件，或使用 [samples/shared/excel-id.jsonl](samples/shared/excel-id.jsonl)。该入口接收 CodexTrace 导出的共享格式。Codex 原生日志由实时看板读取。
2. 导入后自动进入实时模式，左侧「已导入的会话」选中「Excel 打开 CSV 后学号前导零丢失」。切换两轮原文，第 1 轮解释 `00123` 为何显示成 `123`，第 2 轮说明导入前将学号列设为文本。两轮的 Token 都显示「未提供」。
3. **先切换到另一条会话**，再搜 **学号前导零**。若只有导入片段，点「离线样例」选一条样例会话，再搜索。点「外部导入」的第 2 轮结果，加选上一轮，即可复制两轮问答或导出 Markdown。
4. 回到「实时看板」，点导入卡片旁的「删除」并确认。该记录从本看板和搜索结果中移除，原文件和个人会话保留。刷新网页仍能访问未删除的片段，重启服务后需重新导入。

### 应用日志故障回放

在加载 JSONL 插件的实例中，从首页右上角进入「故障回放」。基础文本每行依次写带时区的时间、请求 ID、服务名、级别和消息，字段用空白分隔，消息可包含空格。用同一组请求比较追加 JSONL 前后的结果。[基础文本解析器](core/src/main/java/org/loginsight/core/text/TextLogParser.java)

| 输入与操作 | 正确结果 |
| --- | --- |
| 选择 [campus.txt](samples/campus.txt)，按「基础文本」导入。点击 08:00 UTC 的错误柱，选择 `R-17`。 | 导入 5 条事件，该分钟有 1 条 ERROR。`R-17` 只包含第 1、3、5 行，`R-18` 的第 2、4 行单独归组。 |
| 追加 [quota.jsonl](samples/quota.jsonl)，选择「JSONL 插件」并导入。重新点同一时段和 `R-17`。 | 同一分钟有 2 条 ERROR，失败请求列表只列一次 `R-17`。时间线有 5 项，顺序为 campus 第 1、3 行，quota 第 1、2 行，campus 第 5 行。 |
| 点击「获取连接超时」。 | 「原始日志」显示 `quota.jsonl` 第 2 行、来源标识和完整原文。 |
| 再选 `campus.txt`，手动将解析格式改成「JSONL 插件」，点击「导入日志」。 | 提示 `campus.txt 第 1 行` 解析失败。重新查询仍为 5 项、2 条 ERROR，本次失败未写入任何记录。 |

事件按时间、文件导入次序、物理行号排序。单行解析器对坏行抛出异常，调用方可继续处理下一行。网页按整份文件提交，任一行失败就放弃本次导入，保留此前成功导入的数据。停用外部插件后基础文本回放仍可使用。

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

| 模块 | 职责和数据流 |
| --- | --- |
| [api](api) | 定义解析接口、统一事件和解析异常。插件依赖这层公开约定。 |
| [core](core) | 发现并选择解析器，内置基础文本格式。回放记录绑定来源、物理行号和原文，分析器按请求关联、排序、按 UTC 分钟统计错误。 |
| [plugins/codex](plugins/codex) | 定义原生会话目录、文件匹配及标题索引规则，从日志中提取用户可见事件和用量。 |
| [plugins/jsonl](plugins/jsonl) | 校验每一行 JSON 并返回统一事件。相同的解析结果可以用于故障回放或恢复共享片段。 |
| [app](app) | 提供本地 HTTP 服务和页面，按 Agent 建立看板，按轮次聚合状态、用量和文本，完成搜索、选择及导出。 |

[ReplayServer](app/src/main/java/org/loginsight/app/ReplayServer.java) 根据请求中的 `agent` 选择 [TaskBoard](app/src/main/java/org/loginsight/app/TaskBoard.java)。每个看板分别维护文件读取位置、会话索引、离线事件和共享片段。即使两个 Agent 使用相同的会话 ID，查详情、搜正文和导入片段都在各自看板中完成。[系统设计、架构图与关键流程](docs/DESIGN.docx)

## 平台核心与插件扩展

### 平台如何加载和使用插件

1. **发现与注册。** 启动器把应用及 `app/target/lib/` 加入类路径，服务再加载端口后指定的 JAR。`ParserRegistry` 用 Java SPI 的 `ServiceLoader.load(LogParser.class, loader)` 读取所有提供者，按 `format()` 返回的 ID 登记。空白或 `null` ID 在发现阶段报错。[注册与选择逻辑](core/src/main/java/org/loginsight/core/ParserRegistry.java)
2. **按用途选择。** `select(format)` 区分大小写，找不到或同名冲突时报告格式名。`agents()` 只列出实现 `AgentLogParser` 的提供者，按 ID 排序。首页通过 `GET /api/agents` 列出入口，点 Codex 打开 `/board?agent=codex`。[首页脚本](app/src/main/resources/web/agents.js)
3. **调用解析器。** 故障回放的 `POST /api/import` 按请求的 `format` 选择解析器。共享片段的 `POST /api/shared-session` 固定选 `jsonl`，逐行解析后再校验 `codextrace-share-v1`、标题、轮号和角色。原生会话则由对应看板按插件规则找文件，逐行调用 `readEvent`。

| 公开接口 | 适用场景与输入输出 |
| --- | --- |
| [LogParser](api/src/main/java/org/loginsight/api/LogParser.java) | 新日志格式。`parse(String line)` 接收去掉行尾换行符的一行文本，返回 [ParsedEvent](api/src/main/java/org/loginsight/api/ParsedEvent.java)。坏行抛出 [ParseException](api/src/main/java/org/loginsight/api/ParseException.java)，宿主补上文件名和物理行号。 |
| [AgentLogParser](api/src/main/java/org/loginsight/api/AgentLogParser.java) | 新 Agent 看板。通过 [SelectiveLogParser](api/src/main/java/org/loginsight/api/SelectiveLogParser.java) 继承基础契约，用 `readEvent(line)` 返回 `Optional<ParsedEvent>`。无关行返回 `Optional.empty()`，错误行抛出解析异常。 |

**独立接入的条件。** 以目标宿主的公开 API 编译插件，把 `org.loginsight:loginsight-api` 声明为 `provided`。API 类由宿主提供，插件自行声明其他依赖，运行时须能从宿主或传入的 JAR 找到它们。插件类提供公开无参构造器，格式 ID 唯一，登记正确，且现有事件模型和页面能表达新增能力时，**无需修改核心源码，也无需重新打包宿主**。新的交互方式或事件语义可能需要宿主配合。

### 如何添加自己的插件

#### 支持新日志格式（以 JSONL 插件为例）

1. 参考 [JsonlLogParser.java](plugins/jsonl/src/main/java/org/loginsight/plugin/jsonl/JsonlLogParser.java) 与 [插件 POM](plugins/jsonl/pom.xml)。实现 `LogParser` 的 `format()` 和 `parse(line)`。JSONL 插件的 ID 是 `jsonl`。它要求 `timestamp`、`requestId`、`service`、`level`、`message` 为非空白字符串，将带时区的时间转为 `Instant`，把级别转为大写。
2. 在插件模块的 `src/main/resources/META-INF/services/org.loginsight.api.LogParser` 中逐行登记实现类全名。现有示例写入 `org.loginsight.plugin.jsonl.JsonlLogParser`。打包后的路径为 `META-INF/services/org.loginsight.api.LogParser`。[JSONL 注册文件](plugins/jsonl/src/main/resources/META-INF/services/org.loginsight.api.LogParser) · [插件源码与测试](plugins/jsonl/src)
3. 在**仓库根目录**安装父 POM 和公开 API，再单独构建插件。已有可运行宿主时只需构建这两部分。开发其他格式时，将第二条命令的 POM 路径换成自己的模块。

```powershell
mvn -pl api -am install
mvn -f plugins/jsonl/pom.xml clean package
```

在已构建的仓库根目录启动并加载插件。若有同端口实例，先按 **Ctrl+C** 停止。

```powershell
.\app\replay.cmd 8081 plugins/jsonl/target/loginsight-jsonl-0.4.1.jar
```

例如，[quota.jsonl](samples/quota.jsonl) 第 2 行会得到时间 `2026-05-12T08:00:04Z`、请求 `R-17`、服务 `quota`、级别 `ERROR` 和消息「获取连接超时」。解析器用 `JSONTokener` 检查对象后的剩余内容，拒绝尾随 `junk` 或第二个 JSON 值。数字类型的 `requestId` 和缺失字段会触发带字段名的 `ParseException`。回放页面提供 `text` 和 `jsonl` 两种选择。接入其他格式后，可以向 `POST /api/import` 发送 UTF-8 请求（`Content-Type: application/json`），在 JSON 对象中指定 `file`、`format` 和 `content`，核对响应中的 `imported` 和错误分布。[JSONL 解析与 JAR 测试](plugins/jsonl/src/test/java/org/loginsight/plugin/jsonl/JsonlLogParserTest.java) · [导入接口用例](app/tests/replay_e2e.py)

#### 接入其他 Agent（以 Codex 插件为例）

参考 [RolloutParser.java](plugins/codex/src/main/java/org/loginsight/plugin/codex/RolloutParser.java)，实现 `AgentLogParser`。例如，若以后接入 Claude Code，需按它实际的目录、文件格式和事件含义实现下表方法。当前随应用提供的 Agent 是 Codex。

| 方法 | 插件需要提供什么 |
| --- | --- |
| `format()`、`displayName()` | 唯一且稳定的格式 ID 和首页显示名。Codex 分别为 `codex`、`Codex`。 |
| `sessionsDirectory()` | 默认日志目录。启动时传入的 `--sessions` 会覆盖各 Agent 的默认目录。 |
| `matchesSessionFile(path, sessionId)` | 筛选实时日志。空 ID 允许读取全部匹配会话。Codex 只读取 `rollout-*.jsonl`，指定 ID 时还检查文件名后缀。 |
| `readEvent(line)` | 保留原始时间，将轮次 ID 放入 `requestId`，事件类别放入 `service`，JSON 正文放入 `message`。没有可展示事件的行返回空值。 |
| `sessionTitles(sessionsDir)`、`matchesDemoFile(path)` | 可选。前者提供会话标题映射，后者选择 `samples/<格式 ID>/` 下的离线文件。默认无标题索引，离线文件沿用空 ID 的匹配规则。 |

例如，`user` 事件的正文可为 `{"kind":"user","text":"原始提问"}`。`session` 提供会话 `id` 和项目目录 `cwd`，`start`、`end` 标记轮次边界，`assistant` 提供回复。`usage` 只填真实存在的 `turnTotal`（本轮累计）和 `total`（会话累计）。事件如何映射到看板见 [BoardSession.apply](app/src/main/java/org/loginsight/app/BoardSession.java)。

Agent 与普通插件共用 `src/main/resources/META-INF/services/org.loginsight.api.LogParser`。Codex 登记的是 `org.loginsight.plugin.codex.RolloutParser`。在仓库根目录执行以下命令可以独立构建 Codex 插件。[Codex 注册文件](plugins/codex/src/main/resources/META-INF/services/org.loginsight.api.LogParser) · [插件 POM](plugins/codex/pom.xml)

```powershell
mvn -B -ntp -pl api -am install
mvn -B -ntp -f plugins/codex/pom.xml clean package
```

默认构建已把 Codex 放入 `app/target/lib/`。新 Agent 使用独立的格式 ID。下面以仓库内的 [FixtureAgent](app/tests/fixtures/FixtureAgent.java) 为例，从公开 API 编译一份独立插件并创建一条 `.trace` 输入。它仅用于演示第三方接入，运行以下命令前请先在仓库根目录完成 Maven 构建。

在仓库根目录用 PowerShell 执行以下命令，产物都写入 `target/fixture-agent/`。

```powershell
$fixtureRoot = '.\target\fixture-agent'
$classes = Join-Path $fixtureRoot 'classes'
$services = Join-Path $classes 'META-INF\services'
$traces = Join-Path $fixtureRoot 'traces'
New-Item -ItemType Directory -Force -Path $services,$traces | Out-Null
javac --release 17 -encoding UTF-8 -cp .\api\target\loginsight-api-0.4.1.jar -d $classes .\app\tests\fixtures\FixtureAgent.java
Set-Content -Encoding Ascii -Path "$services\org.loginsight.api.LogParser" -Value 'fixture.FixtureAgent'
jar --create --file "$fixtureRoot\fixture-agent.jar" -C $classes .
$trace = "session`t" + '{"id":"fixture-demo","cwd":"fixture"}' + "`nuser`t" + '{"text":"Fixture request"}'
Set-Content -Encoding Ascii -Path "$traces\example.trace" -Value $trace
```

在同一个终端启动。端口后依次传入测试插件和 JSONL 插件，`--sessions` 指向刚才准备的输入目录。

```powershell
.\app\replay.cmd 8083 "$fixtureRoot\fixture-agent.jar" .\plugins\jsonl\target\loginsight-jsonl-0.4.1.jar --sessions "$traces"
```

打开 [8083 首页](http://127.0.0.1:8083/)，应同时出现 Codex 和 Fixture Agent。点击 **Fixture Agent**，看到 `fixture` 项目及正文 `Fixture request`。接入自己的插件时，将第一个 JAR 路径和输入目录替换为实际路径，再按插件的 `displayName()` 查找入口。

#### 禁用与重启

外部 JAR 在启动时加载。按 Ctrl+C 停止服务，重启时从命令中去掉要禁用的 JAR，保留其余路径。更换版本时用新 JAR 替换旧路径。在已构建的仓库根目录按需执行以下一条命令。两种方式都保留宿主自带的 Codex。

**只保留外部 JSONL 插件**

```powershell
.\app\replay.cmd 8081 .\plugins\jsonl\target\loginsight-jsonl-0.4.1.jar
```

**停用所有通过参数加载的插件**

```powershell
.\app\replay.cmd 8081
```

#### 验证独立接入与会话隔离

**同一个宿主对照启停。** 使用同一份 `app/target` 和同一个 [excel-id.jsonl](samples/shared/excel-id.jsonl)，只改变启动时的外部 JAR 参数。未加载时应提示缺少插件，加载后能导入两轮，操作见[独立插件验收](#独立插件验收)。[PR #7](https://github.com/shmzl1/loginsight-replay/pull/7) 的独立实现位于 `plugins/jsonl/`。在含 Git 历史的仓库根目录运行下列命令，第一条列出合并带来的文件变化，第二条在核心、API 和应用目录应无输出。

```powershell
git diff --name-only "881024a^1" 881024a
git diff --name-only "881024a^1" 881024a -- api core app
```

**接入第二个 Agent。** [board_e2e.py](app/tests/board_e2e.py) 只用公开 API 编译 [FixtureAgent.java](app/tests/fixtures/FixtureAgent.java)，写入 SPI 登记并生成临时 JAR，再与 JSONL 插件一起交给宿主。在装有 JDK 17 和 Python 3、已完成 Maven 构建的仓库根目录，可单独运行这一用例。

```powershell
python app/tests/board_e2e.py BoardTests.test_agent_provider_is_discovered_and_owns_its_input
```

`/api/agents` 应列出 Codex 和 Fixture Agent，用 `jsonl` 当作 Agent 查询会返回 HTTP 400。两个目录故意使用相同的会话 ID，Codex 读取 rollout 文件，测试插件只匹配 `.trace`。两边各自返回正确项目，Codex 搜不到测试插件的正文。测试向 Fixture Agent 导入 Excel 片段后，直接调用搜索接口并省略当前会话 ID，只有该看板命中第 2 轮。

## 测试与持续集成

### 构建和检查命令

在含顶层 `pom.xml` 的**仓库根目录**执行。第一行使用 JDK 17 和 Maven 3.9 编译各模块，运行 JUnit 5、生成 JAR 并执行 Checkstyle。后面三条命令使用 Python 3 标准库。接口脚本会自行启动临时 Java 服务，使用构建出的 JAR。运行看板测试时还需要 `javac` 在 `PATH` 中。

```powershell
mvn -B -ntp clean verify
python app/tests/replay_e2e.py
python app/tests/board_e2e.py
python classroom/test_project_sessions.py
```

macOS/Linux 可将 `python` 换成 `python3`。单元测试结果在各模块的 `target/surefire-reports/`。只核对核心解析器选择逻辑时，在仓库根目录运行以下命令。

```powershell
mvn -B -ntp -pl core -am -Dtest=ParserRegistryTest "-Dsurefire.failIfNoSpecifiedTests=false" test
```

浏览器回归另需 Node.js、npm 和 Playwright。Windows 下脚本调用已安装的 Edge。在仓库根目录的 PowerShell 中将测试依赖安装到临时目录，以下环境变量只作用于当前终端。

```powershell
$browserTools = Join-Path $env:TEMP "codextrace-browser"
npm.cmd install --prefix "$browserTools" playwright@1.56.1
$env:NODE_PATH = Join-Path $browserTools "node_modules"
node app/tests/board_browser.cjs
```

### 测试文件与关键断言

以下链接直接指向测试源文件。表中 Java 用例的路径按模块标出，源文件均位于对应模块的 `src/test/java/org/loginsight/` 下。

| 测试文件 | 输入或操作 | 关键断言 |
| --- | --- | --- |
| core · [core/text/TextLogParserTest.java](core/src/test/java/org/loginsight/core/text/TextLogParserTest.java) | 校园日志、带时区的时间、空行、缺字段和错误时间 | 正确转为 UTC，级别大写。第 2 行报错后，调用方可单独解析第 3 行。 |
| core · [core/replay/ReplayAnalyzerTest.java](core/src/test/java/org/loginsight/core/replay/ReplayAnalyzerTest.java) | 多请求、跨来源、相同时间戳、空输入 | `R-17` 与 `R-18` 分离。同一时刻先按导入次序再按行号排序。错误逐条计数，失败请求去重。 |
| core · [core/ParserRegistryTest.java](core/src/test/java/org/loginsight/core/ParserRegistryTest.java) | 已注册、未安装、重名、空白及 `null` 格式 | 能选中正确实现。空标识在发现时报告提供者类名，缺失或重名在选择时报告格式名。首页只列 Agent 提供者。 |
| plugins/jsonl · [plugin/jsonl/JsonlLogParserTest.java](plugins/jsonl/src/test/java/org/loginsight/plugin/jsonl/JsonlLogParserTest.java) | 正常五字段、畸形 JSON、尾随内容、缺字段、错误类型和独立 JAR | 解析「获取连接超时」，拒绝尾随文本和第二个 JSON 值。数字 `requestId` 触发带字段名的 `ParseException`。提供者的 `CodeSource` 必须是指定 JAR。 |
| plugins/codex · [plugin/codex/RolloutParserTest.java](plugins/codex/src/test/java/org/loginsight/plugin/codex/RolloutParserTest.java) | 不同文件名、用量快照、缓存明细、无用量、推理记录和坏 JSON | 区分实时与离线匹配规则。总量 30、本轮 14，缓存不重复计算。缺字段不造零，忽略推理内容，坏 JSON 报错。非法计数不截断、不回绕，保留同条记录的其他合法字段。 |
| [app/tests/replay_e2e.py](app/tests/replay_e2e.py) | 真实 HTTP 导入，停用和启用 JSONL，构造 `bad.txt` | `R-17` 从 3 条变 5 条，错误从 1 条变 2 条。逐条比对文件名、行号和原文。坏文件第 2 行返回 400，此前数据仍可查询。 |
| [app/tests/board_e2e.py](app/tests/board_e2e.py) | 回放与复位、文件追加、重复用量、半行写入、会话筛选、第二个 Agent | `release-notes` 从进行中变为本轮已结束。`list-lab` 两轮是 30,043 和 15,239。搜索命中正确轮次，复位恢复初始快照，同 ID 会话与导入片段按 Agent 隔离。覆盖 Guardian 过滤、累计基线、同名文件替换、同秒排序和插件坏行。片段第 3 行的轮号或内层 JSON 无效时整份回滚。 |
| [app/tests/board_browser.cjs](app/tests/board_browser.cjs) | 从首页选择 Codex，回放、点柱、搜“筛选”、勾选两轮、复制粘贴和下载 | 粘贴到文本框的内容和下载的 Markdown 与预览一致。模拟剪贴板写入失败后仍能下载，整个操作无外部页面请求。另验证 Token 排查命中与加选、取消提问后自动标题隐藏、Excel 片段刷新保留、按轮导出 JSONL 和跨窗口删除后的失效命中提示。 |
| [classroom/test_project_sessions.py](classroom/test_project_sessions.py) | 课堂会话绑定、路径与邮箱、允许显示的命令、异常事件和未写完的末行 | 拒绝错误绑定、备份文件和多行命令，隐去私人信息。跳过结构异常的事件后仍能读到下一条有效记录。Windows 下另用模拟进程验证超时清理、忙碌状态复位以及非法请求返回 400。 |

JSONL 插件的 [Maven 配置](plugins/jsonl/pom.xml) 把 JAR 生成提前到 `process-test-classes`，Surefire 把实际产物路径注入 `plugin.jar`。测试通过隔离类加载器发现提供者，校验实际来源，再调用解析方法。共享分组、切换两轮和删除操作的人工核对步骤见[课程验收](#发行物与现场核对)。

启动脚本也覆盖了 Windows 下的 Git Bash 场景。审查 PR #8 时，MSYS 路径转换曾导致 `ClassNotFoundException`。[修订 78e77c0](https://github.com/shmzl1/loginsight-replay/commit/78e77c0) 使用 `cygpath -w` 组装 Windows 类路径，通过 [.gitattributes](.gitattributes) 固定脚本行尾，并将 HTTP 回归纳入 CI。

### 故意改错如何验证测试有效

以下为临时副本中的实际记录。复现 A 的例子时，在副本的 [ParserRegistry.select](core/src/main/java/org/loginsight/core/ParserRegistry.java) 改动判断，前后各运行上面的 `ParserRegistryTest` 命令，观察 `rejectsAmbiguousRegistration`。

| 检查对象 | 临时改动 | 失败与恢复结果 |
| --- | --- | --- |
| A · SPI 选择 | 将 `matches.size() > 1` 放宽为 `matches.size() > 2`。 | 两个同名提供者不再触发异常，重名断言失败 1 项。恢复 `> 1` 后通过。[PR #5](https://github.com/shmzl1/loginsight-replay/pull/5) |
| C · JSONL 契约和产物 | 分别将 `jsonl` 改为 `json`、去掉尾随校验、让 `plugin.jar` 指向不存在的文件。 | 分别失败 3、2、1 项，恢复后通过。首轮测试还验证了去掉级别大写转换会使对应断言失败。[PR #7](https://github.com/shmzl1/loginsight-replay/pull/7) · [首轮记录](https://github.com/shmzl1/loginsight-replay/commit/0774def) |
| D · 时间线排序 | 在 B 的代码副本中反转同时间戳事件的行号排序。 | 排序断言失败 1 项。恢复后该次审查对应的 core 16 项全部通过。[PR #6 审查](https://github.com/shmzl1/loginsight-replay/pull/6#pullrequestreview-5975655677) |

### Checkstyle 与 GitHub Actions

[父 POM](pom.xml) 在 Maven 的 `verify` 阶段执行 Checkstyle，覆盖各模块的 Java 主源码和测试源码。规则检查制表符（`FileTabCharacter`）、通配符导入（`AvoidStarImport`）、控制语句花括号（`NeedBraces`）和未使用的导入（`UnusedImports`）。单独执行 `package` 尚未到达 `verify` 阶段。

[Maven verification 工作流](.github/workflows/verify.yml) 在推送到 `main` 或向 `main`、`feat/codex-task-board` 提交或更新 PR 时触发。Ubuntu 24.04 运行器按以下顺序执行。

1. 检出代码，配置 Temurin 17 和 Maven 缓存，运行 `mvn -B -ntp clean verify`。
2. 运行 `app/tests/replay_e2e.py` 和 `app/tests/board_e2e.py`，验证回放、看板和扩展接入。
3. 在运行器临时目录安装 Playwright 1.56.1 和 Chromium，运行 `app/tests/board_browser.cjs`。
4. 运行 `classroom/test_project_sessions.py`，核对课堂记录筛选和隐私处理。

在 [Actions](https://github.com/shmzl1/loginsight-replay/actions/workflows/verify.yml) 按提交号选中一次运行，展开 `verify` 作业中的具体步骤。可核对的成功运行包括 [#45 · 2a4fe3b](https://github.com/shmzl1/loginsight-replay/actions/runs/48805100958) 和 [#33 · aea6f12](https://github.com/shmzl1/loginsight-replay/actions/runs/47787270375)。GitHub 另列 [SonarCloud 静态分析](https://sonarcloud.io/dashboard?id=shmzl1_loginsight-replay&branch=main)。每次运行只证明对应提交的结果。发行版的本地验证与 CI 状态见 `release/RELEASE.md`。

## 开发与贡献

1. **报告问题。** 先检索 [Issues](https://github.com/shmzl1/loginsight-replay/issues)。提交问题时给出使用的提交或版本、操作系统、Java 版本、启动参数、最小脱敏输入、复现步骤、预期与实际结果。请移除账户、完整私人路径和凭据。
2. **创建分支。** 组外开发者可先 Fork 并克隆自己的仓库。从已同步的 `main` 创建功能分支。在仓库根目录可执行 `git switch -c fix/session-filter`，将分支名换成本次改动的主题。
3. **修改与验证。** 功能改动补正常路径和关键边界断言，修复缺陷补能复现原问题的用例。插件改动要核对 SPI 登记、独立 JAR 来源及停用行为。按[测试与持续集成](#测试与持续集成)运行相关检查。
4. **提交 PR。** 提交并推送自己的分支，向原仓库的 `main` [发起 PR](https://github.com/shmzl1/loginsight-replay/compare)。说明解决的问题、关联 Issue、行为变化和实际执行的命令及结果。小改动可在 PR 中直接说明问题。
5. **审查与合并。** 由熟悉相关模块的其他贡献者核对接口、边界、失败处理和测试，并在 PR 留下具体意见。作者逐条修改或说明取舍。产生新提交后，审查人复核改动和 CI 结果，在同一 PR 记录结论。有合并权限的审查人可直接决定合并，无需组长再次批准。

## 许可证与已知限制

### 许可和参考来源

- 项目采用 [MIT 许可证](LICENSE)，便于教学复用、修改、再分发和独立开发插件。分发代码副本或实质部分时须保留原版权和许可声明。
- 运行时依赖 `org.json:json:20260814`，其 POM 标注为 Public Domain。发行时随依赖保留来源及上游声明。[JSON-java 许可](https://github.com/stleary/JSON-java/blob/master/LICENSE)
- 随包字体使用 SIL Open Font License 1.1。再分发字体时保留版权和许可证，字体不得单独销售。修改字体时须遵守保留字体名称条款。[字体许可全文](app/src/main/resources/META-INF/licenses/NotoSansSC-OFL.txt)
- JUnit 5 用于单元测试，Maven 插件用于构建和检查，Playwright 用于浏览器回归。它们属于开发工具，运行网页无需安装。页面布局参考 [Plane](https://github.com/makeplane/plane) 的工作项层次和 [AFFiNE](https://github.com/toeverything/AFFiNE) 的工作空间导航，界面与交互由本项目实现。

### 数据、环境与兼容性

- 服务面向本机单用户，前端资源随应用提供。本地日志只读，索引和导入记录保存在进程内存中。首次扫描大目录需要时间。服务没有账号系统、外部数据库或跨机器同步。
- 文件使用 UTF-8。网页导入的 JSON 请求体上限为 8 MiB，文件经过 JSON 转义后也须满足限制。会话片段使用 `codextrace-share-v1`，普通应用 JSONL 请走「故障回放」。复制与 Markdown 按预览保留原文，分享前应复核所选内容。
- Codex 原生解析依赖已识别的事件和字段。未知事件可能跳过，未写完的行留待下次刷新。用量按日志记录展示，不估算费用。看板不会自动把内容发送给模型。
- 插件与宿主在同一 JVM 中运行，按启动时的类路径加载，暂不支持热加载、插件市场和进程级隔离。接口签名或事件含义出现不兼容变更时，先按目标 API 适配、重新编译插件并验证，再配套升级。旧插件应使用与之兼容的宿主。[接口与兼容策略](docs/DESIGN.docx)

## 附录：课程验收与分工记录

### 发行物与现场核对

在 `release/CodexTrace` 执行[课堂演示命令](#运行发行物)，打开 8081 首页。交付包中的 `project/` 保留完整 Git 历史、源码、测试、CI、README、许可证和设计文档，`release/` 存放可运行程序及 `RELEASE.md`。演示使用随包公开样例，按下表从输入核对到输出。

| 验收项 | 输入与操作 | 正确结果及判断依据 |
| --- | --- | --- |
| 任务与状态 | 启动后从「已安装的 Agent」点 Codex →「离线样例」。选 `release-notes`，点击播放、暂停、继续。 | 列表包含 `atlas-ui`、`list-lab` 和 `release-notes`。暂停时事件进度停止，播完后当前轮从「进行中」变为「本轮已结束」，累计 60,527。点「重新开始」回到初始进度。 |
| 逐轮用量 | 选中 `list-lab`，依次点击第 1、2 根柱。 | 两轮为 30,043 和 15,239，累计 45,282。第一轮要求筛选待办，第二轮要求补空结果用例。[原始样例](samples/codex/list-lab.jsonl) |
| 搜索与上下文 | 切回 `release-notes`，搜“筛选”。点 `list-lab` 第 1 轮，加选第 2 轮，取消再勾回一段。复制到空白文本并下载 Markdown。 | 命中 `list-lab` 两轮。预览随勾选变化，粘贴和下载正文与最终预览一致，包含 `OPEN   Filter toolbar` 和 `OPEN   Keyboard focus`。 |
| Token 排查 | 按[场景一](#场景一-找回-token-显示异常的排查过程)进入指定样例目录对应的实时看板，选「整理发布验收清单」，搜“可信的上一轮累计值”。 | 命中「只修当前会话的 Token 显示」第 1 轮。加选第 2 轮，能核对定位过程、`null` 和回复中记录的 1,299,453。 |
| 独立扩展 | 按下文启停 JSONL 插件，两次使用同一份 [excel-id.jsonl](samples/shared/excel-id.jsonl)。 | 未启用时提示缺少插件，启用后出现两轮原文。从另一会话搜索能定位第 2 轮，删除后该片段消失。 |
| 回放与错误处理 | 在 8081 实例按[应用日志故障回放](#应用日志故障回放)导入 `campus.txt` 和 `quota.jsonl`，最后故意用 JSONL 解析文本文件。 | `R-17` 由 3 条变 5 条，08:00 UTC 的 ERROR 由 1 条变 2 条。「获取连接超时」对应 quota 第 2 行。失败时指明文件和行号，此前数据保留。 |
| 质量与交付 | 核对[设计文档](docs/DESIGN.docx)的架构图和流程图、[测试断言及 CI](#测试与持续集成)、下方 Review 和 `release/RELEASE.md`。 | 在解压后的 `project/` 用 `git rev-parse HEAD` 和 `git rev-parse "v0.4.1^{commit}"` 核对提交，按记录逐个比对发行文件的 SHA-256，再从 `release/` 的可运行目录启动。 |

#### 独立插件验收

在 `release/CodexTrace` 目录打开 PowerShell。先按 Ctrl+C 停止已有实例，保持应用 JAR、依赖和会话目录一致。两次都导入 `samples\shared\excel-id.jsonl`，只改变插件加载参数和端口。直接从源码构建演示时，在仓库根目录运行并将以下两处 `.\samples\token-demo` 换成[场景一](#场景一-找回-token-显示异常的排查过程)已准备的 `.\target\token-demo`。

**1. 停用外部插件**

```powershell
.\app\replay.cmd 8080 --sessions .\samples\token-demo
```

打开 `http://127.0.0.1:8080/`，点击 **Codex → 顶部搜索框 → 导入会话片段**，选择样例。页面应提示「未启用 JSONL 导入插件」。

**2. 启用 JSONL 插件**

按 **Ctrl+C** 停止服务，在同一目录运行以下命令。

```powershell
.\app\replay.cmd 8081 .\plugins\jsonl\target\loginsight-jsonl-0.4.1.jar --sessions .\samples\token-demo
```

打开 `http://127.0.0.1:8081/`，从首页进入 Codex，重复导入。左侧应选中「Excel 打开 CSV 后学号前导零丢失」，中间可查看两轮原文。**先切换到 `release-notes` 会话**，再搜“学号前导零”，应命中第 2 轮。

在命中结果中加选上一轮，预览应同时包含 `00123` 变成 `123` 的原因及「从文本/CSV」导入时将学号列设为文本的方法。回到「实时看板」，刷新后仍可见导入记录。确认删除后，列表和搜索结果中应移除该片段。

### 团队分工与协作记录

第 15 组组长为黄钧（A）。每人使用本人账号提交至少一项实质代码或测试改动，审查至少一次队友的修改，记录意见、处理和复核结果。交叉审查安排为 B 审 A、D 审 B、A 审 C、C 审 D。

| 成员（学号） | 主要贡献 | 任务与交付 |
| --- | --- | --- |
| A 黄钧（2024302131066） | 公开解析接口、SPI 发现与调度；开发 Codex 原生日志插件及任务看板，支持逐轮 Token、历史搜索和上下文导出。完成课堂样例与隐私过滤、共享片段导入、Agent 插件发现和会话隔离。 | [Issue #1](https://github.com/shmzl1/loginsight-replay/issues/1) · [契约 #5](https://github.com/shmzl1/loginsight-replay/pull/5) · [测试 #9](https://github.com/shmzl1/loginsight-replay/pull/9) · [看板 #11](https://github.com/shmzl1/loginsight-replay/pull/11) · [课堂样例 PR #12](https://github.com/shmzl1/loginsight-replay/pull/12) · [共享导入](https://github.com/shmzl1/loginsight-replay/commit/878c94f) · [Agent 接入](https://github.com/shmzl1/loginsight-replay/commit/036d319) |
| B 焦思源（2023302071271） | 基础文本解析、按请求编号关联事件、回放排序和错误统计。 | [Issue #2](https://github.com/shmzl1/loginsight-replay/issues/2) · [PR #6](https://github.com/shmzl1/loginsight-replay/pull/6) |
| C 郑世超（2024302111024） | 独立 JSONL 插件、SPI 注册、输入校验及独立 JAR 测试。 | [Issue #3](https://github.com/shmzl1/loginsight-replay/issues/3) · [PR #7](https://github.com/shmzl1/loginsight-replay/pull/7) |
| D 林宸宇（2023302081285） | 本地故障回放网页、发行启动器、原文定位和 HTTP 端到端验证。 | [Issue #4](https://github.com/shmzl1/loginsight-replay/issues/4) · [PR #8](https://github.com/shmzl1/loginsight-replay/pull/8) |

A 负责 `core/` 的解析器注册与调度，B 负责基础文本解析和回放分析。C 依据公开 API 独立实现 JSONL 插件，D 调用 B 的分析结果展示错误分布、失败请求、时间线和原始行。A 在此基础上接入 Codex 原生会话，并把按格式选择解析器的能力扩展到独立 Agent 看板。

由 A 的账号发布的两条合并后自动审查意见，均对应修复提交 `9f4f977`。原 PR 保留了代码位置和复核结果。

- [#11 看板与上下文](https://github.com/shmzl1/loginsight-replay/pull/11#issuecomment-7643874045) 的同路径文件替换会残留旧会话，自动标题还可能带出未选提问。修复后重新识别文件并让标题跟随选段，9 项看板接口测试通过，Edge 核对了实际导出内容。共享片段内层 JSON 的尾随内容也会被拒绝，第三方 Agent 的单条异常记录不再阻断后续读取。
- [#12 课堂会话](https://github.com/shmzl1/loginsight-replay/pull/12#issuecomment-7643881029) 在续轮超时且清理工具不可用时可能一直显示忙碌。修复后限制清理等待时间、回填执行结果并释放忙碌状态，同时收紧命令与凭据筛选。Windows 下 7 项课堂测试通过，超时和清理失败由模拟进程复现。

### 成员贡献与 AI 核验

表中各次测试的数量对应关联提交或 PR 的验证范围。

| 姓名（学号） | 本人实质改动及 Commit/PR | 审查他人的改动及结果 | 关键决策与 AI 核验 |
| --- | --- | --- | --- |
| A 黄钧（2024302131066） | [Issue #1](https://github.com/shmzl1/loginsight-replay/issues/1) · 初始化工程，完成[解析契约与 SPI #5](https://github.com/shmzl1/loginsight-replay/pull/5)、[边界测试 #9](https://github.com/shmzl1/loginsight-replay/pull/9)。后续开发 [Codex 看板 #11](https://github.com/shmzl1/loginsight-replay/pull/11)、[课堂样例 #12](https://github.com/shmzl1/loginsight-replay/pull/12)、[共享导入](https://github.com/shmzl1/loginsight-replay/commit/878c94f)和 [Agent 接口与隔离](https://github.com/shmzl1/loginsight-replay/commit/036d319)。 | [审查 C 的 #7](https://github.com/shmzl1/loginsight-replay/pull/7#pullrequestreview-6033558052) 时在 `b63ee05` 发现尾随内容、非字符串字段和 JAR 来源校验问题。C 以 [ac43233](https://github.com/shmzl1/loginsight-replay/commit/ac43233) [修复并回应](https://github.com/shmzl1/loginsight-replay/pull/7#issuecomment-7235778422)。A 在 `5e724f6` 复测尾随 `junk`、数字 `requestId` 和 JAR 来源，[复核通过](https://github.com/shmzl1/loginsight-replay/pull/7#pullrequestreview-6106443290)，合并为 `881024a`。另[核准 #10 的审查记录](https://github.com/shmzl1/loginsight-replay/pull/10#pullrequestreview-6214867590)。 | 采纳 AI 建议，仅在测试资源登记测试提供者。JDK 17 下 5 项测试通过，核对生产 JAR 未包含测试提供者。[决策记录](https://github.com/shmzl1/loginsight-replay/commit/2623eb3)<br>另对照 [list-lab](samples/codex/list-lab.jsonl) 核实两轮合计 45,282。[课堂测试](classroom/test_project_sessions.py)覆盖样例筛选和续轮异常。 |
| B 焦思源（2023302071271） | [Issue #2](https://github.com/shmzl1/loginsight-replay/issues/2) · 在 [feat/text-replay](https://github.com/shmzl1/loginsight-replay/tree/feat/text-replay) 实现文本解析、跨来源关联、稳定排序和 UTC 分钟统计。[提交 ff31fef](https://github.com/shmzl1/loginsight-replay/commit/ff31fef) · [PR #6](https://github.com/shmzl1/loginsight-replay/pull/6) | [审查 A 的 #5](https://github.com/shmzl1/loginsight-replay/pull/5#pullrequestreview-5970386661) 时提出补测 `format()` 返回 `null` 或空白。A [回应并补测](https://github.com/shmzl1/loginsight-replay/pull/5#issuecomment-7119643410)，B 在 [4b64d2d](https://github.com/shmzl1/loginsight-replay/commit/4b64d2d) 核对异常类型和提供者类名，[复核 #9 通过](https://github.com/shmzl1/loginsight-replay/pull/9#pullrequestreview-6095485512)。 | 采纳 AI 建议，在回放记录中保留来源标识、文件名、物理行号和原文。16 项 Maven 测试通过，逐行核对 `campus.txt`，来源和原文一致。[验证记录](https://github.com/shmzl1/loginsight-replay/commit/11d3cc3) |
| C 郑世超（2024302111024） | [Issue #3](https://github.com/shmzl1/loginsight-replay/issues/3) · 在 `feat/jsonl-plugin` 完成 [JSONL 独立解析插件 #7](https://github.com/shmzl1/loginsight-replay/pull/7)。[5fe8254](https://github.com/shmzl1/loginsight-replay/commit/5fe8254) 实现解析和 SPI，`0774def` 记录首轮核验，`ac43233` 修复三项问题，`2487cfe` 同步主线并解决 README 冲突。 | [审查 D 的 #8](https://github.com/shmzl1/loginsight-replay/pull/8#pullrequestreview-6124936773) 提出 3 项必改、4 项建议。经 D 同意，C 在 [78e77c0 逐条修订](https://github.com/shmzl1/loginsight-replay/pull/8#issuecomment-7300401925)，修正表格、文件换行和测试数字，处理 Git Bash 路径转换并将 HTTP 回归纳入 CI。[复核通过](https://github.com/shmzl1/loginsight-replay/pull/8#pullrequestreview-6124941326)，合并为 `7f4b780`。 | 采用 AI 辅助生成的 JSONL 解析与测试骨架，选用 `org.json`，API 设为 `provided`。[首轮核验](https://github.com/shmzl1/loginsight-replay/commit/5fe8254)确认 SPI 可发现真实 JAR。去掉级别大写转换后断言失败，恢复后通过。修复后 JDK 21（目标 17）和 Maven 3.9.16 验证 core 18 项、JSONL 14 项通过，Checkstyle 0 违规。独立 JAR 未打入 API 或 `org.json`，宿主 2 项 HTTP 测试通过。 |
| D 林宸宇（2023302081285） | [Issue #4](https://github.com/shmzl1/loginsight-replay/issues/4) · 完成 Web 故障回放、发行启动器和 HTTP 端到端测试，覆盖导入、错误分布、时间线与原文定位。[提交 0ea99cf](https://github.com/shmzl1/loginsight-replay/commit/0ea99cf) · [6f9b456](https://github.com/shmzl1/loginsight-replay/commit/6f9b456) 同步主线并解决冲突 · [PR #8](https://github.com/shmzl1/loginsight-replay/pull/8) | [审查 B 的 #6](https://github.com/shmzl1/loginsight-replay/pull/6#pullrequestreview-5975655677)，核对同一分钟多条错误只列一次失败请求，以及相同时间戳的导入次序和行号。反转行号排序触发失败，恢复后通过，审查结论为批准。[排序与去重说明](https://github.com/shmzl1/loginsight-replay/pull/6#issuecomment-7010557393) | [采纳 AI 建议](https://github.com/shmzl1/loginsight-replay/commit/c2a0e7c)，复用 B 的分析接口，通过可选 JAR 启停 JSONL。Edge 核对 `campus.txt` 第 5 行和 `quota.jsonl` 第 2 行原文。同步主线后，[32 项单元测试和 2 项 HTTP 测试通过](https://github.com/shmzl1/loginsight-replay/pull/8#issuecomment-7278440447)。 |

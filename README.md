# CodexTrace

Codex 本地任务看板

## 下载、解压、启动

1. **下载** `15组_CodexTrace.zip`，准备 Java 17 或更新版本。
2. **解压整个 ZIP**，打开其中的 `15组_CodexTrace/release/CodexTrace` 目录，在这里打开 PowerShell。
3. **启动** `.\app\replay.cmd`，用浏览器打开终端打印的回环地址。发行包已包含应用、运行依赖、字体、SPI 插件和验收专用样例；运行时无需 Maven、Node 或 Python。

缺少 Codex 记录时，页面显示查找的目录，可点「打开本地样例」。想直接演示，可打开同一地址的 `/?mode=demo`。停止服务在终端按 Ctrl+C。

| 需求 | 从解压根目录执行 |
| --- | --- |
| 使用默认目录和端口 | `.\app\replay.cmd` |
| 自行选择空闲端口 | `.\app\replay.cmd 0` |
| 自定义已有会话目录（支持空格） | `.\app\replay.cmd --sessions "$HOME\我的 Codex 记录\sessions"` |
| 指定端口和目录 | `.\app\replay.cmd 8090 --sessions "$HOME\我的 Codex 记录\sessions"` |
| 启用兼容 JSONL 故障回放 | `.\app\replay.cmd 8081 plugins/jsonl/target/loginsight-jsonl-0.3.0.jar` |

会话目录优先级为 `--sessions`、`CODEX_HOME/sessions`、当前用户主目录的 `.codex/sessions`。应用只读会话，监听 `127.0.0.1`。启动脚本按自身位置寻找运行包和离线数据。源码开发时先在仓库根目录执行 `mvn -B -ntp package`。可在 VS Code 集成终端启动后继续侧栏会话；若终端已设置 `CODEXTRACE_SESSION_ID`，实时模式仅显示指定会话。[工程仓库](https://github.com/shmzl1/loginsight-replay)

**实时看板。** 每 3 秒检查 CODEX_HOME/sessions，未设置时读取用户主目录的 .codex/sessions。服务仅监听 127.0.0.1，按完整 UTF-8 行增量读取，保留未写完的最后一行。项目取自 cwd 的末级目录，会话标题优先取 session_index.jsonl，否则取首条可见用户要求。历史检索覆盖当前已读入的其他会话，按命中内容块数量和时间排序，最多显示 100 个匹配轮次。搜索面板可查看来源、加选相邻轮、取消单段，然后复制或下载完整 Markdown。原始记录只在本机读取。

**状态与计量。** task_started 表示本轮开始，task_complete 只表示本轮结束。仅在看到明确的用户输入请求时显示待处理；未观察到可可靠核对的通用审批或整个任务完成字段。Codex 0.174.0-alpha.17 的 token_usage_record 含响应、轮次和会话快照，直接读取 turn_token_usage / thread_token_usage 的 total_tokens。兼容 token_count 的累计快照；仅在有上一轮累计基线时计算差值。镜像快照不会累加，缓存输入计数不另加。无字段时显示无用量记录。本版面向该结构的本地 rollout，不读取归档或远端会话，不显示内部推理。大型会话首次索引需等待。

**两分钟演示。** 选择离线演示，选中「整理发布验收清单」，播放至命令与第二轮用量出现。查看 60,527 个累计 Token，点击第一轮再返回第二轮。点「查历史」，键入「筛选」，选 list-lab 的第一轮。加选下一轮，预览命令和 OPEN 输出；复制到空白底稿后导出 Markdown 对照。重置会恢复同一组真实事件。三份公开样例来自独立干净工程。[来源与人工核对值](samples/codex/README.md)

## 版本与验证

课堂正式版 v0.2.0 对应 main 提交 `aea6f1293d3ee9f27cabf0513ba768609d6b4ade`。[正式版 CI](https://github.com/shmzl1/loginsight-replay/actions/runs/47787270375)。本次 v0.3.0 交付 CodexTrace 看板与可移植发行目录，最终提交和制品摘要见包内 release/RELEASE.md。

本分支由 A 使用 AI 辅助开发，在原工程上增加 plugins/codex、Java 看板查询和网页；原四人的 v0.1.0 贡献记录保留如下。历史 #12 已先进入看板分支、#11 随后合入 main；实际审查以 GitHub 上已有记录为准。

独立插件构建顺序为 `mvn -pl api -am install`、`mvn -f plugins/codex/pom.xml clean package`。插件通过原 LogParser SPI 注册 codex 格式，使用 SelectiveLogParser 扩展读取可展示记录，app 的 runtime 依赖负责将独立 JAR 带入发行目录。原 JSONL JAR 仍可通过第二个启动参数启停。

本地 Python 回归为 `python app/tests/replay_e2e.py` 和 `python app/tests/board_e2e.py`。浏览器回归为 `node app/tests/board_browser.cjs`，仅开发测试需要 Node、Playwright 和浏览器（Windows 使用 Edge）；CI 安装方式见工作流。断网发行物无需这些测试工具。界面字体子集及其 SIL OFL 许可随包提供。设计参考 Plane 的工作项层次与 AFFiNE 的工作空间导航，页面和交互在本仓库自行实现。

## 团队分工与开工入口

| 成员 | 负责什么 | 第一步做什么 | 完成时怎样验收 | 任务入口 |
| --- | --- | --- | --- | --- |
| A · 组长（shmzl1） | 公开解析接口、统一日志模型、SPI 发现与核心调度，维护 CI，组织发布 | 提交解析契约和测试 PR，请 B 审查 | 能发现并选中已注册的解析器；选择未安装的格式时，错误信息包含格式名 | [A · #1](https://github.com/shmzl1/loginsight-replay/issues/1) |
| B | 基础文本解析、按 requestId 关联事件、时间排序、错误统计与失败请求筛选 | 先审 A 的契约 PR，合并后用文本样例写第一条解析测试 | 不同请求不串线，坏行能定位到文件和行号，同一请求的跨服务事件按时间排列 | [B · #2](https://github.com/shmzl1/loginsight-replay/issues/2) |
| C | 独立 JSONL 解析插件、SPI 注册、独立打包和插件测试 | 阅读公开契约，对照 JSONL 样例核对字段映射，契约合并后实现插件 | 加入插件 JAR 后可读取 JSONL，核心源码无需改动；坏行有明确反馈，停用插件后基础文本仍可分析 | [C · #3](https://github.com/shmzl1/loginsight-replay/issues/3) |
| D | 本地网页、文件导入、错误分布图、请求时间线、原始行定位与端到端测试 | 用样例梳理点击流程，与 B 对齐错误时段、失败请求、事件和来源定位所需的字段 | 从错误高峰能点到失败请求，再点到原始文件和行号；导入插件日志后，同一时间线出现新增事件 | [D · #4](https://github.com/shmzl1/loginsight-replay/issues/4) |

**模块边界。** A 维护 `api/`、`org.loginsight.core.ParserRegistry`。#8 在 `ReplayServer.importFile` 复用解析器注册表并完成输入调度。B 在 `org.loginsight.core.text` 实现文本解析，在 `org.loginsight.core.replay` 消费统一记录、关联请求并计算统计结果。A、B 的测试分别放在对应包。C 在 `plugins/jsonl/` 仅使用公开 API 和自身 JSON 依赖，把 JSONL 映射为统一记录。D 在 `app/` 调用 B 的分析结果展示页面。

**协作记录。** [A 的契约 PR #5](https://github.com/shmzl1/loginsight-replay/pull/5) 合并后，B、C、D 分别完成文本回放、JSONL 插件和本地页面。下方成员表记录了审查意见、处理与复核。

**协作与留痕。** 每人使用本人账号，至少完成一项实质代码或测试修改，为该修改开 PR 并关联任务 Issue。交叉审查安排为 **B 审 A、D 审 B、A 审 C、C 审 D**。审查人在 PR 中记录具体意见，作者提交修改或有依据的回应，并记录处理结果。有新提交时由审查人复核，确认后可直接合并，无需组长再次批准。每人至少实际审查一次他人的修改，能解释一条完整运行流程及一项他人接口。实际贡献、审查及处理结果填写在下方“成员贡献与 AI 核验”表。

课程允许 2—4 人。本组四人聚焦一个核心场景、一种 SPI 机制和一个独立扩展，四个 Issue 对应本组分工。

## 兼容入口 · 应用故障回放

兼容 v0.1.0。当前发行目录 `release/CodexTrace/` 内含应用、运行依赖、插件、启动器和样例。安装 Java 17，将 java 加入 PATH，在该目录下打开 PowerShell：

```powershell
.\app\replay.cmd
```

浏览器打开终端显示的地址（默认 http://127.0.0.1:8080），点右上角「应用故障回放」进入 /replay，导入 samples/campus.txt。停止进程后，按下方插件命令重启并重新导入两份日志。macOS/Linux 可从同一目录运行 `sh app/replay.sh`，参数相同。

从源码构建时，在仓库根目录使用 JDK 17、Maven 3.9 与 Python 3：

```sh
mvn -B -ntp clean verify
python app/tests/replay_e2e.py
```

构建后在仓库根目录运行同一启动命令。main 推送及面向 main 的 PR 自动运行 JUnit、Checkstyle 和 HTTP 端到端测试。[CI 工作流](https://github.com/shmzl1/loginsight-replay/actions/workflows/verify.yml)

## v0.1.0 版本说明

首次课程交付包含文本导入、按 UTC 分钟统计错误、按 requestId 跨服务回放、原文定位和可独立打包的 JSONL 插件。网页按文件提交；坏行的文件名及行号用于修正后重试。离线发行物的运行记录与 SHA-256 见交付包里的 release/RELEASE.md。

## 样例与人工核对

先导入 [campus.txt](samples/campus.txt)，再启用插件并导入 [quota.jsonl](samples/quota.jsonl)。两份文件都是虚构的 UTF-8 数据。文本每行前四个空格分隔字段依次为时间、请求、服务和级别，剩余内容为消息。JSONL 每行一个对象，字段见设计初稿。

| 导入数据 | 08:00 UTC 分钟内 ERROR 数 | R-17 时间线（文件和物理行号） |
| --- | ---: | --- |
| 仅基础文本 | 1 | campus:1 → campus:3 → campus:5 |
| 两份日志 | 2 | campus:1 → campus:3 → quota:1 → quota:2 → campus:5 |

两次都应筛出一个失败请求 R-17。R-18 只含 campus 第 2、4 行。选中“获取连接超时”应显示 quota.jsonl 第 2 行完整原文。上方错误分布、中央时间线与右侧深色原文面板都由导入数据驱动。

### B 与 D 的回放数据接口

B 提供下列三组查询结果，D 将它们用于图表、请求选择和原文面板。双方可分别用同一份预期结果写分析断言和页面测试，联调时由页面读取真实结果。

| 查询输入 | 返回字段 | 字段含义 |
| --- | --- | --- |
| 当前已导入的日志 | `errorBuckets[]` 中每项含 `minuteStart`、`errorCount` | UTC 分钟起点（ISO 8601）与该分钟 ERROR 事件数（整数）。 |
| 选中的 `minuteStart` | `failedRequestIds[]` | 该分钟出现 ERROR 的请求标识，字符串去重；无匹配时为空数组。 |
| 选中的 `requestId` | `timeline[]` | 该请求跨分钟、跨来源的全部事件。每项包含五个解析字段及宿主提供的 `sourceId`（本次导入的来源标识）、`sourceFile`（显示名）、`lineNumber`（从 1 开始的物理行号）、`rawLine`（去掉换行符的原文）。时间升序，同一时刻按导入次序、行号排序。 |

**联调样例。** 依次导入上方两份文件，选择 08:00 UTC 和 R-17。以下为三次查询的预期输出，示例用文件名作来源标识。同名文件分别导入时，宿主须分配不同的 `sourceId`。

```json
{
  "errorBuckets": [{"minuteStart": "2026-05-12T08:00:00Z", "errorCount": 2}],
  "failedRequestIds": ["R-17"],
  "timeline": [
    {"timestamp": "2026-05-12T08:00:00Z", "requestId": "R-17", "service": "campus", "level": "INFO", "message": "收到选课请求", "sourceId": "campus.txt", "sourceFile": "campus.txt", "lineNumber": 1, "rawLine": "2026-05-12T08:00:00Z R-17 campus INFO 收到选课请求"},
    {"timestamp": "2026-05-12T08:00:02Z", "requestId": "R-17", "service": "campus", "level": "INFO", "message": "调用名额服务", "sourceId": "campus.txt", "sourceFile": "campus.txt", "lineNumber": 3, "rawLine": "2026-05-12T08:00:02Z R-17 campus INFO 调用名额服务"},
    {"timestamp": "2026-05-12T08:00:03Z", "requestId": "R-17", "service": "quota", "level": "INFO", "message": "等待数据库连接", "sourceId": "quota.jsonl", "sourceFile": "quota.jsonl", "lineNumber": 1, "rawLine": "{\"timestamp\":\"2026-05-12T08:00:03Z\",\"requestId\":\"R-17\",\"service\":\"quota\",\"level\":\"INFO\",\"message\":\"等待数据库连接\"}"},
    {"timestamp": "2026-05-12T08:00:04Z", "requestId": "R-17", "service": "quota", "level": "ERROR", "message": "获取连接超时", "sourceId": "quota.jsonl", "sourceFile": "quota.jsonl", "lineNumber": 2, "rawLine": "{\"timestamp\":\"2026-05-12T08:00:04Z\",\"requestId\":\"R-17\",\"service\":\"quota\",\"level\":\"ERROR\",\"message\":\"获取连接超时\"}"},
    {"timestamp": "2026-05-12T08:00:05Z", "requestId": "R-17", "service": "campus", "level": "ERROR", "message": "名额服务调用失败", "sourceId": "campus.txt", "sourceFile": "campus.txt", "lineNumber": 5, "rawLine": "2026-05-12T08:00:05Z R-17 campus ERROR 名额服务调用失败"}
  ]
}
```

## 独立插件与导入行为

在仓库根目录运行 `mvn -pl api -am install` 安装公开 API 和父 POM，再执行 `mvn -f plugins/jsonl/pom.xml clean package`。插件通过 `META-INF/services/org.loginsight.api.LogParser` 注册。它是薄 JAR，运行时复用宿主提供的 API 和 org.json。Windows 启用命令如下：

```powershell
.\app\replay.cmd 8080 plugins/jsonl/target/loginsight-jsonl-0.3.0.jar
```

省略插件参数并重启即可停用，重启后重新导入样例，无需修改或重打包宿主。单次导入的 UTF-8 JSON 请求上限为 8 MiB。文本解析器按行报告错误，调用者可以继续送入下一行。网页选择整文件提交：任一行解析失败时显示文件和物理行号，丢弃该文件已暂存的事件，保留先前成功导入的文件。`ReplayServer.importFile` 负责按格式分派、来源标识、文件名、行号和原文，使用 B 的 `ReplayRecord` 存储，页面调用 B 的分析结果。

## 成员贡献与 AI 核验

| 姓名/学号（本人补充） | 本人改动及 Commit/PR | 审查他人的改动及结果 | 关键决策与 AI 核验 |
| --- | --- | --- | --- |
| A | 初始化；[公开契约与 SPI 发现 PR #5](https://github.com/shmzl1/loginsight-replay/pull/5)、[边界测试 #9](https://github.com/shmzl1/loginsight-replay/pull/9) | 审查 [C 的 #7](https://github.com/shmzl1/loginsight-replay/pull/7#pullrequestreview-6033558052)，复测尾随内容、字段类型和 JAR 来源后[批准合并](https://github.com/shmzl1/loginsight-replay/pull/7#pullrequestreview-6106443290)；[复核 #10 留痕](https://github.com/shmzl1/loginsight-replay/pull/10#pullrequestreview-6214867590)。 | 采用 AI 建议，将测试提供者仅注册在 test 资源中。JDK 17 实测 5 项测试通过，生产 JAR 未包含测试提供者。临时副本改错重名检查后 1 项失败，恢复后全部通过。 |
| B | [基础文本解析与请求回放](https://github.com/shmzl1/loginsight-replay/tree/feat/text-replay)，提交 `ff31fef` | 审查 [A 的 PR #5](https://github.com/shmzl1/loginsight-replay/pull/5)，提出补充 `format()` 空白或 `null` 测试的意见；PR 已合并到 `main` | 采用将来源、文件、行号和原文保存在回放记录中的建议；用 16 项 Maven 测试和 `campus.txt` 行号核对，结果通过 |
| C | 分支 `feat/jsonl-plugin`；提交 `5fe8254`（插件实现）、`0774def`（首轮留痕）、`ac43233`（按 A 审查修复三项）、`2487cfe`（合入 main 并解决 README 冲突）；[JSONL 独立解析插件 PR #7](https://github.com/shmzl1/loginsight-replay/pull/7)（关联 Issue #3）。新增 `JsonlLogParser`（格式标识 `jsonl`）、SPI 登记与 14 项测试，其中 JAR 用例改由构建注入真实产物。 | 审查 [D 的 PR #8](https://github.com/shmzl1/loginsight-replay/pull/8)（交叉审查：C 审 D），提出 3 项必改 + 4 项建议：[审查意见](https://github.com/shmzl1/loginsight-replay/pull/8#pullrequestreview-6124936773)。D 同意由审查人直接修订，修订提交 `78e77c0` 逐条落实后[复核通过](https://github.com/shmzl1/loginsight-replay/pull/8#pullrequestreview-6124941326)并合并（main `7f4b780`）。 | 采纳 A 的三条审查意见：尾随内容用 `JSONTokener` 严格拒绝；非字符串字段按公开契约转 `ParseException` 并带字段名；`plugin.jar` 由 surefire 注入、`jar` 目标提前到 `process-test-classes`，测试在隔离类加载器中断言提供者 CodeSource 指向该 JAR。JDK 21（`release` 17）+ Maven 3.9.16 实测 `clean verify` 全绿：core 18 项、jsonl 14 项，Checkstyle 0 违规；独立打包 JAR 仅含插件类与 SPI，未打入 API 与 `org.json`；在 D 的宿主工程跑 `app/tests/replay_e2e.py` 2 项通过（插件启用、停用后文本仍可分析）。故障注入：格式标识改 `json` 失败 3 项，去掉尾随校验失败 2 项，`plugin.jar` 指向不存在文件失败 1 项，恢复后复跑通过。审查 #8 时实测启动器在 Git Bash 下因 MSYS 路径转换报 `ClassNotFoundException`，改为 `cygpath -w` 拼 Windows 风格 classpath，并用 `.gitattributes` 固定 `*.cmd`/`*.sh` 行尾；`app/tests/replay_e2e.py` 已纳入 CI。 |
| D | 提交本地 Web 回放、发行启动器与端到端测试，覆盖文本和 JSONL 导入、错误分布、请求时间线和原文定位。[提交 0ea99cf](https://github.com/shmzl1/loginsight-replay/commit/0ea99cf)（Web 回放与启动器）、`6f9b456`（同步 `main` 并解决冲突） · [PR #8](https://github.com/shmzl1/loginsight-replay/pull/8) | 审查 [B 的 PR #6](https://github.com/shmzl1/loginsight-replay/pull/6)，核对请求去重和同时间戳排序，[审查通过](https://github.com/shmzl1/loginsight-replay/pull/6#pullrequestreview-5975655677)。 | 复用 B 的回放分析接口，用可选插件 JAR 启停 JSONL。Maven 32 项单元测试（core 18、jsonl 14）、2 项 HTTP 端到端测试通过，端到端测试已纳入 CI 的 verify 工作流。Edge 核对了文本第 5 行和 JSONL 第 2 行的完整原文。在 B 的临时副本反转同时间戳事件的行号排序，预期失败 1 项，恢复后 core 18 项测试通过。 |

A 的故障注入示例：在临时副本将 ParserRegistry 的重名判断由 > 1 改为 > 2，运行 core 测试时重名用例失败；恢复判断后复跑通过。

## 许可、限制与最终交付

采用 [MIT](LICENSE)，便于教学复用及独立编写插件，分发时保留版权与许可声明。JUnit 5（EPL-2.0）用于测试，Maven 插件（Apache-2.0）用于构建，Checkstyle（LGPL-2.1-or-later）用于检查。发行物附项目 LICENSE 和 org.json 20260814 的 Public Domain 声明。

故障回放入口采用小文件、内存分析和带 requestId 的 UTF-8 日志。看板在本地轮询 Codex 记录。两者均无需数据库、登录或云服务。发行物摘要、Tag 目标和解压验收入口见交付包的 release/RELEASE.md。

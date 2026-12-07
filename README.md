# LogInsight 应用故障回放台

开源软件生态与开发技术 · 四人课程项目。开发者遇到校园选课失败时，先从入口日志定位失败请求，再补入名额服务日志，按 requestId 回放调用经过并核对原文。[GitHub 仓库](https://github.com/shmzl1/loginsight-replay) · [系统设计](docs/DESIGN.docx)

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

## 快速开始

第 15 组 · v0.1.0。发行目录 `release/loginsight-0.1.0/` 内含应用、运行依赖、插件、启动器和样例。安装 Java 17，将 java 加入 PATH，在该目录下打开 PowerShell：

```powershell
.\app\replay.cmd
```

浏览器打开终端显示的地址（默认 http://127.0.0.1:8080），导入 samples/campus.txt。停止进程后，按下方插件命令重启并重新导入两份日志。macOS/Linux 可从同一目录运行 `sh app/replay.sh`，参数相同。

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
.\app\replay.cmd 8080 plugins/jsonl/target/loginsight-jsonl-0.1.0-SNAPSHOT.jar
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

本期采用小文件、内存分析和本地网页，范围以带 requestId 的 UTF-8 日志为限。实时采集、数据库、登录、云部署和热加载均超出范围。发行物摘要、Tag 目标和解压验收入口见交付包的 release/RELEASE.md。

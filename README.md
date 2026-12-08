# CodexTrace

CodexTrace 是一个运行在本机的 Codex 任务看板。它把多个会话放在同一页，让你查看**哪个任务还在运行、每一轮用了多少 Token、上次解决类似问题时说了什么**。找到有用的几轮后，可以复制到当前对话、下载 Markdown，或导出片段分享给同学。

## 1. 下载并启动

| 你手里有什么                                   | 从哪里开始                                                                                         |
| ---------------------------------------------- | -------------------------------------------------------------------------------------------------- |
| 课程提供的 `15组_CodexTrace.zip`             | 按下面的方式 A 启动已构建的发行物。                                                                |
| 只有本仓库，或需要体验共享会话导入、分组和删除 | 按方式 B 从当前 `main` 构建。GitHub 的 **Code → Download ZIP** 下载的是源码，也走方式 B。 |

### A. 使用课程发行包

准备 Java 17，先在 PowerShell 输入 `java -version` 确认可以运行。完整解压课程 ZIP，进入 **`15组_CodexTrace\release\CodexTrace`**，确认当前目录里能看到 `app`，再运行：

```powershell
.\app\replay.cmd
```

打开终端打印的地址，默认是 [http://127.0.0.1:8080/](http://127.0.0.1:8080/)。保持终端开着，结束时按 **Ctrl+C**。运行发行包不需要 Maven、Node 或 Python。发行包的版本和摘要见包内 `release/RELEASE.md`。

### B. 从 GitHub 源码启动

安装 **JDK 17、Maven 3.9**。在准备存放项目的位置打开 PowerShell：

```powershell
git clone https://github.com/shmzl1/loginsight-replay.git
cd loginsight-replay
mvn -B -ntp package
```

如果使用 **Code → Download ZIP**，解压后在含顶层 `pom.xml` 的目录打开 PowerShell，从 `mvn` 那一行开始。首次构建需要联网下载依赖。看到 `BUILD SUCCESS` 后，在**同一目录**选择一种启动方式：

| 用途                               | PowerShell 命令                                                           |
| ---------------------------------- | ------------------------------------------------------------------------- |
| 看本机任务、逐轮 Token 和历史对话  | `.\app\replay.cmd`                                                      |
| 同时支持导入同学分享的会话片段     | `.\app\replay.cmd 8081 plugins/jsonl/target/loginsight-jsonl-0.3.0.jar` |
| 默认端口被占用，让程序选择空闲端口 | `.\app\replay.cmd 0`                                                    |

启动后以终端打印的网址为准。macOS/Linux 可在相同目录用 `sh app/replay.sh` 代替 `.\app\replay.cmd`，其余参数相同。

## 2. 第一次使用

| 我想做什么                       | 在页面上怎么操作                                                                                                                                                  |
| -------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **看多个任务的状态**       | 打开「实时看板」，在 VS Code 的 Codex 侧栏发送一条消息。看板每 3 秒检查一次本机记录；点击左侧任务卡可查看该会话。「本轮已结束」指当前轮次结束，后续仍可继续对话。 |
| **看哪一轮用了最多 Token** | 点击任务，对比「逐轮 Token 用量」中的柱子。柱顶是该轮用量，右上方是会话累计用量。点一根柱子可查看对应轮次的提问和回复。                                           |
| **找回以前的解决办法**     | 选中当前任务，在顶部搜索框输入旧对话里出现过的词。打开其他会话中的命中轮次，按需加选相邻轮、取消无关段落，检查预览后复制到当前 Codex 对话，或下载 Markdown。      |

**没有本机记录也能试。** 打开「离线样例」，也可以在终端打印的网址后加 `/?mode=demo`。播放到结束后选 `list-lab`，两轮用量分别为 **30,043** 和 **15,239**，累计 **45,282**。这组固定数字可用于核对图表。[查看样例和来源](samples/codex/README.md)

**有记录但列表为空？** 默认读取当前用户的 `.codex/sessions`。设置了 `CODEX_HOME` 时读取其下的 `sessions`。也可用以下命令指定真实目录，`--sessions` 优先级最高：

```powershell
.\app\replay.cmd --sessions "D:\CodexData\.codex\sessions"
```

请把示例路径换成自己的会话目录。如果只显示一个任务，检查启动终端是否设置了筛选变量 `CODEXTRACE_SESSION_ID`。实时看板读取本地记录，离线样例无需登录 Codex。

## 3. 分享和导入会话片段

以下操作对应当前 `main`。共享片段功能在 `v0.3.0` 标签之后加入；需要完整体验时使用**方式 B**，并启用 JSONL 插件。

1. **发送方导出。** 在顶部搜索中打开要分享的历史轮次，勾选需要的内容，核对预览，再点「导出会话片段（JSONL）」。发送前检查其中是否含私人信息。
2. **接收方导入。** 用方式 B 的插件命令启动，打开打印的网址。点击顶部搜索框，在右侧「历史搜索」中点「导入会话片段」，选择收到的 JSONL 文件。
3. **检查结果。** 可直接使用仓库中的 [excel-id.jsonl](samples/shared/excel-id.jsonl)。成功后，左侧「已导入的会话」出现 **Excel 打开 CSV 后学号前导零丢失**，中间可切换查看 **2 轮**对话。片段未附带 Token 用量，页面显示「未提供」。
4. **清除记录。** 点击导入卡片上的「删除」并确认，即可移除本次导入。源文件和本机 Codex 会话保持不变。导入内容保存在当前服务的内存中，刷新网页仍可查看，重启服务后需要重新导入。

**如何验证插件确实生效？** 先用默认命令启动，导入同一份样例会提示「未启用 JSONL 导入插件」。再用带插件 JAR 的命令启动，选择相同文件，即可读出两轮。两次均使用同一份主程序。这里接受的是 CodexTrace 导出的共享片段，文件扩展名相同并不代表任意 JSONL 都符合导入格式。

## 4. 架构与代码入口

浏览器通过本机 HTTP 接口查询 Java 服务。后端有两种数据来源：本机 Codex 日志由 Codex 解析插件读取；外部共享文件由可选 JSONL 插件解析，再按轮次组成会话。两者最终出现在同一个看板中。

```mermaid
flowchart TB
    L["本机 Codex 会话日志"] --> R["RolloutParser · 提取消息、轮次和用量"]
    R --> B["BoardSession.apply · 更新轮次、状态和 Token"]
    F["用户选择的共享 JSONL"] --> H["ReplayServer.importSharedSession · 接收导入请求"]
    H --> J["JsonlLogParser.parse · 逐行解析共享记录"]
    J --> I["TaskBoard.importShared · 按轮次组装共享会话"]
    B --> Q["TaskBoard.query · 任务列表、轮次详情、跨会话搜索"]
    I --> Q
    Q --> W["浏览器看板 · 任务卡、逐轮图表、上下文导出"]
```

| 代码入口                                                                                                                                                                        | 职责                                                                                                                    |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------- |
| [LogParser.java](api/src/main/java/org/loginsight/api/LogParser.java) · [ParserRegistry.java](core/src/main/java/org/loginsight/core/ParserRegistry.java)                        | 插件用 `format()` 声明格式，用 `parse()` 读取一行。注册器通过 Java `ServiceLoader` 发现实现，按格式选用。         |
| [RolloutParser.java](plugins/codex/src/main/java/org/loginsight/plugin/codex/RolloutParser.java) · [BoardSession.java](app/src/main/java/org/loginsight/app/BoardSession.java)   | 从 Codex 记录提取事件，归入相应轮次。优先使用日志报告的逐轮用量；只有累计快照且有基准时才计算差值。缺失的用量保留为空。 |
| [JsonlLogParser.java](plugins/jsonl/src/main/java/org/loginsight/plugin/jsonl/JsonlLogParser.java) · [ReplayServer.java](app/src/main/java/org/loginsight/app/ReplayServer.java) | JSONL 插件独立打成 JAR。导入时宿主选择该插件，逐行解析，并为错误附上来源和行号。                                        |
| [TaskBoard.java](app/src/main/java/org/loginsight/app/TaskBoard.java) · [board.js](app/src/main/resources/web/board.js)                                                          | 后端读取新增日志、管理和查询会话；前端绘制状态及图表，组织所选上下文并导出。                                            |

服务监听 `127.0.0.1`，只读本机 Codex 会话。插件和宿主运行在同一个 JVM 中，更换插件后重启服务。看板展示已有日志中能观察到的状态和用量，不执行 Codex 任务，也不读取远端或归档会话。详细设计见 [DESIGN.docx](docs/DESIGN.docx)。

## 5. 开发、测试与贡献

1. 从方式 B 获取源码。外部贡献者可先 Fork 仓库，再克隆自己的副本；有仓库写权限的成员可直接创建功能分支。
2. 从最新 `main` 创建分支，例如 `git switch -c feat/my-parser`。在 Issue 中说明问题和预期结果，修改对应模块，并为变化的行为补测试。
3. 在仓库根目录运行下面的检查。提交后把分支推送到自己的仓库，向本项目的 `main` 开 Pull Request。PR 中写清改了什么、如何复现、运行过哪些测试，并关联 Issue。界面改动可附截图。
4. 收到 Review 后在同一分支修订，回复处理结果；由审查人复核后合并。

```powershell
mvn -B -ntp clean verify
python app/tests/replay_e2e.py
python app/tests/board_e2e.py
```

第一行执行 Maven 多模块构建、JUnit 和 Checkstyle。后两行需要 Python 3，分别验证 HTTP 回放和看板行为。浏览器测试的 Playwright 环境及完整命令见 [CI 配置](.github/workflows/verify.yml)。推送到 `main`、向 `main` 或 `feat/codex-task-board` 提 PR 会触发 CI，结果见 [Actions](https://github.com/shmzl1/loginsight-replay/actions/workflows/verify.yml)。本地 JUnit 报告在各模块的 `target/surefire-reports/`。

### 独立开发解析插件

以 C 的 [JSONL 插件](plugins/jsonl) 为例，实现公开的 `LogParser` 接口，使用唯一的格式名，再把实现类全名写进插件的 [SPI 声明文件](plugins/jsonl/src/main/resources/META-INF/services/org.loginsight.api.LogParser)。插件应依赖公开 API。错误输入通过 `ParseException` 报告；测试应覆盖合法样例、非法输入和从真实插件 JAR 加载三种情况。可参考 [JsonlLogParserTest.java](plugins/jsonl/src/test/java/org/loginsight/plugin/jsonl/JsonlLogParserTest.java)。

在仓库根目录单独构建现有 JSONL 插件：

```powershell
mvn -pl api -am install
mvn -f plugins/jsonl/pom.xml clean package
```

已构建主程序时，用方式 B 的插件命令加载新 JAR 即可，无需修改核心源码。看板的共享片段入口固定选用 `jsonl` 并校验共享格式；增加其他业务入口时，应由对应调用方按新格式名选择解析器。

## 6. 版本与兼容入口

| 版本                                                             | 内容                                                                                                                   |
| ---------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| [v0.1.0](https://github.com/shmzl1/loginsight-replay/tree/v0.1.0) | 四人协作完成基础日志解析、独立 JSONL 插件、本地故障回放与端到端验证。                                                  |
| [v0.2.0](https://github.com/shmzl1/loginsight-replay/tree/v0.2.0) | 加入 Codex 会话看板及课堂演示流程。[该版 CI 记录](https://github.com/shmzl1/loginsight-replay/actions/runs/47787270375) |
| [v0.3.0](https://github.com/shmzl1/loginsight-replay/tree/v0.3.0) | CodexTrace 看板、可移植发行目录和启动说明。                                                                            |
| 当前 main                                                        | 在标签版本上继续改进，增加共享片段导入、导入会话分组与删除。                                                           |

原有「故障回放」保留在首页右上角。导入 [campus.txt](samples/campus.txt) 后，`R-17` 有 **3 条事件、1 条 ERROR**；启用 JSONL 插件并追加 [quota.jsonl](samples/quota.jsonl) 后，变为 **5 条事件、2 条 ERROR**。点击「获取连接超时」可定位到 `quota.jsonl` 第 2 行。网页遇到坏行会放弃本次文件导入，保留此前成功导入的数据。

## 7. 团队分工与协作记录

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

## 8. 许可证与第三方材料

项目使用 [MIT 许可证](LICENSE)。分发项目代码时请保留版权与许可声明。发行物附 org.json 的 Public Domain 声明，随包字体使用 [SIL Open Font License](app/src/main/resources/META-INF/licenses/NotoSansSC-OFL.txt)。JUnit 5 用于测试，Maven 插件用于构建，Checkstyle 用于代码检查。页面布局参考 Plane 的工作项层次与 AFFiNE 的工作空间导航，界面和交互在本仓库实现。

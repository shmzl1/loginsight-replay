# CodexTrace 本地应用

CodexTrace 是一个可扩展的 Agent 日志解析平台。源码构建、测试均从**含顶层 `pom.xml` 的仓库根目录**执行。使用 `15组_CodexTrace.zip` 时，进入 `15组_CodexTrace/release/CodexTrace` 直接执行启动命令。发行物只需 Java 17 和浏览器。

## 构建、启动并进入 Codex 看板

安装 JDK 17 和 Maven 3.9，在仓库根目录用 PowerShell 构建当前源码。

```powershell
mvn -B -ntp clean verify
```

构建成功后，在同一目录启动。启动器按自身位置查找 `app/target` 下的应用 JAR 和 `app/target/lib` 中的运行依赖。默认构建已包含基础文本解析器和 Codex 原生日志解析插件。独立的 JSONL 插件在启动时按需传入。

| 启动模式 | Windows PowerShell | macOS / Linux |
| --- | --- | --- |
| 默认启动（8080） | `.\app\replay.cmd` | `sh app/replay.sh` |
| 追加 JSONL 插件（8081） | `.\app\replay.cmd 8081 ".\plugins\jsonl\target\loginsight-jsonl-0.4.1.jar"` | `sh app/replay.sh 8081 plugins/jsonl/target/loginsight-jsonl-0.4.1.jar` |

打开终端显示的回环地址。默认首页为 [http://127.0.0.1:8080/](http://127.0.0.1:8080/)。首页按 Java SPI 发现的 Agent 插件列出入口。点击 **Codex** 进入 `/board?agent=codex`，选择任务和 Token 柱即可查看该轮用量与对话；从顶部搜索框可定位同一 Agent 的历史记录，复制上下文或导出 Markdown。Codex 插件读取本机原生会话日志；没有本机记录时可点击「离线样例」。按 Ctrl+C 停止服务。

### 使用随包的 Token 排查样例

在 `release/CodexTrace` 打开 PowerShell，用以下命令同时启用共享导入和两条公开会话。指定目录会覆盖默认的 `CODEX_HOME/sessions` 或用户主目录下的 `.codex/sessions`。端口设为 `0` 时，按终端实际输出的地址访问。

```powershell
.\app\replay.cmd 8081 .\plugins\jsonl\target\loginsight-jsonl-0.4.1.jar --sessions .\samples\token-demo
```

进入 **Codex → 实时看板**，选 `release-notes`，搜索“可信的上一轮累计值”。点「只修当前会话的 Token 显示」第 1 轮并加选第 2 轮，核对预览后复制或导出。默认「离线样例」只读 `samples/codex/` 顶层的三项任务。源码环境的样例准备命令见[根目录说明](../README.md#场景一-找回-token-显示异常的排查过程)。

### 从看板导入队友的会话

1. 用表格中“追加 JSONL 插件”的命令启动，进入 [8081 首页](http://127.0.0.1:8081/)，点击 **Codex**。
2. 点击顶部搜索框 →「导入会话片段」，选择仓库中的 [samples/shared/excel-id.jsonl](../samples/shared/excel-id.jsonl)。JSON 日志解析插件逐行校验五个约定字段并返回统一记录；当前看板再按共享格式恢复标题、角色与轮次。
3. 左侧「已导入的会话」会选中「Excel 打开 CSV 后学号前导零丢失」。在「轮次对话」中切换第 1 轮和第 2 轮，可以先看到关于 `00123` 变成 `123` 的提问，再看到如何保留前导零。刷新页面仍可查看。
4. 先切换到另一条会话，再搜索“学号前导零”。点击第 2 轮，加选上一轮，可复制两轮问答。只有导入记录时，也可切到「离线样例」后搜索。回到实时列表，点「删除」并确认即可移除内存中的片段。重启后需重新导入。

### 同时加载多个插件

启动器的第一个位置参数是端口，后续每个位置参数都是一个 JAR 路径。按[第三方 Agent 接入示例](../README.md#接入其他-agent以-codex-插件为例)从公开 API 编译 Fixture Agent，生成插件和示例日志后，在已构建的仓库根目录同时加载两份插件。

```powershell
.\app\replay.cmd 8083 .\target\fixture-agent\fixture-agent.jar .\plugins\jsonl\target\loginsight-jsonl-0.4.1.jar --sessions .\target\fixture-agent\traces
```

打开终端打印的首页，点击 Fixture Agent，查看 fixture 项目的「Fixture request」。JSONL 插件为看板提供共享导入能力。省略某个外部 JAR 并重启，即可停用该插件。

## 应用故障回放

点击首页的「故障回放」进入 `/replay`。应用只监听回环地址，导入记录保存在进程内存中，重启后请重新导入。单次导入请求经 JSON 编码后上限为 8 MiB。遇到坏行时，页面显示文件名和物理行号，放弃本次文件的全部记录并保留之前成功导入的数据。

1. 导入 `samples/campus.txt`，点击 08:00 UTC 的错误柱，再选 `R-17`。时间线有 3 项，点击最后一项可核对 `campus.txt` 第 5 行。
2. 启用插件并重启，依次导入 `samples/campus.txt` 和 `samples/quota.jsonl`。同一时段有 2 条 ERROR，`R-17` 时间线有 5 项。点击“获取连接超时”，核对 `quota.jsonl` 第 2 行完整原文。
3. 用省略插件参数的命令重启。导入 JSONL 应显示缺少解析器，导入基础文本仍可正常回放。

构建后，在仓库根目录运行以下命令。

```powershell
python app/tests/replay_e2e.py
python app/tests/board_e2e.py
```

这两个脚本使用打包后的 Java 入口。前者核对错误统计、顺序、原文、插件启停和坏行处理，后者核对用量、检索、共享片段、第三方 Agent 发现和会话隔离。CI 在 Maven 验证之后依次运行这两个脚本。[CI 工作流](../.github/workflows/verify.yml)

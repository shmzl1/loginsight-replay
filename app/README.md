# CodexTrace 本地应用

CodexTrace 是一个可扩展的 Agent 日志解析平台。以下命令都从**含顶层 `pom.xml` 的仓库根目录**执行。

## 构建、启动并进入 Codex 看板

安装 JDK 17 和 Maven 3.9，在 PowerShell 中构建当前源码：

```powershell
mvn -B -ntp clean verify
```

构建成功后，在同一目录启动。启动器按自身位置查找 `app/target` 下的应用 JAR 和 `app/target/lib` 中的运行依赖。默认构建已包含 Codex 日志解析插件。

| 启动模式 | Windows PowerShell | macOS / Linux |
| --- | --- | --- |
| 默认启动（8080） | `.\app\replay.cmd` | `sh app/replay.sh` |
| 追加 JSONL 插件（8081） | `.\app\replay.cmd 8081 ".\plugins\jsonl\target\loginsight-jsonl-0.3.0.jar"` | `sh app/replay.sh 8081 plugins/jsonl/target/loginsight-jsonl-0.3.0.jar` |

打开终端显示的回环地址。默认首页为 [http://127.0.0.1:8080/](http://127.0.0.1:8080/)。首页按 Java SPI 发现的 Agent 插件列出入口。点击 **Codex** 进入 `/board?agent=codex`，选择任务和 Token 柱即可查看该轮用量与对话；从顶部搜索框可定位同一 Agent 的历史记录，复制上下文或导出 Markdown。Codex 插件读取本机原生会话日志；没有本机记录时可点击「离线样例」。按 Ctrl+C 停止服务。

### 从看板导入队友的会话

1. 用表格中“追加 JSONL 插件”的命令启动，进入 [8081 首页](http://127.0.0.1:8081/)，点击 **Codex**。
2. 点击顶部搜索框 →「导入会话片段」，选择仓库中的 [samples/shared/excel-id.jsonl](../samples/shared/excel-id.jsonl)。JSON 日志解析插件逐行校验五个约定字段并返回统一记录；当前看板再按共享格式恢复标题、角色与轮次。
3. 左侧「已导入的会话」会选中「Excel 打开 CSV 后学号前导零丢失」。在「轮次对话」中切换第 1 轮和第 2 轮，可以先看到关于 `00123` 变成 `123` 的提问，再看到如何保留前导零。刷新页面仍可查看；重启服务后需重新导入。

### 同时加载多个插件

启动器的第一个位置参数是端口，后续每个位置参数都是一个插件 JAR 路径。更换插件后须重启。已有其他 Agent 插件时，从仓库根目录按下例启动，将 `my-agent.jar` 替换为实际产物路径：

```powershell
.\app\replay.cmd 8081 ".\plugins\my-agent.jar" ".\plugins\jsonl\target\loginsight-jsonl-0.3.0.jar"
```

打开终端打印的首页，点击新 Agent 的显示名即可进入其独立看板。普通 JSONL 插件继续为导入操作提供解析能力。省略某个外部 JAR 并重启，即可停用该插件。

## 兼容入口 · 应用故障回放

点击首页的「故障回放」进入 `/replay`。应用只监听回环地址，导入记录保存在进程内存中，重启后请重新导入。单次导入请求经 JSON 编码后上限为 8 MiB。遇到坏行时，页面显示文件名和物理行号，放弃本次文件的全部记录并保留之前成功导入的数据。

1. 导入 `samples/campus.txt`，点击 08:00 UTC 的错误柱，再选 `R-17`。时间线有 3 项，点击最后一项可核对 `campus.txt` 第 5 行。
2. 启用插件并重启，依次导入 `samples/campus.txt` 和 `samples/quota.jsonl`。同一时段有 2 条 ERROR，`R-17` 时间线有 5 项。点击“获取连接超时”，核对 `quota.jsonl` 第 2 行完整原文。
3. 用省略插件参数的命令重启。导入 JSONL 应显示缺少解析器，导入基础文本仍可正常回放。

构建后，在仓库根目录运行以下命令：

```powershell
python app/tests/replay_e2e.py
```

该脚本从打包后的 Java 入口启动独立进程，通过 HTTP 检查错误统计、失败请求、事件顺序、来源原文、插件启停和坏行提示。CI 在 Maven 验证之后也运行同一个脚本。[CI 工作流](../.github/workflows/verify.yml)

# 第 15 组课堂专用记录

这些 JSONL 来自 Windows 上的两个独立 Codex CLI 0.174.0-alpha.17 会话。两次任务都使用同一个公开任务列表页面。A、B 是这里的会话别名。

| 样例 | 可核对的输入和结果 | 每轮 Token | 会话累计 Token |
| --- | --- | --- | ---: |
| [会话 A](rollout-A.jsonl) | 第 1 轮「给任务列表加状态筛选按钮」，第 2 轮「每个按钮显示任务数量，切换时保持原顺序」。 | 64,464、69,716 | 134,180 |
| [会话 B](rollout-B.jsonl) | 在同一页面增加名称搜索，搜索框占位文字为「按任务名称搜索」。 | 63,800 | 63,800 |

用量取自 `turn_token_usage` 和 `thread_token_usage` 的累计快照。公开样例仅保留课堂问答、通过白名单的公开页面读取及输出、时间、轮次边界和真实用量。来源 ID、轮次 ID、项目名及路径已处理。筛选逻辑见 [project_sessions.py](../project_sessions.py)。

## 使用这两条记录

在已构建的仓库根目录打开 PowerShell，运行 `.\app\replay.cmd 8080 --sessions .\classroom\samples`。若已解压课程交付包，也可从 `release\CodexTrace` 运行 `.\app\replay.cmd 8080 --sessions ..\..\project\classroom\samples`。

从首页进入 **Codex → 实时看板**，这里读取的是指定目录中的固定样例。先选择会话 B「给同一个任务列表页面增加名称搜索」，再搜 **筛选按钮**。点会话 A 第 1 轮，加选第 2 轮，核对预览并复制或下载 Markdown。

## Windows 可选课堂工具

在源码根目录或交付包的 `project` 目录运行 `.\classroom\start.cmd --offline`。此工具另需带 Tk 的 Python 3 和 Microsoft Edge，优先使用项目构建结果，也可使用并列的 `release\CodexTrace`。它将这两条记录作为「本地回放」输入。可在顶部切换「基础文本」「JSONL 扩展」「四人分工」和「任务书对照」，结束时运行 `.\classroom\stop.cmd`。

常规发行物只需 Java 17 和浏览器。默认「离线样例」包含三个项目。Token 历史排查和 Excel 分享片段的操作见[仓库 README](../../README.md) 与[课堂操作单](../guide.html)。

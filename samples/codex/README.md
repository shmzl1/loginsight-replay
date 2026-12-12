# 离线回放样例

从首页进入 **Codex → 离线样例**，选择播放、暂停或重新开始。该模式只读取本目录顶层的三个 JSONL 文件。选中 `release-notes` 后搜索“筛选”，可定位 `list-lab` 的两轮对话。

2026-12-07 使用 Windows 上的 Codex CLI 0.174.0-alpha.17，在三个专用临时工程中实际运行只读任务。工程只含为本次演示编写的文本数据。list-lab 与 release-notes 各通过一次 `codex exec resume` 延续同一会话。回放文件采用原 rollout 的 JSONL 事件结构。

| 工程 | 公开任务 | 各轮最终 total_tokens | 会话最终 total_tokens |
| --- | --- | --- | ---: |
| list-lab | 从工单中筛选待办，随后补充空结果验收用例 | 30,043、15,239 | 45,282 |
| atlas-ui | 核对色板的顺序和三组色值 | 30,111 | 30,111 |
| release-notes | 汇总发布清单，随后复查键盘焦点 | 30,072、30,455 | 60,527 |

用户原话、助手正文、命令参数、命令输出、实际事件时间和用量计数取自同一次运行。公开投影仅保留会话元数据、轮次边界、可见消息、命令结果及 Token 快照；去除环境上下文、账户信息、代理设置、系统指令和工具调度封装。路径缩为专用演示工程名与命令程序名，内部标识替换为在各文件内一致的公开标识。

`token_usage_record.usage` 是一次响应的用量，`turn_token_usage` 是该轮截至此时的累计值，`thread_token_usage` 是会话累计值。稍后的 `event_msg.token_count` 也可能携带同一累计值。表中取最终快照，缓存输入已包含在输入计数中。最后的 `task_complete` 标记本轮结束。样例中没有请求审批的事件。

## Token 排查课堂演示

[token-history/rollout-token-history-demo.jsonl](token-history/rollout-token-history-demo.jsonl) 是脱敏的两轮历史排查节选，分别记录怎样定位和实际结果。它在子目录中，通过实时看板的 `--sessions` 选项读取。发行物在 `samples/token-demo/` 中预置了此文件和改用 `rollout-` 文件名前缀的 `release-notes` 副本。

在发行物的 `release/CodexTrace` 目录运行以下命令。源码用户按[根目录说明](../../README.md#场景一-找回-token-显示异常的排查过程)准备相同的两条记录。

```powershell
.\app\replay.cmd 8082 --sessions .\samples\token-demo
```

1. 在 8082 首页点击 Codex，保留「实时看板」，选中 `release-notes` 下的「整理发布验收清单」。此实例只显示指定目录里的固定记录。
2. 搜索 **可信的上一轮累计值**，点「只修当前会话的 Token 显示」第 1 轮。加选第 2 轮，核对预览中的原始用量记录、接口和柱顶读数。
3. 复制到当前对话或导出 Markdown。第 2 轮正文保留了当时核实的 1,299,453 Token。这份节选未保留用量事件，柱图显示「无记录」。

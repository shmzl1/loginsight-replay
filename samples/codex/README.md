# 离线回放样例

2026-12-07 使用 Windows 上的 Codex CLI 0.174.0-alpha.17，在三个专用临时工程中实际运行只读任务。工程只含为本次演示编写的文本数据。list-lab 与 release-notes 各通过一次 `codex exec resume` 延续同一会话。回放文件采用原 rollout 的 JSONL 事件结构。

| 工程 | 公开任务 | 各轮最终 total_tokens | 会话最终 total_tokens |
| --- | --- | --- | ---: |
| list-lab | 从工单中筛选待办，随后补充空结果验收用例 | 30,043、15,239 | 45,282 |
| atlas-ui | 核对色板的顺序和三组色值 | 30,111 | 30,111 |
| release-notes | 汇总发布清单，随后复查键盘焦点 | 30,072、30,455 | 60,527 |

用户原话、助手正文、命令参数、命令输出、实际事件时间和用量计数取自同一次运行。公开投影仅保留会话元数据、轮次边界、可见消息、命令结果及 Token 快照；去除环境上下文、账户信息、代理设置、系统指令和工具调度封装。路径缩为专用演示工程名与命令程序名，内部标识替换为在各文件内一致的公开标识。

`token_usage_record.usage` 是一次响应的用量，`turn_token_usage` 是该轮截至此时的累计值，`thread_token_usage` 是会话累计值。稍后的 `event_msg.token_count` 也可能携带同一累计值。表中取最终快照，缓存输入已包含在输入计数中。最后的 `task_complete` 标记本轮结束。样例中没有请求审批的事件。

课堂演示可先看 release-notes，再在旁边查「筛选」。list-lab 第一轮运行的命令输出恰有两行：`OPEN   Filter toolbar` 与 `OPEN   Keyboard focus`；第二轮有空态验收说明。将两轮一起选入预览即可核对来源与上下文。

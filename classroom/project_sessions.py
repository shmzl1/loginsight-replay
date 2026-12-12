"""Project only the two explicitly bound classroom Codex rollouts into the local board."""
import argparse
import json
import ntpath
import os
import re
import time
from pathlib import Path


PROJECT = "课堂任务列表"
UUID = re.compile(r"\b[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}\b", re.I)
ABSOLUTE = re.compile(r"""(?ix)(?:file:/+|(?:/?[a-z]:[\\/])|\\\\[^\s"'<>]+[\\/]|/(?:users|home|mnt|private|tmp)/)[^\s"'<>）)\]]*""")
SECRET = re.compile(r"(?i)(?:sk-[\w-]{15,}|(?:gh[pousr]_|github_pat_)[\w-]{12,}|-----BEGIN .*PRIVATE KEY-----|bearer\s+\S+|[\w.+-]+@[\w.-]+\.[a-z]{2,})")
VISIBLE = {"UserMessage", "AgentMessage"}
PAGE_PATH = r"""(?:(?:-LiteralPath|-Path)[ \t]+)?(?:index\.html|'index\.html'|"index\.html")"""
SEARCH_TEXT = r"""(?:[\w.][\w.-]*|'[\w .-]+'|"[\w .-]+")"""
PAGE_READ = re.compile(
    rf"Get-Content[ \t]+(?:(?:-Raw|-Encoding[ \t]+UTF8)[ \t]+)*{PAGE_PATH}"
    rf"|Select-String[ \t]+(?:{PAGE_PATH}[ \t]+-Pattern[ \t]+{SEARCH_TEXT}"
    rf"|(?:-Pattern[ \t]+)?{SEARCH_TEXT}[ \t]+{PAGE_PATH})",
    re.I,
)


def clean_text(value, cwd):
    """Remove host details while retaining the original classroom instructions and response."""
    text = str(value)
    for base, label in [(cwd, "课堂工程"), (str(Path.home()), "本机目录")]:
        if not base:
            continue
        for variant in sorted({base, base.replace("\\", "/"), base.replace("\\", "\\\\")}, key=len, reverse=True):
            text = re.sub(re.escape(variant), lambda _: label, text, flags=re.I)
    text = ABSOLUTE.sub("[本机路径]", text)
    text = UUID.sub("[记录标识]", text)
    text = SECRET.sub("[隐去]", text)
    if os.environ.get("USERNAME"):
        text = re.sub(r"(?i)\b" + re.escape(os.environ["USERNAME"]) + r"\b", "本机用户", text)
    return text


def safe_command(item, cwd):
    # Limit class-visible commands to reads of the public page. Never expose directory listings,
    # environment dumps, shell arguments carrying machine paths, or arbitrary tool output.
    cmd = item.get("command", [])
    if not isinstance(cmd, list) or not cmd or not all(isinstance(arg, str) for arg in cmd):
        return None
    if len(cmd) > 1:
        shell = ntpath.basename(cmd[0]).casefold()
        if shell not in {"powershell", "powershell.exe", "pwsh", "pwsh.exe"}:
            return None
        if len(cmd) < 3 or cmd[-2].casefold() not in {"-command", "-c"}:
            return None
        if any(arg.casefold() not in {"-nologo", "-noprofile", "-noninteractive"} for arg in cmd[1:-2]):
            return None
    body = cmd[-1].strip()
    if not PAGE_READ.fullmatch(body) or SECRET.search(body):
        return None
    raw_output = item.get("aggregated_output", "")
    if not isinstance(raw_output, str):
        return None
    output = clean_text(raw_output, cwd)
    return {"type": "CommandExecution", "command": [body], "aggregated_output": output}


def load_source(binding, alias):
    src = Path(binding["raw"])
    with src.open("rb") as stream:
        lines = stream.readlines()
    if lines and not lines[-1].endswith(b"\n"):
        lines.pop()  # Codex can be midway through writing its final record.
    turns = {}
    verified = False
    for line in lines:
        row = json.loads(line)
        if not isinstance(row, dict):
            raise ValueError("课堂日志行必须是 JSON 对象")
        kind, payload = row.get("type"), row.get("payload", {})
        timestamp = row.get("timestamp")
        if not isinstance(timestamp, str):
            continue
        if kind == "session_meta":
            if (not isinstance(payload, dict) or payload.get("id") != binding["id"]
                    or not isinstance(payload.get("cwd"), str)
                    or os.path.normcase(os.path.normpath(payload["cwd"])) != os.path.normcase(os.path.normpath(binding["cwd"]))):
                raise ValueError("rollout 与课堂会话绑定不匹配")
            verified = True
            projected = {"id": alias, "cwd": PROJECT, "cli_version": payload.get("cli_version", "")}
        elif not verified:
            raise ValueError("缺少课堂会话来源标识")
        elif kind in ("turn_context", "event_msg", "token_usage_record"):
            if not isinstance(payload, dict):
                continue
            real_turn = payload.get("turn_id")
            if not isinstance(real_turn, str) or not real_turn:
                continue
            turn = turns.setdefault(real_turn, f"{alias}-turn-{len(turns)+1}")
            if kind == "turn_context":
                projected = {"turn_id": turn, "cwd": PROJECT}
            elif kind == "token_usage_record":
                projected = {"turn_id": turn}
                for key in ("turn_token_usage", "thread_token_usage"):
                    usage = payload.get(key)
                    if not isinstance(usage, dict):
                        continue
                    n = usage.get("total_tokens")
                    if isinstance(n, int) and not isinstance(n, bool) and n >= 0:
                        projected[key] = {"total_tokens": n}
                if len(projected) == 1:
                    continue
            elif payload.get("type") in ("task_started", "task_complete", "turn_aborted"):
                projected = {"turn_id": turn, "type": payload["type"]}
            elif payload.get("type") == "item_completed":
                item = payload.get("item", {})
                if not isinstance(item, dict) or not isinstance(item.get("type"), str):
                    continue
                if item.get("type") in VISIBLE:
                    content = item.get("content")
                    if not isinstance(content, list):
                        continue
                    parts = [{"type": x["type"], "text": clean_text(x["text"], binding["cwd"])}
                             for x in content if isinstance(x, dict) and str(x.get("type")).lower() == "text"
                             and isinstance(x.get("text"), str)]
                    if not parts:
                        continue
                    new_item = {"type": item["type"], "content": parts}
                else:
                    new_item = safe_command(item, binding["cwd"]) if item.get("type") == "CommandExecution" else None
                    if new_item is None:
                        continue
                projected = {"turn_id": turn, "type": "item_completed", "item": new_item}
            else:
                continue
        else:
            continue
        yield {"timestamp": timestamp, "type": kind, "payload": projected}


def synchronize(bindings, out, rehearsal, signatures):
    for key, selected in [("A", "A"), ("B", "rehearsalB" if rehearsal else "B")]:
        bound = bindings[selected]
        path = Path(bound["raw"])
        stat = path.stat()
        signature = (str(path), stat.st_size, stat.st_mtime_ns)
        target = out / f"rollout-{key}.jsonl"
        if signatures.get(key) == signature and target.exists():
            continue
        content = "".join(json.dumps(row, ensure_ascii=False, separators=(",", ":")) + "\n"
                          for row in load_source(bound, "class-" + key.lower())).encode()
        if not target.exists() or target.read_bytes() != content:
            temporary = target.with_suffix(f".{os.getpid()}.tmp")
            temporary.write_bytes(content)
            os.replace(temporary, target)
        signatures[key] = signature


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--binding", type=Path, required=True)
    ap.add_argument("--out", type=Path, required=True)
    ap.add_argument("--watch", action="store_true")
    ap.add_argument("--rehearsal", action="store_true")
    args = ap.parse_args()
    bindings = json.loads(args.binding.read_text(encoding="utf-8-sig"))
    args.out.mkdir(parents=True, exist_ok=True)
    signatures = {}
    while True:
        try:
            synchronize(bindings, args.out, args.rehearsal, signatures)
        except (OSError, ValueError):
            if not args.watch:
                raise
            # Atomic replacement can briefly conflict with a reader on Windows.
        if not args.watch:
            return
        time.sleep(.8)


if __name__ == "__main__":
    main()

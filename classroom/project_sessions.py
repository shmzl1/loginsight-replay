"""Project only the two explicitly bound classroom Codex rollouts into the local board."""
import argparse
import json
import os
import re
import time
from pathlib import Path


PROJECT = "课堂任务列表"
UUID = re.compile(r"\b[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}\b", re.I)
ABSOLUTE = re.compile(r"""(?ix)(?:file:/+|(?:/?[a-z]:[\\/])|\\\\[^\s"'<>]+[\\/]|/(?:users|home|mnt|private|tmp)/)[^\s"'<>）)\]]*""")
SECRET = re.compile(r"(?i)(?:sk-[\w-]{15,}|gh[pousr]_[\w-]{12,}|-----BEGIN .*PRIVATE KEY-----|bearer\s+\S+|[\w.+-]+@[\w.-]+\.[a-z]{2,})")
VISIBLE = {"UserMessage", "AgentMessage"}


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
    if not isinstance(cmd, list) or not cmd:
        return None
    body = str(cmd[-1]).strip()
    if not re.fullmatch(r"(?is)(?:get-content|select-string)\s+[\w\s.\-'\u4e00-\u9fff]+", body):
        return None
    if "index.html" not in body.lower() or SECRET.search(body):
        return None
    output = clean_text(item.get("aggregated_output", ""), cwd)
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
        kind, payload = row.get("type"), row.get("payload", {})
        timestamp = row.get("timestamp")
        if not isinstance(timestamp, str):
            continue
        if kind == "session_meta":
            if payload.get("id") != binding["id"] or os.path.normcase(os.path.normpath(payload.get("cwd", ""))) != os.path.normcase(os.path.normpath(binding["cwd"])):
                raise ValueError("rollout 与课堂会话绑定不匹配")
            verified = True
            projected = {"id": alias, "cwd": PROJECT, "cli_version": payload.get("cli_version", "")}
        elif not verified:
            raise ValueError("缺少课堂会话来源标识")
        elif kind in ("turn_context", "event_msg", "token_usage_record"):
            real_turn = payload.get("turn_id")
            turn = turns.setdefault(real_turn, f"{alias}-turn-{len(turns)+1}") if real_turn else None
            if kind == "turn_context" and turn:
                projected = {"turn_id": turn, "cwd": PROJECT}
            elif kind == "token_usage_record" and turn:
                projected = {"turn_id": turn}
                for key in ("turn_token_usage", "thread_token_usage"):
                    n = (payload.get(key) or {}).get("total_tokens")
                    if isinstance(n, int) and not isinstance(n, bool) and n >= 0:
                        projected[key] = {"total_tokens": n}
                if len(projected) == 1:
                    continue
            elif kind == "event_msg" and turn and payload.get("type") in ("task_started", "task_complete", "turn_aborted"):
                projected = {"turn_id": turn, "type": payload["type"]}
            elif kind == "event_msg" and payload.get("type") == "item_completed" and turn:
                item = payload.get("item", {})
                if item.get("type") in VISIBLE:
                    parts = [{"type": x["type"], "text": clean_text(x["text"], binding["cwd"])}
                             for x in item.get("content", []) if x.get("type", "").lower() == "text" and isinstance(x.get("text"), str)]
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

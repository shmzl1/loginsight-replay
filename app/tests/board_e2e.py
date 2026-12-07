"""Verify the board projection and file tailing using only the publishable rollout fixture."""
import json
import os
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch
from replay_e2e import ROOT, server, query


class BoardTests(unittest.TestCase):
    def test_replay_snapshots_search_and_reset(self):
        with server() as address:
            def board(action="list", **args):
                status, data = query(address, "board", mode="demo", action=action, **args)
                self.assertEqual(status, 200)
                return data

            initial = board()
            self.assertEqual(len(initial["sessions"]), 3)
            current = initial["sessions"][0]
            self.assertEqual(current["project"], "release-notes")
            self.assertEqual(current["state"], "进行中")
            end = board(step=initial["length"])
            by_project = {s["project"]: s for s in end["sessions"]}
            self.assertEqual(by_project["release-notes"]["tokens"], 60527)
            self.assertEqual(by_project["release-notes"]["state"], "本轮已结束")
            sid = by_project["list-lab"]["id"]
            turns = board("detail", session=sid, step=end["step"])["turns"]
            self.assertEqual([t["tokens"] for t in turns], [30043, 15239])
            hits = board("search", session=current["id"], q="筛选")["hits"]
            self.assertEqual({(h["session"], h["turn"]) for h in hits}, {(sid, t["id"]) for t in turns})
            self.assertEqual(len(hits), 2)
            for keyword in ("tickets.txt", "OPEN   Filter toolbar"):
                hits = board("search", session=current["id"], q=keyword)["hits"]
                self.assertTrue(any(h["turn"] == turns[0]["id"] for h in hits))
            self.assertEqual(initial, board())

    def test_live_session_filter_matches_filename_and_metadata(self):
        sample = (ROOT / "samples/codex/atlas-ui.jsonl").read_text(encoding="utf-8")
        sid = json.loads(sample.splitlines()[0])["payload"]["id"]
        with tempfile.TemporaryDirectory() as tmp:
            directory = Path(tmp, "sessions")
            directory.mkdir()
            allowed = directory / f"rollout-acceptance-{sid}.jsonl"
            allowed.write_text(sample, encoding="utf-8")
            (directory / "rollout-other.jsonl").write_text(sample.replace(sid, "another-session"), encoding="utf-8")
            with patch.dict(os.environ, {"CODEX_HOME": tmp, "CODEXTRACE_SESSION_ID": sid}), server() as address:
                status, data = query(address, "board", mode="live")
                self.assertEqual(status, 200)
                self.assertEqual([s["id"] for s in data["sessions"]], [sid])
                allowed.unlink()
                query(address, "board", mode="live")
                allowed.write_text(sample.replace(sid, "wrong-session-id"), encoding="utf-8")
                self.assertEqual(query(address, "board", mode="live")[1]["sessions"], [])

    def test_live_refresh_partial_write_duplicate_usage_and_state(self):
        records = [json.loads(line) for line in (ROOT / "samples/codex/atlas-ui.jsonl").read_text(
            encoding="utf-8").splitlines()]
        usage = next(r for r in records if r["type"] == "token_usage_record")
        end = next(r for r in records if r["payload"].get("type") == "task_complete")
        with tempfile.TemporaryDirectory() as temp:
            d = Path(temp, "sessions")
            d.mkdir()
            f = d / "rollout-test.jsonl"

            def append(row):
                with f.open("a", encoding="utf-8") as out:
                    out.write(json.dumps(row) + "\n")

            append(records[0])
            append(next(r for r in records if r["payload"].get("type") == "task_started"))
            with patch.dict(os.environ, {"CODEX_HOME": temp}), server() as address:
                def task():
                    status, data = query(address, "board", mode="live")
                    self.assertEqual(status, 200)
                    return data["sessions"][0]

                self.assertIsNone(task()["tokens"])
                self.assertEqual(task()["state"], "进行中")
                append(usage)
                append(usage)
                self.assertEqual(task()["tokens"], usage["payload"]["thread_token_usage"]["total_tokens"])
                append({"timestamp": end["timestamp"], "type": "response_item", "payload": {
                    "type": "function_call", "name": "request_user_input", "call_id": "q1",
                    "arguments": "{}"}})
                self.assertEqual(task()["state"], "待处理")
                with f.open("ab") as out:
                    data = json.dumps(end).encode()
                    out.write(data[:20])
                self.assertEqual(task()["state"], "待处理")
                with f.open("ab") as out:
                    out.write(data[20:] + b"\n")
                self.assertEqual(task()["state"], "本轮已结束")
                duplicate = d / "rollout-reimport.jsonl"
                duplicate.write_bytes(f.read_bytes())
                status, again = query(address, "board", mode="live")
                self.assertEqual(status, 200)
                self.assertEqual(len(again["sessions"]), 1)
                self.assertEqual(again["sessions"][0]["tokens"], usage["payload"]["thread_token_usage"]["total_tokens"])


if __name__ == "__main__":
    unittest.main()

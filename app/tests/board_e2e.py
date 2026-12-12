"""Verify board behavior against public fixtures and isolated temporary rollouts."""
import json
import os
from pathlib import Path
import subprocess
import tempfile
import unittest
from unittest.mock import patch
from urllib.request import urlopen
from zipfile import ZipFile
from replay_e2e import PLUGIN, ROOT, server, query


CODEX = ROOT / "samples/codex"
SHARED = ROOT / "samples/shared/excel-id.jsonl"


class BoardTests(unittest.TestCase):
    def test_replacement_resets_session_and_rechecks_background_source(self):
        with tempfile.TemporaryDirectory() as temp:
            sessions = Path(temp, "sessions")
            sessions.mkdir()
            path = sessions / "rollout-same.jsonl"

            def replace(sid, text, **metadata):
                rows = [("session_meta", {"id": sid, **metadata}),
                        ("event_msg", {"type": "user_message", "turn_id": "t", "message": text})]
                incoming = path.with_suffix(".tmp")
                incoming.write_bytes(b"".join(
                    json.dumps({"timestamp": "2026-01-01T00:00:00Z", "type": kind, "payload": payload}).encode()
                    + b"\n" for kind, payload in rows))
                os.replace(incoming, path)

            with patch.dict(os.environ, {"CODEX_HOME": temp, "CODEXTRACE_SESSION_ID": ""}), server() as address:
                replace("old", "old question")
                self.assertEqual(query(address, "board")[1]["sessions"][0]["id"], "old")
                replace("new", "a longer replacement question")
                sessions_now = query(address, "board")[1]["sessions"]
                self.assertEqual([(s["id"], s["title"]) for s in sessions_now],
                                 [("new", "a longer replacement question")])
                self.assertEqual(query(address, "board", action="search", q="old question")[1]["found"], 0)
                replace("background", "background question", thread_source="guardian_review")
                self.assertEqual(query(address, "board")[1]["sessions"], [])
                self.assertEqual(query(address, "board", action="search", q="question")[1]["found"], 0)
                replace("resumed", "a visible replacement question " * 8)
                self.assertEqual(query(address, "board")[1]["sessions"][0]["id"], "resumed")

    def test_same_second_order_in_list_and_search(self):
        with tempfile.TemporaryDirectory() as temp:
            sessions = Path(temp, "sessions")
            sessions.mkdir()
            for sid, suffix in (("first", "Z"), ("second", ".100Z")):
                stamp = "2026-01-01T00:00:00" + suffix
                rows = [{"type": "session_meta", "payload": {"id": sid}},
                        {"type": "event_msg", "payload": {"type": "user_message", "turn_id": "t",
                                                          "message": "same keyword"}}]
                (sessions / f"rollout-{sid}.jsonl").write_text(
                    "".join(json.dumps({"timestamp": stamp, **row}) + "\n" for row in rows), encoding="utf-8")
            with patch.dict(os.environ, {"CODEX_HOME": temp, "CODEXTRACE_SESSION_ID": ""}), server() as address:
                entries = query(address, "board")[1]["sessions"]
                hits = query(address, "board", action="search", q="keyword")[1]["hits"]
                self.assertEqual([s["id"] for s in entries], ["second", "first"])
                self.assertEqual([h["session"] for h in hits], ["second", "first"])

    def test_agent_provider_is_discovered_and_owns_its_input(self):
        with tempfile.TemporaryDirectory() as temp:
            root = Path(temp)
            source = ROOT / "app/tests/fixtures/FixtureAgent.java"
            api_jar = ROOT / "api/target/loginsight-api-0.4.1.jar"
            subprocess.run(["javac", "--release", "17", "-cp", str(api_jar), "-d", temp, str(source)],
                           check=True)
            plugin = root / "fixture-agent.jar"
            with ZipFile(plugin, "w") as archive:
                archive.write(root / "fixture/FixtureAgent.class", "fixture/FixtureAgent.class")
                archive.writestr("META-INF/services/org.loginsight.api.LogParser", "fixture.FixtureAgent\n")

            sessions = root / "sessions"
            sessions.mkdir()
            sample = (ROOT / "samples/codex/atlas-ui.jsonl").read_text(encoding="utf-8")
            session_id = json.loads(sample.splitlines()[0])["payload"]["id"]
            (sessions / "rollout-test.jsonl").write_text(sample, encoding="utf-8")
            fixture = root / "fixture-traces"
            fixture.mkdir()
            trace = ('session\t' + json.dumps({"id": session_id, "cwd": "fixture"})
                     + '\nuser\tbroken\nuser\t{"text":"Fixture request"}\n')
            (fixture / "outside-rollout.trace").write_text(trace, encoding="utf-8")
            (fixture / "ignore.txt").write_text('user\t{"text":"Unrelated"}\n', encoding="utf-8")

            env = {"CODEX_HOME": temp, "CODEXTRACE_SESSION_ID": "", "FIXTURE_AGENT_SESSIONS": str(fixture)}
            with patch.dict(os.environ, env), server(plugin, PLUGIN) as address:
                with urlopen(address + "/api/agents", timeout=5) as response:
                    agents = json.load(response)["agents"]
                self.assertEqual({a["id"]: a["name"] for a in agents},
                                 {"codex": "Codex", "fixture-agent": "Fixture Agent"})
                for agent, project in [("codex", "atlas-ui"), ("fixture-agent", "fixture")]:
                    status, result = query(address, "board", agent=agent, mode="live")
                    self.assertEqual(status, 200)
                    self.assertEqual(result["invalid"], 1 if agent == "fixture-agent" else 0)
                    self.assertEqual([(s["id"], s["project"]) for s in result["sessions"]],
                                     [(session_id, project)])
                status, result = query(address, "board", agent="fixture-agent", action="turn",
                                       session=session_id, turn="turn-1")
                self.assertEqual(status, 200)
                self.assertEqual(result["turn"]["parts"][0]["text"], "Fixture request")
                self.assertEqual(query(address, "board", agent="fixture-agent")[1]["invalid"], 1)
                self.assertEqual(query(address, "board", agent="codex", action="search",
                                       q="Fixture request")[1]["found"], 0)
                self.assertEqual(query(address, "board", agent="jsonl")[0], 400)
                status, fragment = query(address, "shared-session", agent="fixture-agent",
                                         file=SHARED.name, content=SHARED.read_text(encoding="utf-8"))
                self.assertEqual(status, 200)
                hits = query(address, "board", agent="fixture-agent", action="search", q="学号前导零")[1]["hits"]
                self.assertEqual([(h["session"], h["ordinal"]) for h in hits], [(fragment["id"], 2)])
                self.assertEqual(query(address, "board", agent="codex", action="search",
                                       q="学号前导零")[1]["found"], 0)

    def test_shared_session_requires_plugin_and_imports_atomically(self):
        content = SHARED.read_text(encoding="utf-8")
        with server() as address:
            status, error = query(address, "shared-session", agent="codex", file=SHARED.name, content=content)
            self.assertEqual(status, 400)
            self.assertEqual(error["error"], "未启用 JSONL 导入插件")

        with tempfile.TemporaryDirectory() as temp:
            sessions = Path(temp, "sessions")
            sessions.mkdir()
            local = sessions / "rollout-local.jsonl"
            local.write_bytes((CODEX / "atlas-ui.jsonl").read_bytes())
            env = {"CODEX_HOME": temp, "CODEXTRACE_SESSION_ID": ""}
            with patch.dict(os.environ, env), server(PLUGIN) as address:
                def board(action="list", **args):
                    status, result = query(address, "board", agent="codex", action=action, **args)
                    self.assertEqual(status, 200)
                    return result

                original = board()["sessions"]
                current = original[0]["id"]
                search = {"session": current, "q": "学号前导零"}
                self.assertEqual(board("search", **search)["found"], 0)
                bad = content.replace("round-2", "round-0", 1)
                status, error = query(address, "shared-session", agent="codex", file=SHARED.name, content=bad)
                self.assertEqual(status, 400)
                self.assertIn("excel-id.jsonl 第 3 行", error["error"])
                self.assertEqual(board()["sessions"], original)

                lines = content.splitlines()
                row = json.loads(lines[2])
                row["message"] += " junk"
                lines[2] = json.dumps(row)
                status, error = query(address, "shared-session", agent="codex", file=SHARED.name,
                                      content="\n".join(lines))
                self.assertEqual(status, 400)
                self.assertIn("excel-id.jsonl 第 3 行", error["error"])
                self.assertEqual(board()["sessions"], original)

                status, fragment = query(address, "shared-session", agent="codex", file=SHARED.name, content=content)
                self.assertEqual(status, 200)
                sid = fragment["id"]
                self.assertTrue(sid.startswith("shared:"))
                self.assertEqual(fragment["title"], "Excel 打开 CSV 后学号前导零丢失")
                self.assertEqual(fragment["turns"], 2)
                entries = {s["id"]: s for s in board()["sessions"]}
                self.assertEqual(entries[current], original[0])
                self.assertEqual(entries[sid]["count"], 2)
                self.assertIsNone(entries[sid]["tokens"])
                self.assertNotIn(sid, [s["id"] for s in board(mode="demo")["sessions"]])
                self.assertEqual(board("search", session=sid, q=search["q"])["found"], 0)
                hits = board("search", **search)["hits"]
                self.assertEqual([(h["session"], h["ordinal"]) for h in hits], [(sid, 2)])
                turns = board("detail", session=sid)["turns"]
                self.assertEqual([(t["ordinal"], t["tokens"]) for t in turns], [(1, None), (2, None)])
                expected = [json.loads(json.loads(line)["message"]) for line in content.splitlines()]
                parts = [part for t in turns for part in board("turn", session=sid, turn=t["id"])["turn"]["parts"]]
                self.assertEqual([(p["kind"], p["text"]) for p in parts], [(p["role"], p["text"]) for p in expected])
                self.assertFalse(board("removeShared", session=current)["removed"])
                self.assertTrue(board("removeShared", session=sid)["removed"])
                self.assertEqual(board()["sessions"], original)
                self.assertEqual(board("search", **search)["found"], 0)
                self.assertEqual(list(sessions.iterdir()), [local])

    def test_token_history_search_ignores_background_reviews(self):
        with tempfile.TemporaryDirectory() as temp:
            sessions = Path(temp, "sessions")
            sessions.mkdir()
            history = CODEX / "token-history/rollout-token-history-demo.jsonl"
            (sessions / history.name).write_bytes(history.read_bytes())
            (sessions / "rollout-release-notes.jsonl").write_bytes((CODEX / "release-notes.jsonl").read_bytes())
            for tag, source in (("review", {"thread_source": "guardian_review"}),
                                ("guardian", {"source": {"subagent": {"other": "guardian"}}})):
                rows = [json.loads(line) for line in history.read_text(encoding="utf-8").splitlines()]
                rows[0]["payload"].update(id=tag, **source)
                (sessions / f"rollout-{tag}.jsonl").write_text(
                    "".join(json.dumps(row) + "\n" for row in rows), encoding="utf-8")
            env = {"CODEX_HOME": temp, "CODEXTRACE_SESSION_ID": ""}
            with patch.dict(os.environ, env), server() as address:
                status, data = query(address, "board", agent="codex")
                self.assertEqual(status, 200)
                self.assertCountEqual([s["project"] for s in data["sessions"]], ["release-notes", "公开验收样例"])
                current = next(s["id"] for s in data["sessions"] if s["project"] == "release-notes")
                hits = query(address, "board", action="search", session=current, q="可信的上一轮累计值")[1]["hits"]
                self.assertEqual([(h["session"], h["ordinal"]) for h in hits], [("token-history-demo", 1)])
                detail = query(address, "board", action="detail", session="token-history-demo")[1]
                self.assertEqual([t["tokens"] for t in detail["turns"]], [None, None])
                second = query(address, "board", action="turn", session="token-history-demo",
                               turn=detail["turns"][1]["id"])[1]["turn"]
                self.assertIn("1,299,453", second["parts"][0]["text"])
                for hidden in ("review", "guardian"):
                    self.assertEqual(query(address, "board", action="detail", session=hidden)[0], 400)

    def test_per_turn_usage_requires_a_trustworthy_baseline(self):
        rows = []

        def record(kind, **payload):
            rows.append(json.dumps({"timestamp": "2026-01-01T00:00:00Z", "type": kind, "payload": payload}))

        record("session_meta", id="usage")
        # First snapshot, duplicate, positive delta, explicit turn total, unfinished predecessor.
        for turn, cumulative in (("a", 100), ("b", 100), ("c", 140), ("d", 200), ("e", 230)):
            record("event_msg", type="task_started", turn_id=turn)
            if turn == "d":
                record("token_usage_record", turn_id=turn, turn_token_usage={"total_tokens": 25})
            for _ in range(2):
                record("token_usage_record", turn_id=turn, thread_token_usage={"total_tokens": cumulative})
            if turn != "d":
                record("event_msg", type="task_complete", turn_id=turn)
        with tempfile.TemporaryDirectory() as temp:
            sessions = Path(temp, "sessions")
            sessions.mkdir()
            (sessions / "rollout-usage.jsonl").write_text("\n".join(rows) + "\n", encoding="utf-8")
            env = {"CODEX_HOME": temp, "CODEXTRACE_SESSION_ID": ""}
            with patch.dict(os.environ, env), server() as address:
                status, detail = query(address, "board", action="detail", session="usage")
                self.assertEqual(status, 200)
                self.assertEqual(detail["session"]["tokens"], 230)
                self.assertEqual([t["tokens"] for t in detail["turns"]], [None, None, 40, 25, None])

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
            with patch.dict(os.environ, {"CODEX_HOME": temp, "CODEXTRACE_SESSION_ID": ""}), server() as address:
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

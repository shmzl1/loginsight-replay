"""Check the classroom privacy and live projection boundaries without reading real user sessions."""
import json
import tempfile
import unittest
from pathlib import Path
from project_sessions import clean_text, load_source, safe_command


class ClassroomProjectionTests(unittest.TestCase):
    def test_only_single_page_reads_expose_output(self):
        def project(command):
            return safe_command({"command": [command], "aggregated_output": "page text"}, "")

        for command in ("Get-Content -Raw -Encoding UTF8 -LiteralPath index.html",
                        "Get-Content -Raw -Encoding UTF8 index.html",
                        "Select-String -Path 'index.html' -Pattern 'placeholder'"):
            self.assertEqual(project(command)["aggregated_output"], "page text")
        for command in ("Get-Content index.html.bak", "Get-Content index.html\nGet-Content private.txt",
                        "Select-String -Pattern index.html -Path private.txt"):
            self.assertIsNone(project(command))

    def test_malformed_items_do_not_hide_the_next_valid_event(self):
        with tempfile.TemporaryDirectory() as temp:
            path = Path(temp, "dedicated.jsonl")
            binding = {"id": "only-session", "cwd": temp, "raw": str(path)}
            rows = [
                ("session_meta", {"id": "only-session", "cwd": temp}),
                ("event_msg", None),
                ("event_msg", {"type": "item_completed", "turn_id": "t", "item": None}),
                ("token_usage_record", {"turn_id": "t", "turn_token_usage": "bad"}),
                ("event_msg", {"type": "task_complete", "turn_id": "t"}),
            ]
            path.write_text("".join(json.dumps({"timestamp": "2026-01-01T00:00:00Z",
                                                "type": kind, "payload": payload}) + "\n"
                                    for kind, payload in rows), encoding="utf-8")
            projected = list(load_source(binding, "class-a"))
            self.assertEqual(len(projected), 2)
            self.assertEqual(projected[-1]["payload"]["type"], "task_complete")

    def test_keeps_visible_turn_and_ignores_private_metadata_and_unfinished_line(self):
        with tempfile.TemporaryDirectory() as temp:
            path = Path(temp, "dedicated.jsonl")
            binding = {"id": "only-session", "cwd": temp, "raw": str(path)}
            rows = [
                ("session_meta", {"id": "only-session", "cwd": temp, "private_marker": "hidden-in-meta"}),
                ("event_msg", {"type": "task_started", "turn_id": "private-turn"}),
                ("event_msg", {"type": "item_completed", "turn_id": "private-turn", "item": {
                    "type": "UserMessage", "content": [{"type": "text", "text": "给任务列表加状态筛选按钮"}]}}),
                ("response_item", {"type": "reasoning", "content": "hidden-reasoning"}),
                ("token_usage_record", {"turn_id": "private-turn", "turn_token_usage": {"total_tokens": 25}}),
            ]
            path.write_bytes(b"".join(json.dumps({"timestamp": "2026-01-01T00:00:00Z",
                                                 "type": kind, "payload": p}).encode() + b"\n"
                                    for kind, p in rows) + b'{"partial":')
            projected = list(load_source(binding, "class-a"))
            view = json.dumps(projected, ensure_ascii=False)
            for private in ("only-session", "private-turn", "hidden-in-meta", "hidden-reasoning", temp):
                self.assertNotIn(private, view)
            self.assertIn("给任务列表加状态筛选按钮", view)
            self.assertEqual(projected[-1]["payload"]["turn_token_usage"]["total_tokens"], 25)
            self.assertNotIn("thread_token_usage", projected[-1]["payload"])
            with self.assertRaisesRegex(ValueError, "不匹配"):
                list(load_source({**binding, "id": "wrong"}, "class-a"))

    def test_resolves_embedded_path_and_secret_markers(self):
        sample = r'C:\Users\Test\Private\page\index.html'
        self.assertNotIn("Private", clean_text(sample, r'C:\Users\Test\Private\page'))
        self.assertNotIn("Private", clean_text(sample.replace("\\", "\\\\"), r'C:\Users\Test\Private\page'))
        self.assertNotIn("example.org", clean_text("student@example.org", ""))


if __name__ == "__main__":
    unittest.main()

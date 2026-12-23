"""The local server and the two video tools, with the network, the API and ffmpeg replaced by stand-ins."""
import contextlib
import http.client
import io
import json
import os
import sys
import tempfile
import threading
import types
import unittest
import urllib.error
from pathlib import Path
from types import SimpleNamespace as NS
from unittest import mock

ROOT = Path(__file__).resolve().parent.parent
sys.path[:0] = [str(ROOT), str(ROOT / "tools")]

try:
    import anthropic
except ImportError:  # The tests don't need the SDK, only its error names.
    anthropic = types.ModuleType("anthropic")
    for name in ("APIConnectionError", "APIStatusError"):
        setattr(anthropic, name, type(name, (Exception,), {}))
    for name in ("RateLimitError", "AuthenticationError", "PermissionDeniedError", "RequestTooLargeError"):
        setattr(anthropic, name, type(name, (anthropic.APIStatusError,), {}))
    sys.modules["anthropic"] = anthropic

import cut_clips  # noqa: E402
import server  # noqa: E402
import wistia  # noqa: E402


class FakeClient:
    """Answers client.beta.messages.stream() with set words and remembers what it was asked."""

    def __init__(self, words=("Plan ", "it"), stop="end_turn", final=None, error=None):
        self.words, self.stop, self.final, self.error, self.asked = words, stop, final, error, []
        self.beta = NS(messages=NS(stream=self.stream))

    @contextlib.contextmanager
    def stream(self, **kwargs):
        self.asked.append(kwargs)
        if self.error:
            raise self.error
        text = "".join(self.words) if self.final is None else self.final
        message = NS(stop_reason=self.stop, content=[NS(type="thinking"), NS(type="text", text=text)])
        yield NS(text_stream=iter(self.words), get_final_message=lambda: message)


class ServerTest(unittest.TestCase):
    def setUp(self):
        self.client = FakeClient()
        self.srv = server.serve(self.client, 0)
        self.port = self.srv.server_address[1]
        threading.Thread(target=self.srv.serve_forever, daemon=True).start()
        self.addCleanup(self.srv.server_close)
        self.addCleanup(self.srv.shutdown)
        quiet = mock.patch.object(server.Handler, "log_message")
        quiet.start()
        self.addCleanup(quiet.stop)

    def call(self, method, path, body=None, **headers):
        c = http.client.HTTPConnection("127.0.0.1", self.port, timeout=10)
        self.addCleanup(c.close)
        c.request(method, path, body, headers)
        r = c.getresponse()
        return r.status, r.read().decode()

    def ask(self, body, **headers):
        raw = body if isinstance(body, str) else json.dumps(body)
        with contextlib.redirect_stderr(io.StringIO()):
            status, text = self.call("POST", "/api/sample", raw, **{"Content-Type": "application/json", **headers})
        return status, [json.loads(line) for line in text.splitlines()] if status == 200 else text

    def test_page_is_served_in_live_mode(self):
        status, page = self.call("GET", "/")
        self.assertEqual(status, 200)
        self.assertIn(server.LIVE_ON, page)
        self.assertNotIn(server.LIVE_OFF, page)
        self.assertEqual(self.call("GET", "/kit.js")[0], 200)

    def test_nothing_outside_the_studio_is_served(self):
        for path in ("/server.py", "/../server.py", "/%2e%2e/server.py"):
            self.assertEqual(self.call("GET", path)[0], 404, path)

    def test_answer_streams_line_by_line(self):
        image = {"media_type": "image/png", "data": "aGk="}
        status, lines = self.ask({"prompt": "Write it", "tier": "complex", "images": [image]})
        self.assertEqual((status, lines), (200, [{"text": "Plan "}, {"text": "it"}, {"done": True}]))
        sent = self.client.asked[0]
        self.assertEqual([c["type"] for c in sent["messages"][0]["content"]], ["image", "text"])
        self.assertEqual((sent["model"], sent["output_config"]), ("claude-opus-5-6", {"effort": "high"}))

    def test_final_message_wins_when_it_differs(self):
        self.client.final = "Plan it on Monday"
        self.assertEqual(self.ask({"prompt": "x"})[1][-1], {"done": True, "full": "Plan it on Monday"})

    def test_refusal_and_cut_off_answers_are_errors(self):
        for stop, code in (("refusal", "refused"), ("max_tokens", "too_long")):
            self.client.stop = stop
            self.assertEqual(self.ask({"prompt": "x"})[1][-1]["error"]["code"], code)

    def test_api_errors_are_named_without_their_details(self):
        self.client.error = anthropic.RateLimitError.__new__(anthropic.RateLimitError)
        self.assertEqual(self.ask({"prompt": "x"})[1][-1]["error"]["code"], "rate_limited")
        self.client.error = RuntimeError("secret-detail")
        last = self.ask({"prompt": "x"})[1][-1]
        self.assertEqual(last["error"]["code"], "server_error")
        self.assertNotIn("secret-detail", json.dumps(last))

    def test_missing_credentials_say_what_to_do(self):
        self.client.error = TypeError("Could not resolve authentication method. Expected one of api_key or auth_token")
        error = self.ask({"prompt": "x"})[1][-1]["error"]
        self.assertEqual(error["code"], "auth")
        self.assertIn("ANTHROPIC_API_KEY", error["message"])

    def test_leaving_early_closes_the_api_stream(self):
        closed = threading.Event()

        def words():
            while True:
                yield "word " * 2000

        @contextlib.contextmanager
        def stream(**_):
            try:
                yield NS(text_stream=words())
            finally:
                closed.set()

        self.client.beta.messages.stream = stream
        c = http.client.HTTPConnection("127.0.0.1", self.port, timeout=10)
        c.request("POST", "/api/sample", json.dumps({"prompt": "x"}), {"Content-Type": "application/json"})
        r = c.getresponse()
        r.read(100)
        r.close()
        c.close()
        self.assertTrue(closed.wait(10))

    def test_bad_requests_never_reach_the_api(self):
        for body in ({}, {"prompt": " "}, [], "not json", {"prompt": "x", "images": [{"media_type": "text/html", "data": ""}]}):
            self.assertEqual(self.ask(body)[1][-1]["error"]["code"], "bad_request", body)
        self.assertEqual(self.client.asked, [])

    def test_other_sites_are_refused(self):
        self.assertEqual(self.ask({"prompt": "x"}, Origin="https://elsewhere.example")[0], 403)
        self.assertEqual(self.ask({"prompt": "x"}, Host="elsewhere.example")[0], 403)
        self.assertEqual(self.ask({"prompt": "x"}, **{"Content-Type": "text/plain"})[0], 415)
        self.assertEqual(self.ask({"prompt": "x"}, Origin=f"http://localhost:{self.port}")[0], 200)
        self.assertEqual(len(self.client.asked), 1)


SRT = """1
00:00:01,000 --> 00:00:04,000
Ines Calder: List every <i>order</i>.

2
00:00:04,000 --> 00:00:06,000
Then group the stops.

3
00:00:06,500 --> 00:00:08,000
Rafi Osei: One sitting on Monday.
"""


class WistiaTest(unittest.TestCase):
    def test_srt_becomes_paragraphs(self):
        self.assertEqual(
            wistia.normalize_srt(SRT),
            "[00:00:01] Ines Calder: List every order. Then group the stops.\n\n[00:00:06] Rafi Osei: One sitting on Monday.",
        )

    def test_webvtt_short_times_and_voices(self):
        out = wistia.normalize_srt("WEBVTT\n\n01:02.500 --> 01:04.000\n<v Rafi Osei>Hello.")
        self.assertEqual(out, "[00:01:02] Rafi Osei: Hello.")

    def test_sample_transcript(self):
        out = wistia.normalize_srt((ROOT / "samples/webinar.vtt").read_text(encoding="utf-8"))
        self.assertIn("[00:04:02] Rafi Osei: We used to plan each morning", out)

    def test_media_id_from_link(self):
        self.assertEqual(wistia.media_id("https://northwind.example/medias/abc123xyz?x=1"), "abc123xyz")
        self.assertEqual(wistia.media_id(" abc123xyz "), "abc123xyz")

    def test_since_reads_created_as_utc(self):
        now = 1_700_000_000  # 2023-11-14 22:13:20 UTC
        rows = [
            {"type": "Video", "hashed_id": "new1", "name": "New", "created": "2023-11-13T22:14:00+00:00", "duration": 1800},
            {"type": "Video", "hashed_id": "old1", "name": "Old", "created": "2023-11-13T22:12:00+00:00", "duration": 60},
        ]
        for zone in ("UTC", "America/Los_Angeles", "Asia/Tokyo"):
            with mock.patch.dict(os.environ, {"TZ": zone}), mock.patch("time.time", return_value=now):
                if hasattr(wistia.time, "tzset"):
                    wistia.time.tzset()
                with mock.patch.object(wistia, "api", return_value=rows):
                    self.assertEqual([r["id"] for r in wistia.videos(since=1)], ["new1"], zone)
        if hasattr(wistia.time, "tzset"):
            wistia.time.tzset()

    def test_token_comes_from_the_environment_and_stays_private(self):
        with mock.patch.dict(os.environ, {}, clear=True), self.assertRaises(SystemExit):
            wistia.api("/medias.json")
        seen = []

        def refuse(req, timeout):
            seen.append(req.get_header("Authorization"))
            raise urllib.error.HTTPError(req.full_url, 401, "no", {}, None)

        with mock.patch.dict(os.environ, {"WISTIA_API_TOKEN": "test-token"}), mock.patch("urllib.request.urlopen", refuse):
            with self.assertRaises(SystemExit) as stop:
                wistia.api("/medias.json")
        self.assertEqual(seen, ["Bearer test-token"])
        self.assertIn("token rejected", str(stop.exception))
        self.assertNotIn("test-token", str(stop.exception))

    def test_download_picks_the_original_and_skips_a_finished_one(self):
        media = {"name": "Plan Monday", "assets": [
            {"type": "Mp4VideoFile", "url": "https://cdn.example/small.bin", "fileSize": 3},
            {"type": "OriginalFile", "url": "https://cdn.example/full.bin", "fileSize": 5},
        ]}
        with tempfile.TemporaryDirectory() as d, contextlib.redirect_stderr(io.StringIO()):
            with mock.patch.object(wistia, "api", return_value=media), \
                    mock.patch("urllib.request.urlopen", side_effect=lambda url, timeout: io.BytesIO(b"video")) as get:
                out = wistia.download("abc123", f"{d}/a.mp4")
                self.assertEqual((out.read_bytes(), get.call_args.args[0]), (b"video", "https://cdn.example/full.mp4"))
                wistia.download("abc123", f"{d}/a.mp4")
                self.assertEqual(get.call_count, 1)


class CutClipsTest(unittest.TestCase):
    def cut(self, plan, *args):
        with tempfile.TemporaryDirectory() as d:
            Path(d, "plan.json").write_text(json.dumps(plan), encoding="utf-8")
            argv = ["cut_clips.py", "w.mp4", f"{d}/plan.json", "--out", f"{d}/clips", *args]
            with mock.patch.object(sys, "argv", argv), mock.patch("shutil.which", return_value="ffmpeg"), \
                    mock.patch("subprocess.run") as run, contextlib.redirect_stdout(io.StringIO()) as said:
                cut_clips.main()
            return [c.args[0] for c in run.call_args_list], said.getvalue()

    def test_sample_plan(self):
        cmds, _ = self.cut(json.loads((ROOT / "samples/clips.json").read_text(encoding="utf-8")))
        self.assertEqual([Path(c[-1]).name for c in cmds], [
            "01-fourteen-missed-then-five-9x16.mp4", "01-fourteen-missed-then-five-1x1.mp4",
            "02-give-people-two-hours-1x1.mp4", "03-three-hours-to-twenty-five-minutes-16x9.mp4",
        ])
        first = cmds[0]
        self.assertEqual((first[first.index("-ss") + 1], first[first.index("-t") + 1]), ("242.000", "16.000"))

    def test_a_clip_may_start_at_zero(self):
        cmds, _ = self.cut([{"title": "Open", "start": 0, "end": 5}])
        self.assertEqual(len(cmds), 1)

    def test_unusable_clips_are_skipped_and_said(self):
        cmds, said = self.cut([{"title": "A"}, {"title": "B", "start": "1:00", "end": "0:30"}], "--formats", "1:1")
        self.assertEqual(cmds, [])
        self.assertIn("2 clip(s) skipped", said)

    def test_times(self):
        self.assertEqual([cut_clips.to_seconds(t) for t in ("1:02:03.5", "4:02", 7)], [3723.5, 242, 7])


if __name__ == "__main__":
    unittest.main()

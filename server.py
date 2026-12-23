#!/usr/bin/env python3
"""Serve the studio on this computer with a real model behind it.

Without this file the studio runs from any static host in sample mode. With it, prompts go to Claude:

    pip install -r requirements.txt
    python3 server.py [--port 8787]

It serves studio/ and answers POST /api/sample, whose body is {"prompt", "tier", "images": [{"media_type", "data"}]}.
The answer is one JSON object per line: {"text": "..."} as the words arrive, then {"done": true}, or {"error": {...}}.
The key stays in this process. It listens on 127.0.0.1 only and refuses requests from other sites.
"""
import argparse
import json
import sys
import traceback
from contextlib import closing
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

STUDIO = Path(__file__).resolve().parent / "studio"
MODEL = "claude-opus-5-6"
MAX_TOKENS = 64000
MAX_BODY = 40 * 1024 * 1024
# Copy, design and critique ask for "complex"; routing and small edits ask for "default".
EFFORT = {"default": "medium", "complex": "high"}
IMAGE_TYPES = {"image/png", "image/jpeg", "image/gif", "image/webp"}
NO_KEY = "no Claude credentials found. Run `ant auth login` or set ANTHROPIC_API_KEY, then restart server.py"
LIVE_OFF, LIVE_ON = 'name="studio-live" content="0"', 'name="studio-live" content="1"'


class Refused(Exception):
    """The model declined the request."""


def build_request(body):
    """Turn the studio's request into arguments for the Messages API. Raises ValueError on a bad one."""
    if not isinstance(body, dict):
        raise ValueError("the request must be a JSON object")
    prompt = body.get("prompt")
    if not isinstance(prompt, str) or not prompt.strip():
        raise ValueError("prompt is missing")
    images = body.get("images") or []
    if not isinstance(images, list):
        raise ValueError("images must be a list")
    content = []
    for im in images:
        if not isinstance(im, dict) or im.get("media_type") not in IMAGE_TYPES or not isinstance(im.get("data"), str):
            raise ValueError("each image needs a media_type (PNG, JPEG, GIF or WebP) and base64 data")
        source = {"type": "base64", "media_type": im["media_type"], "data": im["data"]}
        content.append({"type": "image", "source": source})
    content.append({"type": "text", "text": prompt})
    return {
        "model": MODEL,
        "max_tokens": MAX_TOKENS,
        "thinking": {"type": "adaptive"},
        "output_config": {"effort": EFFORT.get(body.get("tier"), "high")},
        # If the model declines, the API retries once on another model it picks. Remove both lines to turn that off.
        "betas": ["server-side-fallback-2026-07-01"],
        "fallbacks": "default",
        "messages": [{"role": "user", "content": content}],
    }


def answer(client, body):
    """Yield the reply line by line."""
    said = ""
    with client.beta.messages.stream(**build_request(body)) as stream:
        for text in stream.text_stream:
            said += text
            yield {"text": text}
        final = stream.get_final_message()
    if final.stop_reason == "refusal":
        raise Refused
    if final.stop_reason == "max_tokens":
        yield {"error": {"code": "too_long", "message": "the answer ran past the length limit"}}
        return
    full = "".join(b.text for b in final.content if b.type == "text")
    # After a fallback the final message can differ from what streamed, and the final message is the one to keep.
    yield {"done": True} if full == said else {"done": True, "full": full}


def explain(err):
    """An error the studio knows how to word. Never includes the request or the key."""
    import anthropic

    if isinstance(err, Refused):
        return {"code": "refused", "message": "the model declined this request"}
    if isinstance(err, ValueError):
        return {"code": "bad_request", "message": str(err)}
    if isinstance(err, anthropic.RateLimitError):
        return {"code": "rate_limited", "message": "too many requests"}
    if isinstance(err, (anthropic.AuthenticationError, anthropic.PermissionDeniedError)):
        return {"code": "auth", "message": "the API didn't accept these credentials"}
    if isinstance(err, TypeError) and "authentication" in str(err):  # The SDK found no key when it built the request.
        return {"code": "auth", "message": NO_KEY}
    if isinstance(err, anthropic.RequestTooLargeError):
        return {"code": "prompt_too_large", "message": "the request is too large"}
    if isinstance(err, anthropic.APIConnectionError):
        return {"code": "offline", "message": "couldn't reach the API"}
    if isinstance(err, anthropic.APIStatusError):
        return {"code": "api_error", "message": f"the API answered {err.status_code}"}
    return {"code": "server_error", "message": "the local server hit an error; its window shows more"}


class Handler(SimpleHTTPRequestHandler):
    def __init__(self, *args, client=None, **kwargs):
        self.client = client
        super().__init__(*args, directory=str(STUDIO), **kwargs)

    def local(self):
        """Only this computer, and only pages this server served (so another site can't spend the key)."""
        port = self.server.server_address[1]
        hosts = {f"127.0.0.1:{port}", f"localhost:{port}"}
        origin = self.headers.get("Origin")
        return self.headers.get("Host") in hosts and (origin is None or origin in {f"http://{h}" for h in hosts})

    def end_headers(self):
        self.send_header("Cache-Control", "no-cache")
        self.send_header("X-Content-Type-Options", "nosniff")
        super().end_headers()

    def do_GET(self):
        if not self.local():
            return self.send_error(403)
        if self.path.split("?")[0] not in ("/", "/index.html"):
            return super().do_GET()
        page = (STUDIO / "index.html").read_text(encoding="utf-8").replace(LIVE_OFF, LIVE_ON).encode()
        self.send_response(200)
        self.send_header("Content-Type", "text/html; charset=utf-8")
        self.send_header("Content-Length", str(len(page)))
        self.end_headers()
        self.wfile.write(page)

    def do_POST(self):
        if not self.local():
            return self.send_error(403)
        if self.path != "/api/sample":
            return self.send_error(404)
        if not self.headers.get("Content-Type", "").startswith("application/json"):
            return self.send_error(415)
        length = self.headers.get("Content-Length", "")
        if not length.isdigit():
            return self.send_error(411)
        if int(length) > MAX_BODY:
            return self.send_error(413)
        raw = self.rfile.read(int(length))
        self.send_response(200)
        self.send_header("Content-Type", "application/x-ndjson")
        self.end_headers()
        try:
            try:
                body = json.loads(raw)
            except ValueError:
                raise ValueError("the request isn't valid JSON") from None
            # Closing the generator closes the request to the API, so a stopped answer isn't written to the end.
            with closing(answer(self.client, body)) as lines:
                for line in lines:
                    self.send(line)
        except (BrokenPipeError, ConnectionResetError):
            pass  # Stop was pressed or the page was closed. That shows up here when the next words are sent.
        except Exception as err:  # noqa: BLE001 - every failure has to reach the page as a line it can read
            told = explain(err)
            print(f"{told['code']}: {type(err).__name__}", file=sys.stderr)
            if told["code"] == "server_error":
                traceback.print_exc()
            try:
                self.send({"error": told})
            except OSError:
                pass

    def send(self, line):
        self.wfile.write((json.dumps(line) + "\n").encode())
        self.wfile.flush()


def serve(client, port=8787):
    return ThreadingHTTPServer(("127.0.0.1", port), partial(Handler, client=client))


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--port", type=int, default=8787)
    args = ap.parse_args()
    try:
        import anthropic
    except ImportError:
        sys.exit("Install the SDK first: pip install -r requirements.txt")
    server = serve(anthropic.Anthropic(), args.port)
    print(f"Studio with {MODEL} at http://127.0.0.1:{args.port}  (Ctrl+C stops it)")
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        server.server_close()


if __name__ == "__main__":
    main()

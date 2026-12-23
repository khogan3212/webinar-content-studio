#!/usr/bin/env python3
"""Pull webinar recordings and captions from Wistia for the studio.

Needs a Wistia API token (Account > API Access, read-only is enough) in the
WISTIA_API_TOKEN environment variable. The token is never printed or written.

Commands:
    python3 tools/wistia.py list [--project ID] [--since DAYS]   list videos, newest first
    python3 tools/wistia.py transcript MEDIA_ID [--out FILE]     captions as "[hh:mm:ss] Speaker: text" paragraphs
    python3 tools/wistia.py srt MEDIA_ID [--out FILE]            raw captions (SRT)
    python3 tools/wistia.py download MEDIA_ID [--out FILE]       original video file
    python3 tools/wistia.py clips MEDIA_ID clips.json [--formats native]
                                                       download (if needed) and cut clips with cut_clips.py

MEDIA_ID is the hashed id at the end of a Wistia URL (for example .../medias/abc123xyz).
"""
import argparse
import calendar
import json
import os
import re
import subprocess
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path

API = "https://api.wistia.com/v1"
HERE = Path(__file__).resolve().parent


def token():
    t = os.environ.get("WISTIA_API_TOKEN", "").strip()
    if not t:
        sys.exit("Set WISTIA_API_TOKEN first (Wistia > Account > API Access).")
    return t


def api(path, **params):
    q = urllib.parse.urlencode({k: v for k, v in params.items() if v is not None})
    req = urllib.request.Request(f"{API}{path}{'?' + q if q else ''}",
                                 headers={"Authorization": f"Bearer {token()}", "Accept": "application/json"})
    try:
        with urllib.request.urlopen(req, timeout=60) as r:
            return json.loads(r.read().decode())
    except urllib.error.HTTPError as e:
        hint = {401: "token rejected", 403: "token lacks access", 404: "not found (check the media id)"}.get(e.code, "")
        sys.exit(f"Wistia API error {e.code} on {path}{': ' + hint if hint else ''}")


def media_id(arg):
    m = re.search(r"(?:medias/|wvideo=|/embed/iframe/)([A-Za-z0-9]{6,})", arg)
    return m.group(1) if m else arg.strip()


def fmt_ts(sec):
    sec = int(sec)
    return f"{sec // 3600:02d}:{sec % 3600 // 60:02d}:{sec % 60:02d}"


def normalize_srt(srt, para_seconds=30):
    """Merge caption cues (SRT or WebVTT) into timestamped paragraphs, the shape the studio reads."""
    paras, cur = [], None
    for block in re.split(r"\n\s*\n", srt.replace("\r", "")):
        lines = [ln for ln in block.split("\n") if ln.strip()]
        ti = next((i for i, ln in enumerate(lines) if "-->" in ln), None)
        if ti is None:
            continue
        start = 0.0
        for part in lines[ti].split("-->")[0].strip().replace(",", ".").split(":"):  # WebVTT may leave out the hours
            start = start * 60 + float(part)
        text = " ".join(lines[ti + 1:])
        voice = re.match(r"\s*<v(?:\.[\w.]+)?\s+([^>]+)>", text)  # WebVTT names the speaker in a tag
        text = re.sub(r"<[^>]+>", "", text).strip()
        spk = voice.group(1).strip() if voice else ""
        sm = re.match(r"^([A-Z][\w .'-]{1,40}):\s+", text)
        if sm and not spk:
            spk, text = sm.group(1), text[sm.end():]
        if not text:
            continue
        if cur is None or (spk and spk != cur["spk"]) or start - cur["start"] >= para_seconds:
            cur = {"start": start, "spk": spk or (cur["spk"] if cur else ""), "text": []}
            paras.append(cur)
        cur["text"].append(text)
    return "\n\n".join(f"[{fmt_ts(p['start'])}]{' ' + p['spk'] + ':' if p['spk'] else ''} {' '.join(p['text'])}" for p in paras)


def captions(mid):
    caps = api(f"/medias/{mid}/captions.json")
    if isinstance(caps, dict):
        caps = caps.get("captions", [caps])
    if not caps:
        sys.exit("This video has no captions yet. Turn on captions in Wistia (or upload them) and retry.")
    eng = next((c for c in caps if str(c.get("language", "")).lower().startswith("en")), caps[0])
    return eng.get("text") or ""


def write(out, data):
    if out:
        Path(out).write_text(data, encoding="utf-8")
        print(f"wrote {out}", file=sys.stderr)
    else:
        sys.stdout.write(data)


def download(mid, out):
    media = api(f"/medias/{mid}.json")
    assets = media.get("assets", [])
    orig = next((a for a in assets if a.get("type") == "OriginalFile"), None)
    if not orig:
        orig = max((a for a in assets if "Mp4" in str(a.get("type", ""))), key=lambda a: a.get("fileSize", 0), default=None)
    if not orig or not orig.get("url"):
        sys.exit("No downloadable file on this video.")
    url = re.sub(r"\.bin$", ".mp4", orig["url"])
    out = Path(out or f"{re.sub(r'[^A-Za-z0-9]+', '-', media.get('name', mid)).strip('-')[:60] or mid}.mp4")
    if out.exists() and out.stat().st_size == orig.get("fileSize"):
        print(f"already downloaded: {out}", file=sys.stderr)
        return out
    print(f"downloading {media.get('name', mid)} ({(orig.get('fileSize') or 0) / 1e6:.0f} MB) to {out}", file=sys.stderr)
    tmp = out.with_suffix(out.suffix + ".part")
    with urllib.request.urlopen(url, timeout=120) as r, open(tmp, "wb") as f:
        while chunk := r.read(1 << 20):
            f.write(chunk)
    tmp.rename(out)
    return out


def videos(project=None, since=None):
    """Videos, newest first, stopping at the first one older than `since` days."""
    rows, page = [], 1
    cutoff = time.time() - since * 86400 if since else None
    while True:
        batch = api("/medias.json", project_id=project, sort_by="created", sort_direction=0, page=page, per_page=100)
        if not batch:
            break
        for m in batch:
            created = (m.get("created") or "")
            ts = calendar.timegm(time.strptime(created[:19], "%Y-%m-%dT%H:%M:%S")) if created else 0
            if cutoff and ts < cutoff:
                batch = []
                break
            if m.get("type") == "Video":
                rows.append({"id": m.get("hashed_id"), "name": m.get("name"), "created": created[:10],
                             "minutes": round((m.get("duration") or 0) / 60), "project": (m.get("project") or {}).get("name")})
        if len(batch) < 100:
            break
        page += 1
    return rows


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    sub = ap.add_subparsers(dest="cmd", required=True)
    p = sub.add_parser("list")
    p.add_argument("--project")
    p.add_argument("--since", type=int, help="only videos created in the last N days")
    for name in ("transcript", "srt", "download"):
        p = sub.add_parser(name)
        p.add_argument("media")
        p.add_argument("--out")
    p = sub.add_parser("clips")
    p.add_argument("media")
    p.add_argument("plan")
    p.add_argument("--formats", default="native")
    p.add_argument("--video", help="a file you already have, instead of downloading")
    a = ap.parse_args()

    if a.cmd == "list":
        print(json.dumps(videos(a.project, a.since), indent=1))
    elif a.cmd == "srt":
        write(a.out, captions(media_id(a.media)))
    elif a.cmd == "transcript":
        write(a.out, normalize_srt(captions(media_id(a.media))) + "\n")
    elif a.cmd == "download":
        print(download(media_id(a.media), a.out))
    elif a.cmd == "clips":
        video = Path(a.video) if a.video else download(media_id(a.media), None)
        subprocess.run([sys.executable, str(HERE / "cut_clips.py"), str(video), a.plan, "--formats", a.formats], check=True)


if __name__ == "__main__":
    main()

#!/usr/bin/env python3
"""Cut clips from a webinar recording with ffmpeg, from a plan of timestamps.

Usage:
    python3 tools/cut_clips.py webinar.mp4 clips.json [--out clips] [--formats native,9:16,1:1]

Each clip is re-encoded (H.264/AAC) so cuts land exactly on the timestamps.
Vertical and square versions are center-cropped from the source frame.
Requires ffmpeg on PATH (brew install ffmpeg). samples/clips.json shows the plan's shape:
{"clips": [{"n": 1, "title": "...", "start": "1:20", "end": "1:42", "format": "9:16"}]}
"""
import argparse
import json
import re
import shutil
import subprocess
import sys
from pathlib import Path

CROPS = {
    "9:16": "crop=ih*9/16:ih,scale=1080:1920",
    "1:1": "crop=ih:ih,scale=1080:1080",
    "16:9": "scale=1920:-2",
}


def to_seconds(ts):
    parts = [float(p) for p in str(ts).strip().split(":")]
    while len(parts) < 3:
        parts.insert(0, 0.0)
    h, m, s = parts
    return h * 3600 + m * 60 + s


def slug(text):
    return re.sub(r"[^a-z0-9]+", "-", str(text).lower()).strip("-")[:50] or "clip"


def formats_for(clip, requested):
    if requested != ["native"]:
        return requested
    found = [f for f in CROPS if f in str(clip.get("format", ""))]
    return found or ["16:9"]


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("video")
    ap.add_argument("plan", help="clips.json, a list of clips with start and end times")
    ap.add_argument("--out", default="clips")
    ap.add_argument("--formats", default="native",
                    help="'native' uses each clip's planned format; or a comma list such as 9:16,1:1")
    args = ap.parse_args()

    if not shutil.which("ffmpeg"):
        sys.exit("ffmpeg not found. Install it with: brew install ffmpeg")

    plan = json.loads(Path(args.plan).read_text(encoding="utf-8"))
    clips = plan["clips"] if isinstance(plan, dict) else plan
    requested = [f.strip() for f in args.formats.split(",") if f.strip()]
    out = Path(args.out)
    out.mkdir(parents=True, exist_ok=True)

    made, skipped = 0, 0
    for i, clip in enumerate(clips, 1):
        if clip.get("start") in (None, "") or clip.get("end") in (None, ""):
            print(f"skip clip {clip.get('n', i)}: no timestamps in the plan")
            skipped += 1
            continue
        start, end = to_seconds(clip["start"]), to_seconds(clip["end"])
        if end <= start:
            print(f"skip clip {clip.get('n', i)}: end is before start")
            skipped += 1
            continue
        for fmt in formats_for(clip, requested):
            vf = CROPS.get(fmt)
            if not vf:
                print(f"skip format {fmt}: use one of {', '.join(CROPS)}")
                continue
            name = f"{int(clip.get('n', i)):02d}-{slug(clip.get('title') or 'clip')}-{fmt.replace(':', 'x')}.mp4"
            cmd = ["ffmpeg", "-y", "-loglevel", "error", "-ss", f"{start:.3f}", "-i", args.video,
                   "-t", f"{end - start:.3f}", "-vf", vf, "-c:v", "libx264", "-preset", "medium",
                   "-crf", "20", "-c:a", "aac", "-b:a", "160k", "-movflags", "+faststart", str(out / name)]
            subprocess.run(cmd, check=True)
            print(f"made {out / name}")
            made += 1

    print(f"\n{made} file(s) in {out}/" + (f", {skipped} clip(s) skipped" if skipped else ""))


if __name__ == "__main__":
    main()

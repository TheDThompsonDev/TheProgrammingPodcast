"""Fetch full public captions for the show's videos, without overwriting reviewed files."""
import argparse
import html
import json
import re
import time
from pathlib import Path

from youtube_transcript_api import YouTubeTranscriptApi

ROOT = Path(__file__).resolve().parents[1] / "content"


def paragraphs(track):
    segments = []
    for cue in track:
        text = re.sub(r"\s+", " ", html.unescape(cue.text)).strip()
        if not text:
            continue
        if not segments or cue.start - segments[-1][0] >= 32 or (
            cue.start - segments[-1][0] >= 12 and
            (text.startswith(">>") or segments[-1][1].endswith((".", "?", "!")))
        ):
            segments.append([int(cue.start), text])
        else:
            segments[-1][1] += " " + text
    return segments


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("numbers", nargs="*", type=int)
    args = parser.parse_args()
    api = YouTubeTranscriptApi()
    missing = []
    for entry in json.loads((ROOT / "catalog.json").read_text(encoding="utf8")):
        number, video = entry["number"], entry["id"]
        if args.numbers and number not in args.numbers:
            continue
        dest = ROOT / "transcripts" / f"{number}.json"
        if dest.exists() and json.loads(dest.read_text(encoding="utf8"))["video"] == video:
            continue
        try:
            track = api.fetch(video, languages=["en", "en-US", "en-GB"])
            segments = paragraphs(track)
            if not segments or len(track) < 10:
                raise ValueError("Empty captions")
            result = {"video": video, "generated": track.is_generated,
                      "end": round(track[-1].start + track[-1].duration), "segments": segments}
            duration = json.loads((ROOT / "episodes" / f"{number}.json").read_text(encoding="utf8"))["seconds"]
            offsets = [0, *(time for time, _ in segments), result["end"]]
            if abs(result["end"] - duration) > max(60, duration * .05) or any(
                    b - a > 90 for a, b in zip(offsets, offsets[1:])):
                raise ValueError("Caption coverage differs from recording, use audio instead")
            dest.parent.mkdir(exist_ok=True)
            temp = dest.with_suffix(".tmp")
            temp.write_text(json.dumps(result, ensure_ascii=False) + "\n", encoding="utf8")
            temp.replace(dest)
            print(number, len(track), "cues", result["end"], "seconds", flush=True)
        except Exception as error:
            missing.append(number)
            print(number, type(error).__name__, str(error)[:180], flush=True)
            if type(error).__name__ in ("RequestBlocked", "IpBlocked"):
                break
        time.sleep(1)
    if missing:
        raise SystemExit(f"Captions need attention for {missing}")


if __name__ == "__main__":
    main()

"""Sync the show's public feed, episode links and notes. Existing public URLs never renumber."""
import argparse
import datetime as dt
from difflib import SequenceMatcher
from email.utils import parsedate_to_datetime
from html import escape
from html.parser import HTMLParser
import json
from pathlib import Path
import re
import subprocess
import xml.etree.ElementTree as ET

ROOT = Path(__file__).resolve().parents[1]
CONTENT = ROOT / "content"
FEED = "https://anchor.fm/s/fd45682c/podcast/rss"
APPLE = "https://itunes.apple.com/lookup?id=1778885184&entity=podcastEpisode&limit=200"
YOUTUBE = "https://www.youtube.com/feeds/videos.xml?channel_id=UCjxGMOh9tFJ6l_ZDmo1OBtw"
CLOCK = re.compile(r"(?<![\d:])(?:(\d):)?(\d{1,2}):([0-5]\d)(?!\d)")
ITUNES = "{http://www.itunes.com/dtds/podcast-1.0.dtd}"


def fetch(url):
    if not url.startswith("https://"):
        raise ValueError("Expected HTTPS")
    return subprocess.check_output(["curl", "-fsSL", "--proto", "=https", "--max-time", "50",
                                    "--retry", "2", url])


def read(path, default=None):
    return json.loads(path.read_text(encoding="utf8")) if path.exists() else default


def save(path, data):
    raw = json.dumps(data, ensure_ascii=False, indent=2) + "\n"
    if not path.exists() or path.read_text(encoding="utf8") != raw:
        tmp = path.with_suffix(".tmp")
        tmp.write_text(raw, encoding="utf8")
        tmp.replace(path)


class Notes(HTMLParser):
    def __init__(self, markup):
        super().__init__()
        self.parts = []
        self.links = []
        self.feed(markup)
        self.close()
        self.text = re.sub(r"[\u200b\u2060\ufeff]", "", "".join(self.parts))
        self.lines = [re.sub(r"\s+", " ", line).strip() for line in self.text.splitlines() if line.strip()]
        self.links.extend(re.findall(r"https?://[^\s<>]+", self.text))
        self.links = list(dict.fromkeys(link.rstrip(".,);") for link in self.links
                          if re.fullmatch(r"https?://[a-zA-Z0-9.-]+(?:/[^\s<>]*)?", link)
                          and link.count("http") == 1))

    def handle_starttag(self, tag, attrs):
        if tag in {"div", "li", "br", "p"}:
            self.parts.append("\n")
        if tag == "a" and (url := dict(attrs).get("href")):
            self.links.append(url.strip())

    def handle_endtag(self, tag):
        if tag in {"div", "li", "p"}:
            self.parts.append("\n")

    def handle_data(self, data):
        self.parts.append(data)

    def chapters(self, duration):
        chapters = []
        for line in self.lines:
            line = re.sub(r"^(?:chapters|timestamps):\s*", "", line, flags=re.I).lstrip("⏱️ (*")
            if not CLOCK.match(line):
                continue
            marks = list(CLOCK.finditer(line))
            # Some feed descriptions put the entire chapter list on one line.
            if len(marks) < 3:
                marks = marks[:1]
            for i, mark in enumerate(marks):
                hours, minutes, seconds = (int(x or 0) for x in mark.groups())
                offset = hours * 3600 + minutes * 60 + seconds
                if offset >= duration or (chapters and offset <= chapters[-1][0]):
                    continue
                end = marks[i + 1].start() if i+1 < len(marks) else len(line)
                label = line[mark.end():end].lstrip(") –—-:|*").rstrip(" *")
                if not label or len(label) > 200 or "http" in label:
                    continue
                chapters.append([offset, label])
        return chapters if len(chapters) >= 3 else []


def episode_notes(markup, video, entries):
    """Recover line breaks and link boundaries when the audio feed loses formatting."""
    notes = Notes(markup)
    merged = re.search(r"https?://\S+https?://", notes.text)
    if not merged and all(len(line) < 800 for line in notes.lines):
        return notes, "rss"
    description = next((e.findtext(".//{*}description") for e in entries
                        if e.findtext("{*}videoId") == video), None)
    if not description:
        page = fetch(f"https://www.youtube.com/watch?v={video}").decode()
        start = page.find('"shortDescription":')
        if start >= 0 and f'"videoId":"{video}"' in page:
            description, _ = json.JSONDecoder().raw_decode(page[start + len('"shortDescription":'):])
    if description and "\n" in description:
        formatted = Notes(escape(description))
        if len(formatted.lines) > 1 and not re.search(r"https?://\S+https?://", formatted.text):
            return formatted, "youtube"
    if merged:
        raise ValueError(f"Check merged resource links in description for {video}")
    return notes, "rss"


def spotify_urls(html):
    result = {}
    for block in html.split('"podcastEpisodeUuid":"')[1:]:
        guid = block.split('"')[0]
        match = re.search(r'"spotifyUrl":"([^"]+)"', block)
        if match:
            url = json.loads('"' + match[1] + '"')
            if re.fullmatch(r"https://open.spotify.com/episode/\w{22}", url):
                result[guid] = url
    return result


def match_video(title, date, entries, used, description=""):
    def normalize(value):
        return re.sub(r"[^a-z0-9]", "", value.lower())
    matches = []
    intro = normalize(Notes(description).text)[:240]
    for entry in entries:
        name = entry.findtext("{*}title")
        published = entry.findtext("{*}published")
        video = entry.findtext("{*}videoId")
        if video in used or not video or not published or not name:
            continue
        if abs((dt.date.fromisoformat(published[:10]) - date).days) > 3:
            continue
        score = SequenceMatcher(None, normalize(title), normalize(name)).ratio()
        # The show sometimes publishes the same recording with different titles.
        other = normalize(entry.findtext(".//{*}description") or "")[:240]
        same_intro = min(len(intro),len(other)) >= 120 and SequenceMatcher(None,intro,other).ratio() >= .92
        if score >= .80 or same_intro:
            matches.append(video)
    return matches[0] if len(matches) == 1 else None


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--refresh", action="store_true", help="Also refresh the existing notes")
    args = parser.parse_args()
    catalog = read(CONTENT / "catalog.json")
    known = {row["guid"]: row for row in catalog}
    feed = ET.fromstring(fetch(FEED)).findall("./channel/item")
    if not feed:
        raise SystemExit("No episodes returned")
    items = [item for item in reversed(feed) if args.refresh or item.findtext("guid") not in known]
    if not items:
        print("Episode catalog up to date")
        return
    apple = {e["episodeGuid"]: e for e in json.loads(fetch(APPLE))["results"] if "episodeGuid" in e}
    spotify = spotify_urls(fetch(feed[0].findtext("link")).decode())
    overrides = read(CONTENT / "youtube.json", {})
    videos = ET.fromstring(fetch(YOUTUBE)).findall("{*}entry")
    for item in items:
        guid = item.findtext("guid")
        title = item.findtext("title").strip()
        date = parsedate_to_datetime(item.findtext("pubDate")).date()
        row = known.get(guid)
        if not row:
            video = overrides.get(guid) or match_video(title, date, videos, {r["id"] for r in catalog},
                                                       item.findtext("description"))
            if not video or not re.fullmatch(r"[a-zA-Z0-9_-]{11}", video) or any(r["id"] == video for r in catalog):
                raise SystemExit(f"Verify YouTube ID for {title} and map {guid} in content/youtube.json")
            row = {"number": catalog[0]["number"] + 1, "id": video, "title": title, "guid": guid}
            catalog.insert(0, row)
        num = row["number"]
        path = CONTENT / "episodes" / f"{num}.json"
        previous = read(path, {})
        notes, source = episode_notes(item.findtext("description"), row["id"], videos)
        duration = 0
        for value in item.findtext(ITUNES+"duration").split(":"):
            duration = duration*60 + int(value)
        track = apple.get(guid, {})
        data = {"title": title, "date": date.isoformat(), "seconds": duration,
                "audio": item.find("enclosure").get("url"),
                "apple": track.get("trackViewUrl", previous.get("apple", "")).split("&uo=")[0],
                "spotify": spotify.get(guid, previous.get("spotify")),
                "notesSource": source, "notes": notes.lines, "links": notes.links, "chapters": notes.chapters(duration)}
        if not all(data[key] for key in ("apple","spotify","audio","seconds","notes")):
            raise SystemExit(f"Waiting for episode metadata or platform links for {num} ({guid})")
        save(path, data)
        cover = ROOT / "public" / "episodes" / f"{num}.jpg"
        if not cover.exists():
            for quality in ("maxresdefault", "hqdefault"):
                try:
                    image = fetch(f"https://i.ytimg.com/vi/{row['id']}/{quality}.jpg")
                    if image.startswith(b"\xff\xd8"):
                        cover.write_bytes(image)
                        break
                except subprocess.CalledProcessError:
                    continue
            if not cover.exists():
                raise SystemExit(f"No cover for {num}")
        save(CONTENT / "catalog.json", catalog)
        print(num, "synced", flush=True)


if __name__ == "__main__":
    main()

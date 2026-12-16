"""Refresh public show ratings as a pair. Retain the dated snapshot on source failure."""
import datetime as dt
import json
import re
import subprocess

from sync import CONTENT, fetch, read, save


def platform_ratings(platform, page):
    if platform == "spotify":
        match = re.search(r'aria-label="(\d(?:\.\d+)?) stars?, ([\d,]+) ratings?"', page)
        if not match or "<title>The Programming Podcast" not in page:
            raise ValueError("Unrecognized Spotify show or rating")
        score = float(match[1])
        count = int(match[2].replace(",", ""))
    else:
        match = re.search(r'"aggregateRating"\s*:\s*', page)
        if not match:
            raise ValueError("Missing Apple Podcasts US rating")
        rating, _ = json.JSONDecoder().raw_decode(page[match.end():])
        if rating["itemReviewed"]["name"] != "The Programming Podcast":
            raise ValueError("Unrecognized Apple Podcasts show")
        score = float(rating["ratingValue"])
        count = int(rating["reviewCount"])
    if not 1 <= score <= 5 or count < 1:
        raise ValueError(f"Invalid {platform} rating")
    return {"score": score, "count": count}


def refresh_ratings():
    path = CONTENT / "ratings.json"
    saved = read(path)
    updated = dict(saved)
    try:
        for key in ("spotify", "apple"):
            url = saved[key]["url"]
            updated[key] = {"url": url, **platform_ratings(key, fetch(url).decode())}
    except (ValueError, KeyError, TypeError, subprocess.CalledProcessError) as error:
        print(f"Keeping ratings from {saved['asOf']}. Unable to verify {key}: {error}")
        return
    today = dt.datetime.now(dt.timezone.utc).date()
    if updated != saved or (today - dt.date.fromisoformat(saved["asOf"])).days >= 30:
        updated["asOf"] = today.isoformat()
        save(path, updated)
    print("Confirmed public ratings on Spotify and Apple Podcasts US")


if __name__ == "__main__":
    refresh_ratings()

"""Discover interviewees and excerpt candidates from the show's own public material."""
from difflib import SequenceMatcher
import json
import re
import unicodedata
from urllib.parse import urlencode
from urllib.request import Request, urlopen


def key(value):
    value = unicodedata.normalize('NFKD', re.sub(r'^Dr\.?\s+', '', value, flags=re.I))
    return ''.join(c for c in value.casefold() if c.isalnum())


HOSTS = {key(name) for name in ('Danny Thompson', 'Leon Noel', 'The Programming Podcast')}
WORD = r"[A-ZÀ-ÖØ-Þ](?:[\w’'-]+|[.])"
NAME = rf"(?:Dr\.?\s+)?{WORD}(?:\s+(?:(?:van|de|von|del)\s+)?{WORD}){{1,3}}"
INTRO = re.compile(
    r"(?:\b(?:guest(?:s)?(?: today| is| are)?|featuring|feat|ft|interview(?: with)?|welcome(?: back)?|"
    r"joined by|join us in welcoming|sit(?:s)? down with|chat(?:ting)? with|talk(?:ing)? to|"
    r"follow|connect with|introducing|meet(?: today.s guest)?|co-host(?:s)?|special guest)"
    r"\b[.:! ,–—-]*(?:the legendary |our guest |the one and only |staff engineers? |special guest )?)$", re.I)
BLOCK = re.compile(r"\b(the|this|that|we|our|you|it|your|here|i|episode|programming|podcast|"
                   r"engineers?|developers?|founder|react|native|staff|software|senior|code|technology|"
                   r"artificial|engineering|ai|big|building|how|what|why|linkedin|youtube|sponsor|"
                   r"strategy|any|speaker|topics?|managing|takeaways|timestamps|pipeline|flags|connect|feel|chapter|sponsors|developer|manager|welcome|guest|chief|technical|thank|new|learn|today|join|follow)\b", re.I)
SKIP = re.compile(r"\b(sponsor(?:ed|ship|s)?|ad break|promo code|subscribe|patreon|advertis\w*|"
                  r"shout.?out|use code|special thanks|brought to you|intro(?:duction)?s?|outro)\b", re.I)
ROLE = re.compile(r"^(?:an? |the )?((?:co[- ]?founder|founder|cto|ceo|vp |svp |chief |"
                  r"staff |senior |principal |director |creator |author |lead |head |developer |professor |"
                  r"engineer|software |distinguished |product |maintainer |president )[^.!?;\n()]{0,70})", re.I)


def discover(episode, transcript, known):
    """Only explicit participation can automatically link an existing card."""
    found = {}
    evidence = [('title', episode['title'])]
    evidence += [('notes', line) for line in episode['notes'] if len(line) < 5000]
    evidence += [('intro', text) for t, text in transcript['segments'] if t <= 360]
    notes = ' '.join(episode['notes'])
    guest_list = re.search(r'\bguest (?:co-?hosts|profiles|links)\b', notes, re.I)
    note_text = key(notes)
    intro_text = key(' '.join(text for section, text in evidence if section == 'intro'))
    for source, line in evidence:
        line = re.sub(r'https?://\S+', ' ', line).strip()
        if re.search(r'sneak peek|in a previous episode|last week|upcoming guests?|next episode|previous guests?', line, re.I):
            continue
        line = re.sub(r'(?<=[a-z]) \([A-Z]\w+\) (?=[A-Z])', ' ', line)
        line = re.sub(r"\b(?:I['’]m|Staff Engineers?|Connect With|Meet Our Guest|Special Guest|Featuring|Welcome Back|With|Guest|Follow|Interview With)\b", lambda m: m[0].lower(), line)
        for match in re.finditer(NAME, line):
            left, right = line[:match.start()], line[match.end():]
            raw = match[0]
            # Title case often places a cue in the same capitalized run.
            prefix = re.match(r"^(?:Meet|Welcome|Follow|With|Featuring|Guest|Interview With|Introducing|Joining)\s+", raw)
            if prefix:
                left += prefix[0]
                raw = raw[len(prefix[0]):]
            name = re.sub(r'\s+(?:On|Talks|Explains|Discusses|Shares|Joins|Returns|Reveals|And|At|From|Is|In|With)$', '', raw)
            name = re.sub(r"[’']s$", '', name)
            if len(name.split()) < 2 or len(name) > 64 or key(name) in HOSTS or BLOCK.search(name):
                continue
            context = left[-130:]
            if source == 'intro' and (
                name.startswith(('Danny ', 'Leon ')) or
                re.match(r'[, .]*(?:managing )?director of engineering (?:at|for) resilient coders', right, re.I)
            ):
                continue
            if SKIP.search(context.split('. ')[-1]):
                continue
            explicit = bool(INTRO.search(context) or re.match(
                r"\s+(?:joins? (?:us|Danny|the show|the podcast)|is (?:our|today.s) guest|returns to the show)\b", right, re.I))
            intro = source == 'intro' and bool(re.search(r"\b(?:my name is|i am|i['’]m|here with) $", context, re.I))
            if source == 'intro' and not intro:
                continue
            title = source == 'title' and (re.search(r'\bwith\s+$', context, re.I)
                     or re.match(r'\s+(?:on|joins|talks|discusses|explains|returns)\b', right, re.I))
            panel = source != 'intro' and bool(re.search(r'(?:joined by|sit down with|guests?:|featuring|welcome|ft\.?) .{1,110}\band $', context, re.I))
            linked = source == 'notes' and not left.strip() and right.strip() in (':', '!')
            identity = key(name)
            if not (explicit or intro or title or panel or linked):
                continue
            # A caption spelling variation must not create a second version of a named guest.
            if source == 'intro' and any(
                SequenceMatcher(None, k, identity).ratio() > .82 or
                (identity not in known and entry['source'] != 'intro' and entry['name'].split()[0] == name.split()[0])
                for k, entry in found.items()
            ):
                continue
            if identity in known:
                # Do not auto-credit a mention in a resources or follow list.
                if (linked or re.search(r'(follow|connect with)\W*$', context, re.I)) and not guest_list and not any(
                    alias in intro_text or note_text.count(alias) > 1
                    for alias, guest in known.items() if guest == known[identity]
                ):
                    continue
                name = known[identity]['name']
                identity = key(name)
            role = ''
            tail = re.sub(r'^[ ,:()–—-]+', '', right)
            if role_match := ROLE.match(tail):
                role = re.split(r', | (?:and (?:we|discuss|his|her|their)|to talk|who|joins|about|to discuss|breaks down) ', role_match[1])[0]
            if not role and (org := re.match(r'from (?:the )?([A-Z][\w.-]+(?: [A-Z][\w.-]+)?)', tail)):
                role = 'From ' + org[1].rstrip('.')
            old = found.get(identity)
            if not old or (role and not old['role']):
                found[identity] = {'name': name, 'role': role[:65].strip(), 'source': source,
                                   'evidence': line[max(0, match.start()-55):match.end()+95]}
    # Some guests are introduced by first name and a social handle alone.
    for url in episode['links']:
        handle = re.fullmatch(r'https://(?:www\.)?(?:x\.com|github\.com|twitter\.com)/([\w-]+)/?', url)
        if handle and (guest := known.get(key(handle[1]))) and re.search(
            r'(?:guest|joined by|with) ' + re.escape(guest['name'].split()[0]) + r'\b', ' '.join(episode['notes']), re.I
        ):
            found.setdefault(key(guest['name']), {'name': guest['name'], 'role': '', 'source': 'profile', 'evidence': url})
    return list(found.values())[:12]


def web(url, limit=500_000):
    # Only fixed public endpoints are contacted. Never fetch a URL supplied by a transcript.
    req = Request(url, headers={'User-Agent': 'TheProgrammingPodcast-guest-research'})
    with urlopen(req, timeout=10) as response:
        data = response.read(limit+1)
        if len(data) > limit:
            raise ValueError('Oversized profile response')
        return data


def research(name, links, organization=''):
    """Use public, full-name matches. Ambiguous results intentionally have no headshot."""
    handles = [m[1] for url in links if (m := re.fullmatch(
        r'https://(?:www\.)?github\.com/([A-Za-z0-9-]{1,39})/?', url))]
    handles = [h for h in handles if h.lower() not in ('dthompsondev', 'leonnoel')]
    if not handles:
        query = urlencode({'q': '"' + name.removeprefix('Dr. ') + '" in:fullname type:user', 'per_page': 5})
        result = json.loads(web('https://api.github.com/search/users?' + query))
        if result.get('total_count', 0) > 5:
            return {}, None
        handles = [user['login'] for user in result['items']]
    matches = []
    for handle in dict.fromkeys(handles[:5]):
        if not re.fullmatch(r'[a-zA-Z0-9-]{1,39}', handle):
            continue
        account = json.loads(web('https://api.github.com/users/' + handle))
        if account.get('type') == 'User' and key(account.get('name') or '') == key(name):
            matches.append(account)
    if len(matches) > 1 and organization:
        # A match on name alone is not enough to choose between namesakes.
        matches = [user for user in matches if key(user.get('company') or '') == key(organization)]
    if len(matches) != 1:
        return {}, None
    user = matches[0]
    facts = {'profile': 'https://github.com/' + user['login'],
             'bio': ' '.join((user.get('bio') or '').split())[:160],
             'organization': (user.get('company') or '').strip()[:55]}
    photo = web('https://avatars.githubusercontent.com/u/' + str(int(user['id'])) + '?s=500', 2_000_000)
    if not photo.startswith((b'\xff\xd8\xff', b'\x89PNG\r\n\x1a\n')) and not (
        photo.startswith(b'RIFF') and photo[8:12] == b'WEBP'
    ):
        return facts, None
    return facts, photo


def highlight(ep, transcript):
    """Rank chapter openings and transcript questions. Store a bounded YouTube time range."""
    seconds = ep['seconds']
    candidates = []
    def add(t, title, end, score):
        title = ' '.join(title.split())
        if not 8 <= len(title) <= 108 or SKIP.search(title) or 'http' in title:
            return
        if t < 15 or end - t < 28 or t > seconds * .93:
            return
        score += 3 * bool(re.search(r'\b(why|how|mistake|problem|lesson|truth|wrong|secret|never|should)\b', title, re.I))
        score += 2 * ('?' in title)
        candidates.append((score, int(t), title, int(min(end, t + 85))))
    for i, (t, label) in enumerate(ep['chapters']):
        end = ep['chapters'][i+1][0] if i+1 < len(ep['chapters']) else seconds
        add(t, label, end, 6)
    for t, text in transcript['segments']:
        if SKIP.search(text):
            continue
        if question := re.search(r'(?:^|[.!?>]\s+)([^?.!<>]{14,100}\?)', text):
            add(t, question[1], seconds, 1)
    if candidates:
        _, start, title, end = max(candidates, key=lambda item: item[0])
    else:
        start = int(seconds * .35)
        end = min(seconds, start+75)
        title = ep['title']
    summary = next((p for p in ep['notes'] if len(p) > 55 and not SKIP.search(p) and 'http' not in p), '')
    if len(summary) > 230:
        summary = summary[:227].rsplit(' ', 1)[0].rstrip('.,') + '…'
    markers = [[f'{int(t)//60:02d}:{int(t)%60:02d}', label] for t, label in ep['chapters']
               if t and len(label) <= 72 and not SKIP.search(label)]
    return {'start': start, 'end': end, 'title': title, 'summary': summary, 'chapters': markers[:3]}

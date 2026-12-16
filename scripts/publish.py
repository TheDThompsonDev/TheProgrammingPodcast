"""Prepare automatic episode features. New people enter a review queue outside the build."""
import argparse
import hashlib
import html
import json
import os
import re
import shutil
import unicodedata
from urllib.request import Request, urlopen

from discover import discover, highlight, key, research
from sync import ROOT, CONTENT, read, save

QUEUE = ROOT / '.github' / 'guest-review'
GUESTS = CONTENT / 'guests.json'
HIGHLIGHTS = CONTENT / 'highlights.json'
# Earlier releases were reviewed and hand-curated before the first automated import.
LAST_CURATED = 85


def identities(guests):
    return {key(name): g for g in guests for name in (g['name'], g.get('alias')) if name}


def appearance(card, number):
    if number not in [card['episode'], *card.get('also', [])]:
        card.setdefault('also', []).append(number)


def portrait(path):
    return path.with_suffix('.jpg')


def code(path):
    digest = hashlib.sha256(path.read_text(encoding='utf8').encode('utf8'))
    if portrait(path).exists():
        digest.update(portrait(path).read_bytes())
    return path.stem + '-' + digest.hexdigest()[:12]


def draft(person, episode, number, registered):
    name = person['name']
    pending = next((p for p in QUEUE.glob('*.json') if key(read(p)['card']['name']) == key(name)), None)
    if pending:
        data = read(pending)
        appearance(data['card'], number)
        save(pending, data)
        return
    QUEUE.mkdir(parents=True, exist_ok=True)
    slug = unicodedata.normalize('NFKD', name).encode('ascii', 'ignore').decode().lower()
    slug = re.sub('[^a-z0-9]+', '-', slug).strip('-')[:45] or 'guest'
    slug += '-' + hashlib.sha256(name.encode()).hexdigest()[:8]
    path = QUEUE / (slug + '.json')
    if any(g['photo'] == slug for g in registered) or path.exists():
        raise ValueError('Duplicate guest key')
    company = ''
    # Only a present affiliation in the episode itself can suggest a company mark.
    org = re.search(r'\b(?:at|of|from)\s+([A-Z][\w.-]*(?: [A-Z][\w.-]*)?)$', person['role'], re.I)
    if org and not re.search(r'former|previous|creator|author|maintainer', person['role'], re.I):
        company = org[1].rstrip('.')
    try:
        facts, photo = research(name, episode['links'], company)
    except (OSError, ValueError, KeyError, TypeError) as error:
        print('Profile lookup unavailable, using show evidence:', type(error).__name__)
        facts, photo = {}, None
    bio = facts.get('bio', '').split(' | ')[0]
    role = person['role'] or (bio if len(bio) <= 65 else '') or 'Podcast guest'
    role = role[0].upper() + role[1:]
    credit = bio if bio and bio.lower() != role.lower() and len(bio) <= 62 else facts.get('organization', '')
    if not credit or (key(credit) and key(credit) in key(role)):
        credit = 'GitHub · @' + facts['profile'].split('/')[-1] if facts.get('profile') else ''
    card = {'name': name, 'role': role, 'credit': credit or 'The Programming Podcast',
            'photo': slug, 'episode': number}
    if company:
        card['company'] = company
    if photo:
        portrait(path).write_bytes(photo)
        if not photo.startswith(b'\xff\xd8\xff'):
            card['format'] = 'png' if photo.startswith(b'\x89PNG') else 'webp'
    else:
        card['initials'] = True
    save(path, {'card': card, 'source': person['source'], 'evidence': person['evidence'], **facts})


def prepare():
    guests = read(GUESTS)
    known = identities(guests)
    features = read(HIGHLIGHTS)
    for row in reversed(read(CONTENT / 'catalog.json')):
        number = row['number']
        if number <= LAST_CURATED or str(number) in features:
            continue
        episode = read(CONTENT / 'episodes' / f'{number}.json')
        transcript = read(CONTENT / 'transcripts' / f'{number}.json')
        features[str(number)] = highlight(episode, transcript)
        for person in discover(episode, transcript, known):
            if existing := known.get(key(person['name'])):
                appearance(existing, number)
            else:
                draft(person, episode, number, guests)
        print('Prepared episode', number)
    save(GUESTS, guests)
    save(HIGHLIGHTS, features)


def decide(action, token):
    path = next((p for p in QUEUE.glob('*.json') if code(p) == token.strip()), None)
    if not path:
        raise SystemExit('Unknown, already reviewed or changed card. Check the latest review code.')
    data = read(path)
    card = data['card']
    if action == 'approve':
        guests = read(GUESTS)
        if key(card['name']) in identities(guests) or card['photo'] != path.stem:
            raise SystemExit('Guest already exists or portrait ID does not match.')
        if not card.get('initials'):
            if card.get('format', 'jpg') not in ('jpg', 'png', 'webp'):
                raise SystemExit('Unsupported photo format')
            destination = ROOT / 'public' / 'guests' / (path.stem + '.' + card.get('format', 'jpg'))
            if destination.exists():
                raise SystemExit('Refusing to overwrite a portrait.')
            shutil.copyfile(portrait(path), destination)
        guests.insert(8, card)
        save(GUESTS, guests)
    elif action != 'dismiss':
        raise SystemExit('Expected approve or dismiss')
    for file in (portrait(path), path.with_suffix('.png'), path):
        file.unlink(missing_ok=True)


def check_inbox():
    """Only look up exact versions checked out from main. Never accept an arbitrary path or guest."""
    applied = 0
    pending = sorted(QUEUE.glob('*.json'))
    if not pending:
        return 0
    reader = os.environ['GUEST_REVIEW_READER'].strip()
    for path in pending:
        version = code(path)
        request = Request('https://theprogrammingpodcast.vercel.app/api/guest-review',
                          data=json.dumps({'read': version}).encode(),
                          headers={'Content-Type': 'application/json', 'Authorization': 'Bearer ' + reader})
        with urlopen(request, timeout=20) as response:
            result = json.loads(response.read(2048))
        if result.get('code') != version or result.get('action') not in (None, 'approve', 'dismiss'):
            raise ValueError('Unexpected guest review result')
        if result['action']:
            decide(result['action'], version)
            applied += 1
    return applied


def report():
    rows = ['# Guest cards awaiting review', '',
            'These drafts are public in this repository but excluded from the site. '
            'Check the episode, identity, portrait, title and any proposed company affiliation. '
            'In [Import podcast episodes](https://github.com/TheDThompsonDev/TheProgrammingPodcast/actions/workflows/episodes.yml), '
            'select **Run workflow**, use main, choose **approve** or **dismiss** '
            'and paste the matching code. Each decision applies to one version of one card.', '']
    pending = sorted(QUEUE.glob('*.json'))
    for path in pending:
        data = read(path)
        card = data['card']
        rows += [f"## {html.escape(card['name'])}", '', f"![Card preview](./{path.stem}.png)", '',
                 f"Review code `{code(path)}`", '', 'Episodes ' + ', '.join(
                     map(str, [card['episode'], *card.get('also', [])])), '']
        if card.get('initials'):
            rows += ['No unique portrait found. This version uses initials.', '']
        if card.get('company'):
            rows += ['Proposed company mark if available — ' + html.escape(card['company']), '']
        if data.get('profile'):
            rows += ['[Public profile](' + data['profile'] + ')', '']
        # Show excerpts as literal text, never as links, markup or workflow commands.
        rows += ['<pre>' + html.escape(data['evidence']) + '</pre>', '']
    if not pending:
        rows.append('No pending guest cards.')
    QUEUE.mkdir(parents=True, exist_ok=True)
    (QUEUE / 'README.md').write_text('\n'.join(rows) + '\n', encoding='utf8')
    print(len(pending), 'guest cards pending')
    if os.environ.get('GITHUB_STEP_SUMMARY'):
        with open(os.environ['GITHUB_STEP_SUMMARY'], 'a', encoding='utf8') as output:
            repo = os.environ['GITHUB_REPOSITORY']
            print(f'**{len(pending)} guest cards pending**', file=output)
            if pending:
                print(f'[Review drafts](https://github.com/{repo}/tree/main/.github/guest-review)', file=output)


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('action', choices=('sync', 'approve', 'dismiss', 'inbox'), nargs='?', default='sync')
    args = parser.parse_args()
    if args.action == 'sync':
        prepare()
    elif args.action == 'inbox':
        count = check_inbox()
        print(count, 'email decisions applied')
        if os.environ.get('GITHUB_OUTPUT'):
            with open(os.environ['GITHUB_OUTPUT'], 'a', encoding='utf8') as output:
                print(f'applied={count}', file=output)
        if not count:
            raise SystemExit(0)
    else:
        decide(args.action, os.environ.get('REVIEW_CODE', ''))
    report()

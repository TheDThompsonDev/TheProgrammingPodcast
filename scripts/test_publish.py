"""Offline release rehearsal. Network responses are fixtures; builds and browser checks are real."""
import io
import json
import os
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile
from types import SimpleNamespace
from unittest.mock import patch

import sync
import discover
import publish
from sync import ROOT, read


def history():
    guests = read(publish.GUESTS)
    known = publish.identities(guests)
    appearances = 0
    for n in range(1, 86):
        actual = discover.discover(read(ROOT / f'content/episodes/{n}.json'),
                                   read(ROOT / f'content/transcripts/{n}.json'), known)
        expected = {g['name'] for g in guests if n in [g['episode'], *g.get('also', [])]}
        assert {p['name'] for p in actual} == expected, (n, actual, expected)
        appearances += len(expected)
    print('Verified the first 85 episodes against', appearances, 'curated appearances', flush=True)


def fixtures():
    releases = [
        ('Building better tools', 'We sit down with Avery Rivera, Principal Engineer at GitHub.'),
        ('Debugging in production', 'We are joined by Avery Rivera. Welcome Morgan Fox!'),
        ('Platform tradeoffs', 'Danny Thompson and Leon Noel discuss testing and platform design.'),
        ('Designing APIs', 'We sit down with James Ide to debate the future of developer tools.'),
    ]
    items, videos, tracks, spotify = [], [], [], []
    for i, (title, notes) in enumerate(releases):
        guid = f'test-episode-{i}'
        items.append(f'''<item><title>{title}</title><guid>{guid}</guid>
        <pubDate>Wed, 16 Dec 2026 12:00:00 GMT</pubDate><link>https://example.org/show</link>
        <itunes:duration>240</itunes:duration><enclosure url="https://example.org/{i}.mp3"/>
        <description><![CDATA[<p>{notes}</p><p>00:00 Intro</p><p>00:36 Why reliable systems fail?</p>
        <p>02:30 Sponsor</p>]]></description></item>''')
        videos.append(f'<entry><title>{title}</title><published>2026-12-16</published><videoId>sampleid00{i}</videoId></entry>')
        tracks.append({'episodeGuid': guid, 'trackViewUrl': f'https://podcasts.apple.com/us/podcast/demo/id1?i=90000{i}'})
        spotify.append({'podcastEpisodeUuid': guid, 'spotifyUrl': f'https://open.spotify.com/episode/abcdefghijklmnopqrstu{i}'})
    return {
        sync.FEED: (f'<rss xmlns:itunes="{sync.ITUNES[1:-1]}"><channel>' + ''.join(reversed(items)) + '</channel></rss>').encode(),
        sync.YOUTUBE: ('<feed>' + ''.join(videos) + '</feed>').encode(),
        sync.APPLE: json.dumps({'results': tracks}).encode(),
        'https://example.org/show': json.dumps(spotify, separators=(',', ':')).encode()
    }


class Track(list):
    is_generated = True


class Captions:
    def fetch(self, video, languages):
        return Track(SimpleNamespace(text='This is a sample caption about tools for building and testing software. ' * 3,
                                     duration=15, start=i*15) for i in range(16))


def rehearsal():
    assert ROOT.name.startswith('.release-test-')
    batch = fixtures()
    def fetch(url):
        if url.startswith('https://i.ytimg.com/'):
            return (ROOT / 'public/episodes/85.jpg').read_bytes()
        return batch[url]

    def web(url, *args):
        if 'search/users' in url:
            if 'Morgan' in url:
                return b'{"total_count":8,"items":[]}'
            assert 'Avery' in url
            return b'{"total_count":1,"items":[{"login":"demo"}]}'
        if url.endswith('/users/demo'):
            return b'{"id":12345,"name":"Avery Rivera","login":"demo","bio":"API designer","type":"User"}'
        assert url == 'https://avatars.githubusercontent.com/u/12345?s=500'
        return (ROOT / 'public/guests/ide.jpg').read_bytes()

    sys.argv = ['test']
    sync.fetch = fetch
    discover.web = web
    initial = read(publish.GUESTS)
    assert not discover.discover({'title': 'Solo show', 'notes': ['Sponsored by James Ide.'], 'links': []},
                                 {'segments': [[10, 'My name is Danny Thompson.']]}, publish.identities(initial))
    assert discover.discover({'title': 'Solo show', 'notes': [], 'links': []},
                             {'segments': [[10, "I'm Jordan Sanchez."]]}, {})[0]['name'] == 'Jordan Sanchez'
    first = read(ROOT / 'content/catalog.json')[0]['number'] + 1
    with patch.dict(batch, {sync.YOUTUBE: b'<feed/>'}):
        try:
            sync.main()
        except SystemExit as error:
            assert 'Verify YouTube ID' in str(error)
        else:
            raise AssertionError('Missing video was accepted')
    sync.main()
    with patch.dict(sys.modules, {'youtube_transcript_api': SimpleNamespace(YouTubeTranscriptApi=Captions)}):
        import captions
        captions.time = SimpleNamespace(sleep=lambda t: None)
        captions.main()
    publish.prepare()
    publish.report()
    assert read(publish.HIGHLIGHTS)[str(first)]['start'] == 36
    assert read(publish.GUESTS)[0]['also'][-1] == first+3
    assert len(read(publish.GUESTS)) == len(initial)
    drafts = {read(p)['card']['name']: p for p in publish.QUEUE.glob('*.json')}
    assert set(drafts) == {'Avery Rivera', 'Morgan Fox'}, drafts
    avery, morgan = drafts['Avery Rivera'], drafts['Morgan Fox']
    assert read(avery)['card']['also'] == [first+1]
    assert read(morgan)['card']['initials']
    assert read(avery)['card']['company'] == 'GitHub'
    verify()
    assert avery.with_suffix('.png').stat().st_size > 1000
    assert 'Avery Rivera' not in (ROOT / 'dist/guests/index.html').read_text(encoding='utf8')
    assert not (ROOT / 'dist/guests' / publish.portrait(avery).name).exists()
    assert (ROOT / f'dist/episodes/{first}/index.html').exists()
    assert 'Why reliable systems fail?' in (ROOT / f'dist/episodes/{first}/index.html').read_text(encoding='utf8')
    token = publish.code(avery)
    original = avery.read_bytes()
    avery.write_bytes(original+b' ')
    try:
        publish.decide('approve', token)
    except SystemExit as error:
        assert 'changed card' in str(error)
    else:
        raise AssertionError('Stale approval was accepted')
    avery.write_bytes(original)
    decisions = {publish.code(morgan): 'dismiss', token: 'approve'}
    def lookup(request, timeout):
        assert request.get_header('Authorization') == 'Bearer mock-reader'
        version = json.loads(request.data)['read']
        return io.BytesIO(json.dumps({'code': version, 'action': decisions[version]}).encode())
    with patch.dict(os.environ, {'GUEST_REVIEW_READER': 'mock-reader'}), patch.object(publish, 'urlopen', lookup):
        assert publish.check_inbox() == 2
        assert publish.check_inbox() == 0
    publish.report()
    before = publish.GUESTS.read_bytes()
    sync.main()
    publish.prepare()
    assert publish.GUESTS.read_bytes() == before and not list(publish.QUEUE.glob('*.json'))
    roster = read(publish.GUESTS)
    assert [g['name'] for g in roster[:8]] == [g['name'] for g in initial[:8]]
    assert len(roster) == len(initial)+1 and roster[8]['name'] == 'Avery Rivera'
    verify()
    assert 'Morgan Fox' not in (ROOT / 'dist/guests/index.html').read_text(encoding='utf8')
    assert (ROOT / 'dist/guests' / publish.portrait(avery).name).is_file()
    subprocess.run(['node', 'scripts/test_browser.mjs'], check=True, env={**os.environ, 'LATEST': str(first+3)})
    print('Release rehearsal passed with four episodes, returning guests, approval, dismissal and replay.')


def verify():
    cmd = ['npm.cmd' if os.name == 'nt' else 'npm', 'run', 'verify:release']
    result = subprocess.run(cmd, stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True, encoding='utf8', errors='replace')
    if result.returncode:
        print(result.stdout[-2300:])
        result.check_returncode()


if __name__ == '__main__':
    if sys.argv[1:] == ['--sandbox']:
        rehearsal()
    else:
        history()
        # Inside the repo to resolve existing node_modules without linking any production data.
        with tempfile.TemporaryDirectory(prefix='.release-test-', dir=ROOT) as directory:
            target = Path(directory)
            for folder in ('src', 'content', 'public', 'scripts'):
                shutil.copytree(ROOT / folder, target / folder)
            for name in ('index.html', 'page.html', 'vite.config.js', 'tsconfig.json', 'package.json'):
                shutil.copyfile(ROOT / name, target / name)
            env = {k: v for k, v in os.environ.items() if k != 'GITHUB_STEP_SUMMARY'}
            subprocess.run([sys.executable, '-X', 'utf8', 'scripts/test_publish.py', '--sandbox'],
                           cwd=target, env=env, check=True)

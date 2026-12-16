// Offline integrity checks for the actual static output. No network calls or media downloads.
import assert from 'node:assert/strict'
import { readFileSync, existsSync } from 'node:fs'

const read = path => readFileSync(path, 'utf8')
const json = path => JSON.parse(read(path))
const catalog = json('content/catalog.json')
const guests = json('content/guests.json')
const features = json('content/highlights.json')
const guestKeys = new Set()
const guestNames = new Set()
const episodes = new Set(catalog.map(e=>e.number))
for (const guest of guests) {
  const key = guest.name.trim().toLowerCase()
  assert(!guestKeys.has(guest.photo) && !guestNames.has(key), 'Duplicate guest ' + key)
  guestKeys.add(guest.photo)
  guestNames.add(key)
  const visits = [guest.episode, ...(guest.also || [])]
  assert(visits.every(n => episodes.has(n)) && new Set(visits).size === visits.length, 'Invalid guest appearances ' + key)
  for (const n of visits) assert(read(`dist/episodes/${n}/index.html`).includes('href="/guests/#guest-' + guest.photo + '"'))
  if (!guest.initials) assert((guest.format ? [guest.format] : ['jpg','webp','png']).some(ext => existsSync('dist/guests/' + guest.photo + '.' + ext)), 'Missing portrait ' + key)
}
for (const e of catalog.filter(e=>e.number > 85)) {
  const clip = features[e.number]
  assert(clip?.chapters?.every(pair => pair.length === 2 && /^\d+:\d{2}$/.test(pair[0]) && pair[1]), 'Invalid chapter shortcuts')
  assert(clip && clip.title && clip.start >= 0 && clip.start < clip.end &&
    clip.end <= json('content/episodes/' + e.number + '.json').seconds, 'Invalid highlight for episode ' + e.number)
}
assert(!existsSync('dist/.github/guest-review'), 'Draft queue must stay outside public assets')
const archive = read('dist/episodes/index.html')
const { spotify, apple, asOf } = json('content/ratings.json')
const total = spotify.count + apple.count
const average = ((spotify.count * spotify.score + apple.count * apple.score) / total).toFixed(1)
const index = json('dist/transcript-search.json')
const sitemap = read('dist/sitemap.xml')
const origin = read('dist/index.html').match(/rel="canonical" href="([^"]+)\/"/)?.[1]
assert(origin && /^https?:\/\//.test(origin), 'Missing canonical origin')
assert(read('dist/robots.txt').includes(origin + '/sitemap.xml'))
const paths = ['/', '/guests/', '/episodes/', '/sponsors/', ...catalog.map(e=>'/episodes/'+e.number+'/')]
const mapUrls = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map(m=>m[1])
assert.deepEqual(mapUrls.sort(), paths.map(p=>origin+p).sort())
const shareImage = read('dist/index.html').match(/property="og:image" content="([^"]+)"/)?.[1]
assert(shareImage?.startsWith(origin + '/share.jpg?v=') && existsSync('dist/share.jpg'), 'Missing social preview')
const seen = new Set()
function unique(value, message) {
  assert(value && !seen.has(value), message + ' missing or repeated')
  seen.add(value)
}

let chapters = 0, words = 0, fromAudio = 0, seconds = 0
for (const path of paths) {
  const html = read('dist' + path + 'index.html')
  assert(html.includes('rel="canonical" href="' + origin + path + '"'), path + ' canonical')
  const number = path.match(/^\/episodes\/(\d+)\/$/)?.[1]
  const image = number ? origin + '/episodes/' + number + '.jpg' : shareImage
  assert(html.includes('property="og:image" content="' + image + '"'), path + ' Open Graph image')
  assert(html.includes('name="twitter:image" content="' + image + '"'), path + ' Twitter image')
  const navigation = html.match(/<nav id="navigation"[\s\S]*?<\/nav>/)?.[0]
  assert(['/guests/', '/episodes/', '/sponsors/'].every(href=>navigation?.includes('href="'+href+'"')), path + ' navigation')
  unique(html.match(/<title>([^<]+)<\/title>/)?.[1], path + ' title')
  if (path === '/' || path === '/sponsors/') {
    const audience = html.match(/<section [^>]*id="ratings"[^>]*>([\s\S]*?)<\/section>/)?.[1]
    assert(audience?.includes('class="share-chart"') && audience.includes('datetime="' + asOf + '"'), path + ' audience')
    for (const platform of [spotify, apple]) {
      assert(audience.includes('href="' + platform.url + '"'))
      assert(audience.includes(platform.count.toLocaleString('en-US') + ' ratings'))
    }
  }
  if (path === '/') {
    assert(html.includes('id="rating-count">' + total.toLocaleString('en-US') + '</span>'))
    assert(html.includes('id="listener-score">' + average + '</span>'))
    assert(html.includes('href="/sponsors/#ratings"'))
    continue
  }
  const schema = JSON.parse(html.match(/<script type="application\/ld\+json">(.+?)<\/script>/s)?.[1])
  assert.equal(schema.url, origin + path)
  if (path === '/guests/') {
    const people = schema.mainEntity.itemListElement
    const cards = [...html.matchAll(/class="lineup-card guest" id="([^"]+)" href="([^"]+)"/g)]
    assert(cards.length === guests.length && cards.length === people.length, 'Guest directory size')
    for (const [i,[,id,href]] of cards.entries()) {
      assert.equal(people[i].item.url, schema.url + '#' + id)
      assert(paths.includes(href) && href.startsWith('/episodes/'), 'Missing interview for ' + id)
      assert(read('dist'+href+'index.html').includes('href="/guests/#'+id+'"'), 'Missing link back to ' + id)
    }
    assert(html.includes('href="/#be-a-guest"') && html.includes('id="blue-brush"'))
    continue
  }
  if (path === '/episodes/') {
    assert.equal(schema.mainEntity.itemListElement.length, catalog.length)
    continue
  }
  if (path === '/sponsors/') {
    assert(html.includes('href="mailto:') && html.includes('data-sample'), 'Missing sponsor inquiry or sample')
    assert(html.includes('id="ratings"') && html.includes('<b>' + total.toLocaleString('en-US') + '</b>'))
    assert(html.includes('<b>' + average + '<span>/5</span>'))
    continue
  }
  const n = Number(path.split('/')[2])
  const { guid, id } = catalog.find(row=>row.number===n)
  const e = json('content/episodes/' + n + '.json')
  const t = json('content/transcripts/' + n + '.json')
  assert.equal(schema['@type'],'PodcastEpisode')
  assert.equal(schema.episodeNumber,n)
  assert.equal(schema.datePublished,e.date)
  assert(archive.includes('href="' + path + '"'), 'Missing from archive ' + path)
  assert(existsSync('dist/episodes/' + n + '.jpg'), 'No artwork ' + path)
  assert.match(id,/^[a-zA-Z0-9_-]{11}$/)
  assert.match(e.spotify,/^https:\/\/open\.spotify\.com\/episode\/[a-zA-Z0-9]{22}$/)
  assert.match(e.apple,/^https:\/\/podcasts\.apple\.com\/.+\?i=\d+/)
  assert.match(e.audio,/^https:\/\//)
  for (const v of [n, guid, id, e.spotify, new URL(e.apple).searchParams.get('i'), e.audio]) unique(v,path+' ID or link')
  for (const link of [e.spotify,e.apple,'https://www.youtube.com/watch?v='+id,e.audio]) {
    assert(html.includes('="' + link.replaceAll('&','&amp;') + '"'), 'Missing link on ' + path)
  }
  assert(e.notes.length && e.notes.every(line=>!(/https?:\/\/\S+https?:\/\//.test(line))), path+' merged links')
  assert(e.chapters.every(([s,label],i,a)=>label && s>=0 && s<e.seconds && (!i || s>a[i-1][0])), path+' chapters')
  if (e.chapters.length) chapters++
  assert.equal(t.video,id)
  assert.deepEqual(index[n],t.segments,path+' search index')
  assert(Math.abs(t.end-e.seconds) <= Math.max(60,e.seconds*.05),path+' transcript duration')
  assert(t.segments.length && html.includes('id="transcript"'), path + ' transcript')
  assert.equal(html.match(/<time>/g)?.length,t.segments.length + e.chapters.length,path+' rendered timestamps')
  assert.equal(html.match(/class="passage" id="passage-\d+"/g)?.length,t.segments.length,path+' transcript paragraphs')
  assert(html.includes('href="#more-episodes"') && html.includes('id="correction-email"'))
  let last = 0, count = 0
  for (const [time, text] of t.segments) {
    assert(time >= last && time - last <= 90 && time <= t.end && text.trim(),path+' transcript gap near '+last)
    count += text.trim().split(/\s+/).length
    last = time
  }
  assert(t.end - last <= 90 && count > e.seconds, path+' short transcript')
  if (t.source === 'audio') fromAudio++
  words += count
  seconds += e.seconds
}
console.log('Verified', paths.length, 'pages,', catalog.length, 'episodes with unique Apple, Spotify, YouTube and audio links.')
console.log({ chapters, fromAudio, fromVideo: catalog.length - fromAudio, words, hours: (seconds/3600).toFixed(1) })

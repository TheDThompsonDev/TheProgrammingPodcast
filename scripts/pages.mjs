import { readFileSync, existsSync } from 'node:fs'
import { audienceBreakdown } from '../src/audience.ts'
import { listenerScore, totalRatings } from '../src/ratings.ts'
import { guestPrint } from '../src/prints.ts'

const esc = x => String(x).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
const icon = name => `<i data-lucide="${name}"></i>`
const url = n => '/episodes/' + n + '/'
const read = file => JSON.parse(readFileSync(file, 'utf8'))
const day = date => new Date(date + 'T12:00Z').toLocaleDateString('en-US', { month:'short', day:'numeric', year:'numeric', timeZone:'UTC' })
const duration = seconds => (seconds >= 3600 ? Math.floor(seconds / 3600) + ' hr ' : '') + Math.floor(seconds % 3600 / 60) + ' min'
const clock = seconds => [Math.floor(seconds/3600), Math.floor(seconds/60)%60, Math.floor(seconds%60)]
  .slice(seconds >= 3600 ? 0 : 1).map((n,i)=>i ? String(n).padStart(2,'0') : n).join(':')
const external = (href, label) => /^https?:\/\//.test(href)
  ? `<a target="_blank" rel="noopener" href="${esc(href)}">${esc(label)} ${icon('arrow-up-right')}</a>` : ''
const jsonld = object => '<script type="application/ld+json">' + JSON.stringify(object).replaceAll('<','\\u003c') + '</script>'
const show = 'The Programming Podcast'
const email = 'dannyandleonspodcast@gmail.com'

function summary(e) {
  const line = e.notes.find(t => t.length > 55 && !/https?:|\d+:\d\d|^.{0,15}sponsor|📧/i.test(t)) || e.notes[0] || e.title
  const clean = line.replace(/^qIn /,'In ').replaceAll('**','')
  if (clean.length <= 265) return clean
  return clean.match(/^.{55,264}[.!?](?=\s)/)?.[0] || clean.slice(0,260).replace(/\s+\S*$/, '') + '…'
}
function linkedNote(line) {
  return line.split(/(https?:\/\/[^\s<>]+)/g).map((t,i) => {
    if (i % 2 === 0) return esc(t)
    const href = t.replace(/[.,);]+$/,'')
    return `<a href="${esc(href)}" rel="noopener" target="_blank">${esc(href)}</a>${esc(t.slice(href.length))}`
  }).join('')
}

function displayNotes(e) {
  if (!e.chapters.length) return e.notes
  return e.notes.flatMap(line => {
    if (/^[^\p{L}\d]*(?:(?:video|youtube|chapter) )?(?:chapters|time ?stamps)(?:\s*[&/]\s*(?:chapters|timestamps)| \(YouTube\))?:?$/iu.test(line)) return []
    const time = /^(?:Chapters:\s*)?(?:⏱️?\s*)?\(?(?:\d:)?\d{1,2}:\d\d\)?\s*[–—-]?\s*/i
    if (!time.test(line)) return [line]
    if (e.chapters.some(([,label])=>line.includes(label))) return []
    // Retain topics even when the supplied time falls outside the recording.
    return [line.replace(time,'')]
  })
}
function card(e) {
  const tags = e.people.flatMap(g => [g.alias, g.role, g.credit]).join(' ')
  return `<a class="episode-card" href="${url(e.number)}" data-number="${e.number}" data-year="${e.date.slice(0,4)}" data-search="${esc(e.original + ' ' + tags)}">
    <div class="thumb"><img loading="lazy" width="640" height="360" alt="" src="/episodes/${e.number}.jpg">
      <span>${duration(e.seconds)}</span></div>
    <div class="card-copy"><div class="tag">Episode ${e.number} · ${day(e.date)}</div>
    <h2>${esc(e.title)}</h2>${e.names ? `<p>${esc(e.names)}</p>` : ''}</div></a>`
}

function guestDirectory(guests, home, art) {
  const cards = guests.map((guest,index) => `
    <a class="lineup-card guest" id="guest-${guest.photo}" href="${url(guest.episode)}"
      data-alias="${esc(guest.alias || '')}" aria-description="Open episode ${guest.episode}">
      ${guestPrint(guest,index)}
    </a>`).join('')
  // Reuse the homepage stage and invitation, including its brush and dot patterns.
  const stageArt = art.match(/<defs id="stage-art">[\s\S]*?<\/defs>/)[0]
  const stage = home.match(/<div class="guest-stage">[\s\S]*?<\/button>\s*<\/div>\s*<\/div>/)[0]
    .replace('<button class="lineup-card guest-invite" data-contact>', () =>
      cards + '<a class="lineup-card guest-invite" href="/#be-a-guest">')
    .replace('</button>', '</a>')
  return `<main id="main" class="directory">
    <section id="guests" aria-labelledby="guest-title">
      <svg width="0" height="0" aria-hidden="true" style="position:absolute">${stageArt}</svg>
      <div class="wrap">
        <div class="directory-head">
          <h1 id="guest-title">The guest <em>lineup</em></h1>
          <label>${icon('search')}<input type="search" id="guest-query" placeholder="Search guests or companies" aria-label="Search guests or companies"></label>
        </div>
        <div class="directory-results" hidden>
          <span role="status"></span>
          <button type="button">Clear search</button>
        </div>
        ${stage}
      </div>
    </section>
  </main>`
}

function archive(list) {
  const years = [...new Set(list.map(e=>e.date.slice(0,4)))]
  return `<main class="wrap library" id="main">
    <div class="library-head"><h1>Episode <em>archive</em></h1>
      <a class="more" href="https://anchor.fm/s/fd45682c/podcast/rss">${icon('rss')} RSS feed</a></div>
    <div class="filters">
      <label>${icon('search')}<input type="search" aria-label="Search episodes or guests" placeholder="Search episodes or guests" id="query"></label>
      <select aria-label="Filter by year" id="year"><option value="">All years</option>${years.map(y=>`<option>${y}</option>`).join('')}</select>
      <select aria-label="Sort episodes" id="sort"><option value="new">Newest first</option><option value="old">Oldest first</option></select>
    </div>
    <div class="search-options">
      <p class="tag" id="matches" aria-live="polite">${list.length} episodes</p>
      <label><input id="spoken" type="checkbox">Search transcripts</label>
    </div>
    <div id="cards">${list.map(card).join('')}</div>
    <button id="clear" class="pill stroke" hidden>Clear filters</button>
  </main>`
}

function readTranscript(e) {
  const file = 'content/transcripts/' + e.number + '.json'
  const data = existsSync(file) ? read(file) : null
  if (data && data.video !== e.id) throw Error('Mismatched transcript for ' + e.number)
  return data
}

function detail(e, list) {
  const youtube = 'https://www.youtube.com/watch?v=' + e.id
  const transcript = readTranscript(e)
  const audio = transcript?.source === 'audio'
  const jump = (time, text, type, id) => {
    const href = type === 'audio' ? esc(e.audio)+'#t='+time : youtube+'&amp;t='+Math.floor(time)+'s'
    const link = `href="${href}" data-${type}="${time}"`
    const timestamp = `<time>${clock(time)}</time>`
    if (!id) return `<a ${link}>${timestamp}<span>${esc(text)}</span></a>`
    return `<div class="passage" id="${id}">
      <a ${link} aria-label="${clock(time)}, play ${type} from here">${timestamp}</a>
      <p>${esc(text)}</p>
    </div>`
  }
  const platform = `<div class="listen-links">${external(e.spotify,'Spotify')}${external(e.apple,'Apple Podcasts')}${external(youtube,'YouTube')}</div>`
  const related = list.filter(x => x.number !== e.number && x.people.some(p => e.people.includes(p)))
  const index = list.indexOf(e)
  const neighbors = [...new Set([...related, list[index+1], list[index-1],list[index+2],list[index-2],list[index+3]])].filter(Boolean).slice(0,3)
  const notes = displayNotes(e)
  const extras = e.links.filter(link => !notes.some(n=>n.includes(link)))
  const about = summary(e)
  return `<main id="main" class="episode-page">
    <div class="wrap">
      <a class="more back" href="/episodes/">${icon('arrow-left')} All episodes</a>
      <div class="episode-top">
        <div><div class="tag">Episode ${e.number} · ${day(e.date)} · ${duration(e.seconds)}</div>
          <h1>${esc(e.title)}</h1>
          ${e.names ? `<p class="byline">With ${esc(e.names)}</p>` : ''}
          <p class="summary">${esc(about)}</p>
        </div>
        <div class="media">
          <div id="watch" data-id="${e.id}"><a href="${youtube}" data-video="0" aria-label="Watch episode ${e.number}"><img src="/episodes/${e.number}.jpg" alt=""><span>${icon('play')}</span></a></div>
          <button class="more" id="return-to-source" hidden></button>
          <span role="status" id="playback-status"></span>
          ${platform}
          <audio controls preload="none" src="${esc(e.audio)}" aria-label="Listen to episode ${e.number}"></audio>
        </div>
      </div>
      <div class="guide">
        <a href="#notes">Show notes</a>${e.chapters.length ? '<a href="#chapters">Chapters</a>':''}
        ${transcript ? '<a href="#transcript">Transcript</a>':''}
        <button class="more" id="copy-link">${icon('link')} <span>Copy link</span></button>
      </div>
      <div class="notes-grid">
        <section id="notes"><h2>Show <em>notes</em></h2>
          ${e.people.map(g=>`<a class="person" href="/guests/#guest-${g.photo}"><strong>${esc(g.name)}</strong> · ${esc(g.role)}</a>`).join('')}
          <details class="show-copy" open><summary>Episode description &amp; resources</summary>
            <div>${notes.map(line=>'<p>'+linkedNote(line)+'</p>').join('')}
            ${extras.map(link=>'<p>'+external(link,link)+'</p>').join('')}</div>
          </details>
        </section>
        ${e.chapters.length ? `<section id="chapters"><h2>Chapters</h2><div class="markers">${e.chapters.map(([t,label])=>jump(t,label,'video')).join('')}</div></section>`:''}
      </div>
    </div>
    ${transcript ? `<section id="transcript"><div class="wrap">
      <h2>Full <em>transcript</em></h2>
      <p>${transcript.generated ? 'Automatically transcribed. Names and technical terms may contain errors. ' : ''}Select a timestamp to play the ${audio?'audio. Ad breaks may shift the timing.':'video.'}</p>
      <details class="correction">
        <summary>Report a transcript error</summary>
        <label>Timestamp <select id="correction-time">
          ${transcript.segments.map(([t])=>`<option value="passage-${Math.floor(t)}">${clock(t)}</option>`).join('')}
        </select></label>
        <a id="correction-email" href="mailto:${email}?subject=Transcript%20correction%20for%20episode%20${e.number}">Email Danny and Leon</a>
      </details>
      <div class="transcript-tools">
        <label class="find">${icon('search')}<input id="find" type="search" aria-label="Search this transcript" placeholder="Search this transcript"></label>
        <a class="more" href="#main">Back to episode ↑</a>
        <span aria-live="polite" id="hits"></span>
      </div>
      <a class="skip-passages" href="#more-episodes">Skip transcript and go to more episodes</a>
      <div class="passages">${transcript.segments.map(([t,text])=>jump(t,text,audio?'audio':'video','passage-'+Math.floor(t))).join('')}</div>
    </div></section>` : ''}
    <section class="wrap recommendations" id="more-episodes" tabindex="-1"><h2>More <em>episodes</em></h2><div class="more-cards">${neighbors.map(card).join('')}</div></section>
  </main>`
}

function audience(home) {
  const youtube = home.match(/<div class="numbers wrap">([\s\S]*?)<\/div>/)[1]
    .match(/<a href="https:\/\/www\.youtube\.com\/[^"]+"[^>]*>.*?<\/a>/g).join('')
  return `<div class="stat-band"><div class="numbers wrap">
    <a href="#ratings"><b>${totalRatings.toLocaleString('en-US')}</b>Spotify + Apple US ratings</a>
    <a href="#ratings"><b>${listenerScore}<span>/5</span></b>Average listener rating</a>
    ${youtube}
  </div></div>
  <section class="wrap audience" id="ratings" aria-label="Podcast audience and ratings">
    ${audienceBreakdown()}
  </section>`
}

function sponsor(home, art, list) {
  const samples = [[65,'Auth0',659], [81,'GitKraken',651], [78,'Level Up Financial Planning',585]]
  const mail = 'mailto:' + email + '?subject=' + encodeURIComponent('Sponsoring The Programming Podcast') +
    '&amp;body=' + encodeURIComponent('Hi Danny and Leon,\n\nWe’d like to discuss a sponsorship.\n\nCompany and product link\n\nWho we want to reach\n\nCampaign goals and timing\n\nCould you share availability and rates?')
  return `<main id="main" class="partner">
    <section class="wrap pitch">
      <div>
        <div class="tag">Sponsor The Programming Podcast</div>
        <h1>Reach <em>developers.</em></h1>
        <p>Danny Thompson and Leon Noel talk to engineers about what they’re building and the tools they use. Sponsor an episode to put your product in that conversation.</p>
        <a href="${mail}" class="pill primary">Request rates &amp; availability ${icon('arrow-up-right')}</a>
      </div>
      <div class="sponsor-art">${art}</div>
    </section>
    ${audience(home)}
    <div class="wrap">
      <section class="sponsor-copy">
        <div><h2>Who we <em>reach</em></h2>
          <p>Our show is for developers learning their first framework, senior engineers evaluating tools, and team leads deciding how to ship software.</p>
          <p>We’ve talked about mobile development with Expo co-founder James Ide, AI with Google DeepMind’s Logan Kilpatrick, and security with Okta’s Monica Bajaj.</p>
          <a class="more" href="/episodes/">Explore the archive ${icon('arrow-right')}</a>
        </div>
        <div><h2>Past <em>sponsors</em></h2>
          <p>Play a sponsor read from the show.</p>
          ${samples.map(([n,name,start])=>{
            const {id} = list.find(e=>e.number===n)
            return `<a href="https://www.youtube.com/watch?v=${id}&amp;t=${start}s" data-sample="${id}" data-start="${start}" data-number="${n}" class="partner-example">${icon('circle-play')}<strong>${name}</strong><span class="tag">Ep. ${n}</span></a>`
          }).join('')}
          <div id="sample" hidden><div class="sample-video"></div><a class="more">Full episode ${icon('arrow-right')}</a></div>
        </div>
      </section>
    </div>
    <section class="contact-band"><div class="wrap">
      <h2>What are you <em>launching?</em></h2>
      <p>Tell us about your product, the developers you want to reach, and your launch window. We can discuss a host read, a product walkthrough, or a series of episodes.</p>
      <a class="pill light" href="${mail}">Email Danny &amp; Leon ${icon('arrow-up-right')}</a>
      <button class="more" id="copy-email">${icon('copy')} <span>${email}</span></button>
    </div></section>
  </main>`
}

export function makeSite({ site, shareImage, shell, episodes, guests, home, art }) {
  const list = episodes.map(row => {
    const meta = read('content/episodes/' + row.number + '.json')
    const people = guests.filter(g=>g.episode===row.number || g.also?.includes(row.number))
    return { ...meta, original:meta.title, ...row, people, names:people.map(g=>g.name).join(', ') }
  })
  const header = home.match(/<a class="skip"[\s\S]*?<\/header>/)[0]
    .replaceAll('href="#','href="/#').replace('href="/#main"', 'href="#main"')
    .replace('href="/#top"', 'href="/"')
    .replace('<button class="pill dark" data-contact>', '<a class="pill dark" href="/#be-a-guest">')
    .replace('</button>', '</a>')
  const footer = home.match(/<footer[\s\S]*?<\/footer>/)[0].replace('href="#top"', 'href="/"')
  const pages = ['/guests/', '/episodes/', '/sponsors/', ...list.map(e=>url(e.number))]
  const render = path => {
    if(path === '/transcript-search.json') return {type:'application/json',html:JSON.stringify(
      Object.fromEntries(list.map(e=>[e.number,readTranscript(e)?.segments ?? []])))}
    if(path === '/robots.txt') return {type:'text/plain',html:'User-agent: *\nAllow: /\nSitemap: '+site+'/sitemap.xml\n'}
    if(path === '/sitemap.xml') return {type:'application/xml',html:
      '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' +
      ['/',...pages].map(link=>'<url><loc>'+esc(site+link)+'</loc></url>').join('\n')+'\n</urlset>'}
    const e = list.find(x=>url(x.number)===path)
    if (!pages.includes(path)) return null
    const isSponsor = path === '/sponsors/'
    const isGuests = path === '/guests/'
    const title = (e ? e.title : isGuests ? 'Guest lineup' : isSponsor ? 'Sponsor the show' : 'Episode archive') + ' | ' + show
    const description = e ? (e.names ? e.names + ' · ' : '') + summary(e) : isGuests
      ? 'Meet the founders, engineers and educators who joined Danny Thompson and Leon Noel on The Programming Podcast. Find each guest’s episode, video and transcript.'
      : isSponsor
      ? 'Reach software developers with Danny Thompson and Leon Noel. Explore past sponsors and request advertising rates and availability.'
      : 'Browse every episode of The Programming Podcast by topic, guest or year. Find videos, audio, transcripts, show notes and chapter links.'
    const image = e ? site + '/episodes/' + e.number + '.jpg' : shareImage
    const canonical = site + path
    const schema = { '@context':'https://schema.org', name:e?.title ?? title, url:canonical, description, image }
    if(e) Object.assign(schema, {
      '@type':'PodcastEpisode', episodeNumber:e.number, datePublished:e.date, duration:'PT'+e.seconds+'S',
      partOfSeries:{'@type':'PodcastSeries',name:show,url:site+'/'},
      associatedMedia:{'@type':'AudioObject',contentUrl:e.audio,encodingFormat:'audio/mpeg'},
      sameAs:[e.spotify,e.apple,'https://www.youtube.com/watch?v='+e.id],
      contributor:e.people.map(g=>({'@type':'Person',name:g.name}))
    })
    else if(isGuests) Object.assign(schema,{'@type':'CollectionPage',mainEntity:{'@type':'ItemList',
      itemListElement:guests.map((g,i)=>({'@type':'ListItem',position:i+1,item:{
        '@type':'Person', name:g.name, description:g.role, url:canonical+'#guest-'+g.photo
      }}))}})
    else if(!isSponsor) Object.assign(schema,{'@type':'CollectionPage',mainEntity:{'@type':'ItemList',
      itemListElement:list.map((x,i)=>({'@type':'ListItem',position:i+1,name:x.title,url:site+url(x.number)}))}})
    else schema['@type']='WebPage'
    const metadata = `<title>${esc(title)}</title>
      <link rel="canonical" href="${esc(canonical)}">
      <link rel="alternate" type="application/rss+xml" title="${show}" href="https://anchor.fm/s/fd45682c/podcast/rss">
      <meta name="description" content="${esc(description)}">
      <meta property="og:title" content="${esc(title)}">
      <meta property="og:description" content="${esc(description)}">
      <meta property="og:image" content="${esc(image)}">
      ${e ? '' : `<meta property="og:image:width" content="1200">
      <meta property="og:image:height" content="630">
      <meta property="og:image:alt" content="The Programming Podcast with Danny Thompson and Leon Noel">
      <meta name="twitter:image:alt" content="The Programming Podcast with Danny Thompson and Leon Noel">`}
      <meta property="og:url" content="${esc(canonical)}">
      <meta property="og:type" content="website">
      <meta name="twitter:card" content="summary_large_image">
      <meta name="twitter:image" content="${esc(image)}">
      ${jsonld(schema)}`
    const content = e ? detail(e,list) : isGuests ? guestDirectory(guests,home,art) : isSponsor ? sponsor(home,art,list) : archive(list)
    const active = e ? '/episodes/' : path
    const masthead = header.replace('href="'+active+'"','aria-current="page" href="'+active+'"')
    return {type:'text/html', html:shell.replace('<!--metadata-->',()=>metadata)
      .replace('<!--content-->',()=>masthead + content + footer)}
  }
  render.paths = [...pages,'/sitemap.xml','/robots.txt','/transcript-search.json']
  return render
}

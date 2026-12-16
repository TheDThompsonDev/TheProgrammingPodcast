import { setupNavigation } from './navigation'
import { ArrowRight, ArrowUpRight, ChevronDown, CirclePlay, Copy, Headphones, Link, Menu, Mic, Play, Star, Users, X, createIcons } from 'lucide'
import { guestPrint } from './prints'
import { chapters, clips, episodes, features, guests, type Episode } from './data'
import art from './art.svg?raw'
import { totalRatings, listenerScore } from './ratings'
import { audienceBreakdown } from './audience'

const select = <T extends HTMLElement = HTMLElement>(selector: string) => document.querySelector<T>(selector)!
const play = '<span class="play"><i data-lucide="play"></i></span>'

select('#art').innerHTML = art
select('.wave').innerHTML = [10,18,12,32,52,33,18,26,52,72,42,23,13,24,33,17,35,56,80,43,23,14,16,26,12,21,34,53,35,21,15,9].map((height, i) =>
  `<i style="height:${height}%;animation-delay:-${(i * .38) % 1.5}s"></i>`).join('')
select('#count').textContent = String(episodes.length)
select('#listener-score').textContent = listenerScore
select('#rating-count').textContent = totalRatings.toLocaleString('en-US')
const audience = select('#ratings')
if (!audience.firstElementChild) audience.innerHTML = audienceBreakdown()
const guestsOn = (number: number) => guests.filter(g => g.episode === number || g.also?.includes(number))
const guestNames = (number: number) => guestsOn(number).map(g => g.name).join(', ')
select('#guest-list').insertAdjacentHTML('afterbegin', guests.map((guest, index) => `
  <button class="lineup-card guest" data-episode="${guest.episode}" aria-description="Watch episode ${guest.episode}">
    ${guestPrint(guest, index)}
  </button>`).join(''))

const escapeTitle = (text: string) => text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;')
const [latest, ...previous] = episodes.map(e => ({ ...e, title: escapeTitle(e.title) }))
select('.latest').dataset.episode = String(latest.number)
const featureNotes: Record<number, string> = {
  [latest.number]: features[latest.number]?.summary,
  85: 'If AI makes it cheaper to write code, why share one codebase across iOS and Android? Expo co-founder and CTO James Ide walks Danny and Leon through the work that starts after the first release.',
}
select('#episode-list').innerHTML = `
  <article class="lead-story">
    <button class="frame" data-episode="${latest.number}" aria-label="Watch ${latest.title}">
      <img src="/episodes/${latest.number}.jpg" loading="lazy" alt="">${play}
    </button>
    <div>
      <span class="tag">Episode ${latest.number}</span>
      <h3><a href="/episodes/${latest.number}/">${latest.title}</a></h3>
      ${featureNotes[latest.number] ? `<p>${escapeTitle(featureNotes[latest.number])}</p>` : ''}
      <button class="pill primary" data-episode="${latest.number}"><i data-lucide="play"></i> Watch episode</button>
    </div>
  </article>
  <div class="recent">${previous.slice(0, 2).map(({ number, title }) => `
    <a href="/episodes/${number}/">
      <span class="frame"><img src="/episodes/${number}.jpg" alt="" loading="lazy"></span>
      <span><span class="tag">Episode ${number}</span><strong>${title}</strong></span>
      <i data-lucide="arrow-up-right"></i>
    </a>`).join('')}
  </div>`

const clipImage = (n: number) => '/episodes/' + (features[n] ? n : 'clip' + n) + '.jpg'
const clipLabel = (n: number) => escapeTitle(guestNames(n) || 'Episode ' + n)
select('.stamp').dataset.episode = String(clips[0].episode)
const sample = select('#contact .sample')
sample.dataset.clip = String(clips.findIndex(clip => clip.episode === Number(sample.dataset.episode)))
select('#clip-list').innerHTML = clips.slice(0, 3).map(({ episode, title, start, end }, index) => {
  const seconds = end - start
  const time = Math.floor(seconds / 60) + ':' + String(seconds % 60).padStart(2, '0')
  return `
    <button class="tile" data-episode="${episode}" data-clip="${index}">
      <span class="frame"><img src="${clipImage(episode)}" alt="" loading="lazy">${play}<span class="time">${time}</span></span>
      <span class="tag">${clipLabel(episode)}</span><strong>${escapeTitle(title)}</strong>
    </button>`
}).join('')

select('#playlist').innerHTML = clips.slice(0, 3).map(({ episode, start, end }, index) => {
  const seconds = end - start
  return `<button data-episode="${episode}" data-clip="${index}">
    <img src="${clipImage(episode)}" alt="">
    <span>${clipLabel(episode)}<small>${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}</small></span>
  </button>`
}).join('')
createIcons({ icons: { ArrowRight, ArrowUpRight, ChevronDown, CirclePlay, Copy, Headphones, Link, Menu, Mic, Play, Star, Users, X } })

setupNavigation()

// At increased letter spacing, fit the show name without splitting a word.
const headline = select('#headline')
const titleLine = select('.title-line')
new ResizeObserver(() => {
  headline.style.removeProperty('font-size')
  const content = document.createRange()
  content.selectNodeContents(titleLine)
  if (content.getClientRects().length > 1) {
    titleLine.style.whiteSpace = 'nowrap'
    const scale = titleLine.clientWidth / titleLine.scrollWidth
    headline.style.fontSize = parseFloat(getComputedStyle(headline).fontSize) * scale * .99 + 'px'
    titleLine.style.removeProperty('white-space')
  }
}).observe(select('.intro'))

const logos = select('.company-logos')
logos.addEventListener('keydown', event => {
  if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return
  const button = (event.target as Element).closest('button')
  if (!button) return
  const next = event.key === 'ArrowRight' ? button.nextElementSibling : button.previousElementSibling
  if (next instanceof HTMLButtonElement) {
    event.preventDefault()
    next.focus()
  }
})

for (const dialog of document.querySelectorAll('dialog')) {
  dialog.querySelector<HTMLButtonElement>('.close')!.onclick = () => dialog.close()
  dialog.addEventListener('click', event => {
    if (event.target !== dialog) return
    const rect = dialog.getBoundingClientRect()
    if (event.clientX < rect.left || event.clientX > rect.right ||
        event.clientY < rect.top || event.clientY > rect.bottom) dialog.close()
  })
}

const contact = select<HTMLDialogElement>('#contact')
const copyStatus = select('#contact [role="status"]')
function showInvitation() {
  copyStatus.textContent = ''
  contact.showModal()
}
document.querySelectorAll<HTMLButtonElement>('[data-contact]').forEach(button => {
  button.onclick = () => {
    history.replaceState(null, '', '#be-a-guest')
    showInvitation()
  }
})
contact.onclose = () => {
  if (location.hash === '#be-a-guest') history.replaceState(null, '', location.pathname + location.search)
}
select('.copy button').onclick = async () => {
  try {
    await navigator.clipboard.writeText(select('.copy span').innerText)
    copyStatus.textContent = 'Email address copied'
  } catch {
    window.getSelection()?.selectAllChildren(select('.copy span'))
    copyStatus.textContent = 'Select Copy to save the email address'
  }
}

const player = select<HTMLDialogElement>('#player')
const shareUrl = select<HTMLInputElement>('#share-url')
const videoHash = /^#(episode|clip)-(\d+)(?:-(\d+))?$/

player.onclose = () => {
  select('#screen').replaceChildren()
  if (videoHash.test(location.hash)) history.replaceState(null, '', location.pathname + location.search)
}
select('#share').onclick = async () => {
  try {
    await navigator.clipboard.writeText(shareUrl.value)
    select('#share span').textContent = 'Link copied'
  } catch {
    shareUrl.hidden = false
    shareUrl.select()
  }
}

function showVideo(episode: Episode, clip?: typeof clips[number], position = 0, autoplay = true) {
  select<HTMLAnchorElement>('#details').href = `/episodes/${episode.number}/`
  const start = clip?.start ?? position
  const title = clip?.title ?? episode.title
  const frame = document.createElement('iframe')
  frame.title = title
  frame.allow = 'autoplay; encrypted-media; picture-in-picture; fullscreen'
  frame.referrerPolicy = 'strict-origin-when-cross-origin'
  frame.src = `https://www.youtube-nocookie.com/embed/${episode.id}?autoplay=${Number(autoplay)}&rel=0&start=${start}` +
    (clip ? `&end=${clip.end}` : '')
  select('#screen').replaceChildren(frame)
  const names = guestNames(episode.number)
  select('#video-meta').textContent = (clip ? 'Clip from episode ' : 'Episode ') + episode.number +
    (names ? ' · ' + names : '')
  select('#video-title').textContent = title
  select('#highlights').hidden = !clip
  if (clip) {
    const index = clips.indexOf(clip)
    select('#playlist').hidden = index >= 3
    select('#clip-count').textContent = index < 3 ? `${index + 1} / 3` : 'Earlier highlight'
    select('#playlist').querySelectorAll('button').forEach((button, i) => {
      button.setAttribute('aria-current', String(i === index))
    })
  }
  select<HTMLAnchorElement>('#player .video-actions a').href = `https://www.youtube.com/watch?v=${episode.id}` +
    (start ? `&t=${start}s` : '')
  select('#chapters').innerHTML = clip
    ? `<button data-episode="${episode.number}">Watch the full conversation →</button>`
    : (chapters[episode.number] ?? features[episode.number]?.chapters ?? []).map(([timestamp, label]) => {
        const [minutes, seconds] = timestamp.split(':').map(Number)
        const offset = 60 * minutes + seconds
        return `<button data-episode="${episode.number}" data-start="${offset}" aria-pressed="${start === offset}">
          <span>${escapeTitle(timestamp)}</span>${escapeTitle(label)}
        </button>`
      }).join('')
  select('#other-visits').innerHTML = guestsOn(episode.number).flatMap(guest =>
    [guest.episode, ...(guest.also ?? [])].filter(n => n !== episode.number).map(n =>
      `<button class="more" data-episode="${n}">More with ${escapeTitle(guest.name)} · Episode ${n} →</button>`
    )
  ).join('')
  const url = new URL(location.href)
  url.hash = `${clip ? 'clip' : 'episode'}-${episode.number}${start ? '-' + start : ''}`
  shareUrl.hidden = true
  shareUrl.value = url.href
  select('#share span').textContent = 'Copy link'
  if (player.open && videoHash.test(location.hash)) history.replaceState(null, '', url)
  if (!player.open) player.showModal()
  else frame.focus({ preventScroll: true })
  player.scrollTop = 0
}
document.addEventListener('click', event => {
  const button = (event.target as Element).closest<HTMLElement>('[data-episode]')
  if (!button) return
  const episode = episodes.find(e => e.number === Number(button.dataset.episode))
  if (episode) showVideo(episode, clips[Number(button.dataset.clip)], Number(button.dataset.start ?? 0))
})

function syncOutreachLink() {
  const match = location.hash.match(videoHash)
  if (location.hash === '#be-a-guest') showInvitation()
  else contact.close()
  if (!match) return player.close()
  const episode = episodes.find(e => e.number === Number(match[2]))
  if (!episode) return
  const start = Number(match[3] ?? 0)
  const clip = clips.find(c => c.episode === episode.number && c.start === start)
  showVideo(episode, match[1] === 'clip' ? clip : undefined, start, false)
}
window.addEventListener('hashchange', syncOutreachLink)
syncOutreachLink()

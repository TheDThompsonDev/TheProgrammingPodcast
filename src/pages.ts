import { ArrowLeft, ArrowRight, ArrowUpRight, CirclePlay, Copy, Link, Menu, Play, Rss, Search, Star, X, createIcons } from 'lucide'

createIcons({icons:{ ArrowLeft, ArrowRight, ArrowUpRight, CirclePlay, Copy, Link, Menu, Play, Rss, Search, Star, X }})
const get = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T
const menu = document.querySelector<HTMLButtonElement>('.menu')!
function toggle(open: boolean) {
  get('navigation').classList.toggle('open',open)
  menu.setAttribute('aria-expanded', String(open))
}
menu.onclick = () => toggle(menu.getAttribute('aria-expanded') !== 'true')
document.addEventListener('click', event => {
  if (!menu.contains(event.target as Node)) toggle(false)
})
document.addEventListener('keydown', event => {
  if (event.key === 'Escape' && menu.getAttribute('aria-expanded') === 'true') {
    toggle(false)
    menu.focus()
  }
})

if (get('guest-query')) {
  const search = get<HTMLInputElement>('guest-query')
  const gallery = get('guest-list')
  const guests = [...gallery.querySelectorAll<HTMLAnchorElement>('.guest')]
  const invite = gallery.querySelector('.guest-invite')!
  const results = document.querySelector<HTMLElement>('.directory-results')!
  const normalize = (value: string) => value.toLowerCase().replace(/[.\u2019']/g, '').trim()
  const terms = guests.map(guest => normalize(guest.textContent + ' ' + guest.dataset.alias))
  search.value = new URLSearchParams(location.search).get('q') || ''
  function filterGuests() {
    const query = search.value.trim()
    const words = normalize(query).split(/\s+/)
    const matches = guests.filter((_,i) => words.every(word => terms[i].includes(word)))
    gallery.replaceChildren(...matches)
    if (!query) gallery.append(invite)
    results.hidden = !query
    results.querySelector('span')!.textContent = matches.length
      ? matches.length + (matches.length === 1 ? ' guest' : ' guests')
      : 'No guests found'
    const url = new URL(location.href)
    if (query) url.searchParams.set('q',query)
    else url.searchParams.delete('q')
    url.hash = ''
    history.replaceState(null,'',url)
  }
  search.oninput = filterGuests
  results.querySelector('button')!.onclick = () => {
    search.value = ''
    filterGuests()
    search.focus()
  }
  if (search.value) filterGuests()
}

if (get('cards')) {
  const cards = [...get('cards').querySelectorAll<HTMLAnchorElement>('a')]
  const input = get<HTMLInputElement>('query')
  const spoken = get<HTMLInputElement>('spoken')
  const normalPlaceholder = input.placeholder
  const searchText = cards.map(card => (card.textContent + ' ' + card.dataset.search).toLowerCase())
  let index: Record<string,[number,string][]> | undefined
  let loading = false
  const year = get<HTMLSelectElement>('year')
  const sort = get<HTMLSelectElement>('sort')
  const params = new URLSearchParams(location.search)
  input.value = params.get('q') || ''
  spoken.checked = params.get('transcripts') === '1'
  if (params.has('year')) year.value = params.get('year')!
  if (params.get('sort') === 'old') sort.value = 'old'
  async function loadTranscripts() {
    loading = true
    try {
      const res = await fetch('/transcript-search.json')
      if (!res.ok) throw Error()
      index = await res.json()
      filter()
    } catch {
      spoken.checked = false
      filter()
      get('matches').textContent = 'Transcripts unavailable. Showing episode matches.'
    } finally {
      loading = false
    }
  }
  function filter() {
    let count = 0
    const query = input.value.toLowerCase().trim()
    const terms = query.split(/\s+/)
    const fullText = spoken.checked && !!query
    const waiting = fullText && !index
    input.placeholder = spoken.checked ? 'Find a word or phrase' : normalPlaceholder
    if (waiting && !loading) void loadTranscripts()
    for (const [i,card] of cards.entries()) {
      card.querySelector('.excerpt')?.remove()
      if (card.hash) card.setAttribute('href',card.pathname)
      card.hidden = !!year.value && card.dataset.year !== year.value
      if (card.hidden) continue
      if (fullText && index) {
        const hit = index[card.dataset.number!]?.find(([,text])=>text.toLowerCase().includes(query))
        if (!hit) { card.hidden = true; continue }
        const [start,text] = hit
        const offset = text.toLowerCase().indexOf(query)
        const end = offset + query.length
        const snippet = document.createElement('p')
        snippet.className = 'excerpt'
        const mark = document.createElement('mark')
        mark.textContent = text.slice(offset,end)
        snippet.append(offset > 55 ? '…' + text.slice(offset-55,offset) : text.slice(0,offset),
          mark, text.slice(end,end+75) + (text.length > end+75 ? '…' : ''))
        card.querySelector('.card-copy')!.append(snippet)
        card.hash = 'passage-' + Math.floor(start)
      } else card.hidden = !terms.every(term=>searchText[i].includes(term))
      if (!card.hidden) count++
    }
    get('matches').textContent = waiting ? 'Searching transcripts…' : count ? count + (count === 1 ? ' episode' : ' episodes') : 'No matches. Try another search.'
    get('clear').hidden = waiting || count !== 0
    const url = new URL(location.href)
    for (const [key,value] of Object.entries({ q:input.value, year:year.value, sort:sort.value === 'old' ? 'old' : '', transcripts: spoken.checked ? '1' : '' })) {
      if (value) url.searchParams.set(key,value)
      else url.searchParams.delete(key)
    }
    history.replaceState(null,'',url)
  }
  sort.onchange = () => {
    get('cards').replaceChildren(...(sort.value === 'old' ? [...cards].reverse() : cards))
    filter()
  }
  get('clear').onclick = () => { input.value = year.value = ''; spoken.checked = false; filter(); input.focus() }
  spoken.onchange = () => { filter(); input.focus() }
  input.oninput = year.onchange = filter
  if (sort.value === 'old') get('cards').replaceChildren(...[...cards].reverse())
  filter()
}

function playVideo(container: Element, id: string, start: number, title: string) {
  const frame = document.createElement('iframe')
  frame.title = title
  frame.src = 'https://www.youtube-nocookie.com/embed/' + id + '?autoplay=1&rel=0&start=' + Math.floor(start)
  frame.allow = 'autoplay; encrypted-media; picture-in-picture; fullscreen'
  frame.allowFullscreen = true
  container.replaceChildren(frame)
  container.scrollIntoView({block:'nearest'})
}

for (const link of document.querySelectorAll<HTMLAnchorElement>('[data-sample]')) {
  link.onclick = event => {
    if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return
    event.preventDefault()
    const panel = get('sample')
    const wasOpen = link.hasAttribute('aria-current')
    document.querySelector('.partner-example[aria-current]')?.removeAttribute('aria-current')
    panel.hidden = wasOpen
    if (wasOpen) {
      panel.querySelector('iframe')?.remove()
      return
    }
    link.setAttribute('aria-current', 'true')
    panel.querySelector('a')!.href = '/episodes/' + link.dataset.number + '/'
    playVideo(panel.firstElementChild!,link.dataset.sample!,Number(link.dataset.start),link.innerText)
  }
}

if (get('watch')) {
  const video = get('watch')
  const cover = video.innerHTML
  const audio = document.querySelector('audio')!
  audio.onplay = () => { if (video.querySelector('iframe')) video.innerHTML = cover }
  document.addEventListener('click', event => {
    const link = (event.target as Element).closest<HTMLAnchorElement>('[data-video],[data-audio]')
    if (!link || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return
    event.preventDefault()
    if (link.dataset.audio) {
      audio.currentTime = Number(link.dataset.audio)
      audio.play().catch(()=>{ audio.focus() })
      audio.scrollIntoView({block:'center'})
    } else {
      audio.pause()
      playVideo(video,video.dataset.id!,Number(link.dataset.video),document.querySelector('h1')!.innerText)
    }
  })
}
if (get('find')) {
  const find = get<HTMLInputElement>('find')
  const rows = [...document.querySelectorAll<HTMLElement>('.passages a')].map(row => {
    const span = row.querySelector('span')!
    return {row, span, text:span.textContent!}
  })
  find.oninput = () => {
    let count = 0
    const term = find.value.trim().toLowerCase()
    for (const { row,span,text } of rows) {
      const offset = text.toLowerCase().indexOf(term)
      row.hidden = offset < 0
      if (row.hidden) continue
      count++
      if (!term) span.textContent = text
      else {
        const mark = document.createElement('mark')
        mark.textContent = text.slice(offset, offset + term.length)
        span.replaceChildren(text.slice(0,offset), mark, text.slice(offset + term.length))
      }
    }
    get('hits').textContent = term ? count + (count === 1 ? ' passage' : ' passages') : ''
    if (get('transcript').getBoundingClientRect().top < 0) {
      get('transcript').scrollIntoView({behavior:'instant'})
    }
  }
}

for (const id of ['copy-link','copy-email']) {
  const button = get(id)
  if (!button) continue
  const label = button.querySelector('span')!
  const initial = label.textContent!
  label.setAttribute('aria-live','polite')
  let reset: number
  button.onclick = async () => {
    const value = id === 'copy-email' ? initial : location.origin + location.pathname
    try {
      await navigator.clipboard.writeText(value)
      label.textContent = id === 'copy-email' ? 'Email copied' : 'Link copied'
      clearTimeout(reset)
      reset = window.setTimeout(()=>{ label.textContent = initial },2200)
    } catch {
      window.prompt('Copy this ' + (id === 'copy-email' ? 'email address' : 'link'),value)
    }
  }
}

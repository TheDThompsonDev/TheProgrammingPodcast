import { randomBytes, createHash } from 'node:crypto'
import { get, put } from '@vercel/blob'
import { matches, reader, verify, validCode } from '../scripts/review-links.mjs'

const headers = {
  'cache-control': 'private, no-store', 'referrer-policy': 'no-referrer',
  'x-robots-tag': 'noindex, nofollow', 'x-content-type-options': 'nosniff'
}
const json = (body, status = 200) => Response.json(body, { status, headers })

function page() {
  const nonce = randomBytes(16).toString('base64')
  return new Response(`<!doctype html><html lang="en">
  <meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
  <title>Guest review | The Programming Podcast</title>
  <style nonce="${nonce}">
  *{box-sizing:border-box} body{min-height:100svh;display:grid;place-items:center;margin:0;padding:22px;background:#101113;color:#101113;font:18px/1.5 system-ui,sans-serif}
  main{max-width:490px;width:100%;background:#faf8ef;box-shadow:8px 9px #1c42f6;padding:clamp(24px,6vw,42px);overflow-wrap:anywhere}
  small{font:bold 13px monospace;letter-spacing:.07em;color:#1c42f6}h1{font:900 clamp(30px,7vw,42px)/1.05 system-ui;letter-spacing:-.04em;margin:18px 0}
  button{font:700 17px system-ui;cursor:pointer;border:none;background:#183de7;color:white;border-radius:32px;padding:15px 22px}button:disabled{opacity:.65}
  button:focus-visible{outline:3px solid #101113;outline-offset:4px}
  </style>
  <main><small>THE PROGRAMMING PODCAST</small>
  <section aria-live="polite"><h1>Guest review</h1><p id="message">Checking this link…</p></section>
  <button hidden type="button"></button>
  <noscript>Turn on JavaScript to confirm your decision. Nothing has been changed.</noscript></main>
  <script nonce="${nonce}">
  const token = location.hash.slice(1)
  history.replaceState(null,'',location.pathname)
  window.addEventListener('hashchange', () => {
    if (location.hash) location.reload()
  })
  const title = document.querySelector('h1'), message = document.querySelector('#message'), button = document.querySelector('button')
  async function review(confirm) {
    button.disabled = true
    try {
      const response = await fetch(location.pathname,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({token,confirm})})
      const result = await response.json()
      title.textContent = result.title
      message.textContent = result.message
      button.hidden = !result.button
      button.textContent = result.button || ''
    } catch {
      title.textContent = 'Unable to check this link'
      message.textContent = 'Please reopen the email link to check the status.'
    }
    button.disabled = false
  }
  button.onclick = () => review(true)
  review(false)
  </script></html>`, { headers: { ...headers, 'content-type':'text/html; charset=utf-8',
    'content-security-policy': `default-src 'none'; script-src 'nonce-${nonce}'; style-src 'nonce-${nonce}'; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'` } })
}

async function stored(path) {
  const result = await get(path, { access:'private', useCache:false })
  if (!result) return null
  if (result.statusCode !== 200) throw Error('Storage read failed')
  return new Response(result.stream).json()
}

// Recompute publish.py's version, including the portrait, against main.
// The workflow checks it again at the point of publication.
async function pending(code) {
  const stem = code.slice(0, -13)
  const base = 'https://raw.githubusercontent.com/TheDThompsonDev/TheProgrammingPodcast/main/.github/guest-review/' + stem
  const read = async suffix => {
    const res = await fetch(base + suffix, { signal:AbortSignal.timeout(8000), cache:'no-store' })
    if (res.status === 404) return null
    if (!res.ok) throw Error('Queue unavailable')
    return Buffer.from(await res.arrayBuffer())
  }
  const bytes = await read('.json')
  if (!bytes) return false
  const hash = createHash('sha256').update(bytes.toString().replaceAll('\r\n','\n'))
  const image = await read('.jpg')
  if (image) hash.update(image)
  return stem + '-' + hash.digest('hex').slice(0,12) === code
}

const storage = {
  read: stored, pending,
  async save(path, action) {
    // A single immutable object per card version. Concurrent opposite decisions cannot overwrite it.
    await put(path, JSON.stringify({ action }), { access:'private', contentType:'application/json',
      allowOverwrite:false, addRandomSuffix:false })
  }
}

function receipt(action, demo) {
  const label = action === 'approve' ? 'Approval' : 'Rejection'
  return json({ title: demo ? 'Test complete' : label + ' recorded',
    message: demo ? label + ' worked. This was a test. The guest lineup hasn’t changed.'
      : 'The next publishing run will apply this decision after checking the card version. You can close this tab.' })
}

export async function handle(request, db = storage, key = process.env.GUEST_REVIEW_KEY?.trim()) {
  if (request.method === 'GET' || request.method === 'HEAD') return page()
  if (request.method !== 'POST' || request.headers.get('content-type') !== 'application/json') return json({},405)
  if (Number(request.headers.get('content-length')) > 4096) return json({},413)
  const body = await request.json().catch(() => null)
  if (!body) return json({},400)
  if (body.read) {
    if (!matches(request.headers.get('authorization'), 'Bearer ' + reader(key)) || !validCode.test(body.read)) return json({},403)
    const record = await db.read('decisions/' + body.read + '.json')
    return json({code:body.read, action:record?.action || null})
  }
  const claim = verify(key, body.token)
  if (!claim) return json({title:'Link unavailable', message:'Open the latest review email. This link is invalid or has expired.'},403)
  const {action, name, code, demo, episode} = claim
  const path = (demo ? 'tests/' : 'decisions/') + code + '.json'
  const record = await db.read(path)
  if (record) return receipt(record.action, demo)
  if (!demo && !await db.pending(code)) return json({title:'This card has changed',message:'The draft was updated or reviewed. No action was taken.'},409)
  const verb = action === 'approve' ? 'Approve' : 'Reject'
  if (body.confirm !== true) return json({
    title: (demo ? 'Test · ' : '') + verb + ' ' + name + '?',
    message: 'Episode ' + episode + '. ' + (demo ? 'This test won’t change the lineup.' :
      action === 'approve' ? 'Add this card to the homepage and guest directory.' : 'Remove this draft. The episode will stay published.'),
    button: (demo ? 'Test ' : 'Confirm ') + (action === 'approve' ? 'approval' : 'rejection')
  })
  try { await db.save(path, action) }
  catch (error) {
    const prior = await db.read(path)
    if (prior) return receipt(prior.action, demo)
    throw error
  }
  return receipt(action, demo)
}

export default {
  async fetch(request) {
    try { return await handle(request) }
    catch {
      return json({title:'Review temporarily unavailable',message:'Please reopen the email link to check the status and try again.'},503)
    }
  }
}

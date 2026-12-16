// Local Codex/Gmail outbox. Read the committed queue without checking out a branch
// or loading any program from the remote. Never print this command's output in chat.
import { createHash, randomBytes } from 'node:crypto'
import { execFileSync } from 'node:child_process'
import { existsSync, readFileSync, mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { link, origin, validCode } from './review-links.mjs'

const esc = value => String(value).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
const lifetime = 14 * 86400_000

export function compose({card, code, image, demo = false, sha}, key, now = Date.now()) {
  const { name, episode, role, credit, company } = card
  if (!validCode.test(code) || !Number.isInteger(episode) || !/^[a-f0-9]{40}$/.test(sha)) throw Error('Invalid card')
  const expires = now + lifetime
  const url = action => link(key, {code, action, name, episode, demo, expires})
  const approve = url('approve'), dismiss = url('dismiss')
  const subject = (demo ? '[TEST] ' : '') + 'Guest review · ' + name.replace(/[\r\n]/g,' ') + ' · Ep. ' + episode + ' [' + code.slice(-12) + ']'
  const notice = demo ? 'This is a test. Neither action will change the guest lineup.' :
    'The episode is already published. Only this guest card is waiting for your decision.'
  const expiresOn = new Date(expires).toLocaleDateString('en-US',{dateStyle:'long',timeZone:'America/Chicago'})
  const footer = 'Confirm your choice on the podcast site. No login required. These private links expire ' + expiresOn + '. Please don’t forward this email.'
  const label = demo ? 'TEST PREVIEW' : 'GUEST REVIEW'
  const source = demo ? 'cid:guest-card' : `https://raw.githubusercontent.com/TheDThompsonDev/TheProgrammingPodcast/${sha}/.github/guest-review/${card.photo}.png`
  const text = [notice, name, role, credit, company && 'Company mark if available — '+company,
    'Episode '+episode+' · '+origin+'/episodes/'+episode+'/', !demo && 'Card preview '+source,
    'Approve '+approve, 'Reject '+dismiss, footer].filter(Boolean).join('\n\n')
  const html = `<!doctype html><html lang="en"><body style="margin:0;background:#101113;color:#101113;font:16px/1.5 Arial,sans-serif">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0"><tr><td align="center" style="padding:24px 10px">
  <table role="presentation" width="100%" style="max-width:520px;background:#faf8ef" cellspacing="0" cellpadding="0">
  <tr><td align="center" style="padding:17px;background:#183de7;color:#fff;font:bold 14px Arial">THE PROGRAMMING PODCAST</td></tr>
  <tr><td align="center" style="padding:24px 18px">
  <b style="font: bold 13px monospace;color:#173ae2">${label} · EP. ${episode}</b>
  <h1 style="font:bold 30px/1.1 Arial;margin:12px 0">${esc(name)}</h1>
  <p>${esc(notice)}</p>
  <img src="cid:guest-card" width="290" alt="Guest card for ${esc(name)}" style="display:block;max-width:100%;height:auto">
  <p><strong>${esc(role)}</strong><br>${esc(credit)}${company ? '<br>Proposed company mark · '+esc(company) : ''}</p>
  <p style="margin:24px 0"><a href="${approve}" style="background:#183de7;color:#fff;border-radius:25px;display:inline-block;padding:13px 25px;font-weight:bold;text-decoration:none">Approve</a> &nbsp;
  <a href="${dismiss}" style="background:#101113;color:#fff;border-radius:25px;display:inline-block;padding:13px 25px;font-weight:bold;text-decoration:none">Reject</a></p>
  <p><a href="${origin}/episodes/${episode}/" style="color:#173ae2">View episode ${episode}</a></p>
  <p style="font:14px/1.5 Arial;color:#494a52">${esc(footer)}</p>
  </td></tr></table></td></tr></table></body></html>`
  const message = {mime_type:'multipart/alternative',parts:[
    {mime_type:'text/plain',charset:'UTF-8',body:{content:text}},
    {mime_type:'text/html',charset:'UTF-8',body:{content:html}}
  ]}
  const payload = image ? {mime_type:'multipart/related',parts:[message,
    {mime_type:'image/png',content_id:'<guest-card>',filename:'guest-card.png',content_disposition:'inline',
      body:{base64_url_content:image.toString('base64url')}}]} : message
  return {code, subject, payload}
}

async function example() {
  const { chromium } = await import('playwright')
  const browser = await chromium.launch({channel:existsSync(chromium.executablePath()) ? undefined : 'chrome'})
  try {
    const page = await browser.newPage({reducedMotion:'reduce',viewport:{width:1366,height:900}})
    await page.goto(origin, {waitUntil:'load'})
    await page.evaluate(()=>document.fonts.ready)
    await page.addStyleTag({content:'.polaroid {transform:none!important}'})
    const image = await page.locator('#guest-list .guest .polaroid').first().screenshot()
    const card = JSON.parse(readFileSync('content/guests.json','utf8'))[0]
    return {card, image, code:'demo-00000000-'+randomBytes(6).toString('hex'), demo:true, sha:'0'.repeat(40)}
  } finally { await browser.close() }
}

function signingKey() {
  // The key can be decrypted only under the same Windows user account.
  return execFileSync('pwsh.exe',['-NoProfile','-NonInteractive','-Command',
    `$ErrorActionPreference='Stop'; $s=ConvertTo-SecureString ((Get-Content -LiteralPath (Join-Path $env:LOCALAPPDATA 'TheProgrammingPodcast/guest-review.dpapi') -Raw).Trim()); [System.Net.NetworkCredential]::new('',$s).Password`
  ], {encoding:'utf8',windowsHide:true}).trim()
}

function pending(folder) {
  const git = (...args) => execFileSync('git',args,{maxBuffer:4_000_000,windowsHide:true})
  git('fetch','--quiet','--no-tags','https://github.com/TheDThompsonDev/TheProgrammingPodcast.git','main')
  const sha = git('rev-parse','FETCH_HEAD').toString().trim()
  const paths = git('ls-tree','-r','--name-only',sha,'--','.github/guest-review').toString().trim().split('\n')
  for (const path of paths.filter(p=>/^\.github\/guest-review\/[a-z0-9-]+\.json$/.test(p))) {
    const data = git('show',sha+':'+path).toString().replaceAll('\r\n','\n')
    const {card} = JSON.parse(data)
    const stem = path.slice(0,-5)
    if (stem !== '.github/guest-review/'+card.photo || !paths.includes(stem+'.png')) throw Error('Missing preview')
    const digest = createHash('sha256').update(data)
    if (paths.includes(stem+'.jpg')) digest.update(git('show',sha+':'+stem+'.jpg'))
    const code = card.photo+'-'+digest.digest('hex').slice(0,12)
    if (!validCode.test(code)) throw Error('Invalid code')
    const receipt = join(folder, code)
    const last = existsSync(receipt) ? Number(readFileSync(receipt,'utf8')) : 0
    if (Date.now()-last >= lifetime) return {code,card,sha,image:git('show',sha+':'+stem+'.png')}
  }
}

async function main() {
  const [command, code] = process.argv.slice(2)
  const folder = join(process.env.LOCALAPPDATA,'TheProgrammingPodcast','sent')
  if (command === 'sent' && validCode.test(code)) {
    mkdirSync(folder,{recursive:true})
    writeFileSync(join(folder,code),String(Date.now()))
    return
  }
  if (!['next','test'].includes(command)) throw Error('Use next, test or sent <version>')
  const item = command === 'test' ? await example() : pending(folder)
  process.stdout.write(JSON.stringify(item ? compose(item,signingKey()) : null))
}

if (process.argv[1] === fileURLToPath(import.meta.url)) await main()

// Render the proposed card with the actual website fonts, inks and portrait mask.
// The browser never serves the queue. Only the preview page receives draft data.
import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { preview } from 'vite'
import { chromium } from 'playwright'
import { guestPrint } from '../src/prints.ts'

const directory = '.github/guest-review'
const drafts = existsSync(directory) ? readdirSync(directory).filter(f => f.endsWith('.json')) : []
if (drafts.length) {
  const server = await preview({ preview: { port: 0, host: '127.0.0.1' } })
  let browser
  try {
    browser = await chromium.launch({ channel: existsSync(chromium.executablePath()) ? undefined : 'chrome' })
    const page = await browser.newPage({ reducedMotion: 'reduce', viewport: { width: 1366, height: 900 } })
    const base = server.resolvedUrls.local[0]
    await page.route('**/*', r => r.request().url().startsWith(base) ? r.continue() : r.abort())
    await page.goto(base)
    for (const file of drafts) {
      const { card } = JSON.parse(readFileSync(directory + '/' + file, 'utf8'))
      if (file !== card.photo + '.json') throw Error('Unexpected guest ID')
      const output = directory + '/' + card.photo
      let print = guestPrint(card, 8)
      if (!card.initials) {
        const bytes = readFileSync(output + '.jpg')
        const mime = bytes[0] === 137 ? 'png' : bytes[0] === 82 ? 'webp' : 'jpeg'
        print = print.replace('/guests/' + card.photo + '.' + (card.format || 'jpg'), 'data:image/' + mime + ';base64,' + bytes.toString('base64'))
      }
      await page.evaluate(async markup => {
        const gallery = document.getElementById('guest-list')
        const tile = gallery.querySelector('.guest')
        const icon = tile.querySelector('.play svg').cloneNode(true)
        tile.innerHTML = markup
        tile.querySelector('.play').replaceChildren(icon)
        tile.querySelector('.polaroid').style.transform = 'none'
        gallery.replaceChildren(tile)
        const portrait = tile.querySelector('image')
        if (portrait) {
          const img = new Image()
          img.src = portrait.href.baseVal
          await img.decode()
        }
        await document.fonts.ready
      }, print)
      await page.locator('#guest-list .guest').screenshot({ path: output + '.png' })
    }
  } finally {
    await browser?.close()
    await server.close()
  }
}

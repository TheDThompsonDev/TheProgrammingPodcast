// Render the live hero layout as the static link preview, without interactive controls.
import { existsSync, writeFileSync } from 'node:fs'
import { chromium } from 'playwright'
import { createServer } from 'vite'

const browser = await chromium.launch({ channel: existsSync(chromium.executablePath()) ? undefined : 'chrome' })
const server = await createServer({ server: { host: '127.0.0.1', hmr: false, watch: null } })
try {
  await server.listen()
  const page = await browser.newPage({ viewport: { width: 1200, height: 630 }, reducedMotion: 'reduce' })
  await page.goto(server.resolvedUrls.local[0])
  await page.waitForSelector('#show-art')
  await page.addStyleTag({ content: `
    body > :not(main), main > :not(.hero, .companies), .hero .actions, .stamp,
    .company-logos button:nth-child(n+6) { display: none }
    .hero { height: 536px; padding: 0 }
    #headline { font-size: 90px }
    .intro p { font-size: 18.5px; margin-bottom: 0 }
    .companies .wrap { width: 100%; height: 94px; gap: 90px }
    .company-logos { font-size: 30px }
  ` })
  await page.evaluate(async () => {
    const hosts = Array.from(document.querySelectorAll('#show-art image'), el => {
      const image = new Image()
      image.src = el.href.baseVal
      return image.decode()
    })
    if (hosts.length !== 2) throw new Error('Expected both host photos in the hero')
    await Promise.all([...hosts, ...Array.from(document.querySelectorAll('.company-logos img'), img => img.decode())])
    await document.fonts.ready
    if (document.documentElement.scrollHeight > 630 || document.documentElement.scrollWidth > 1200)
      throw new Error('The social preview overflows its frame')
  })
  const card = await page.screenshot({ type: 'jpeg', quality: 95 })
  writeFileSync('public/share.jpg', card)
} finally {
  await browser.close()
  await server.close()
}

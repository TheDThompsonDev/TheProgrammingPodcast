import { approvedCompanies } from './scripts/companies.mjs'
import { createHash } from 'node:crypto'
import { readFileSync, existsSync, mkdirSync, writeFileSync } from 'node:fs'
import { dirname } from 'node:path'
import { defineConfig } from 'vite'
import { episodes, guests } from './src/data.ts'
import { listenerScore, totalRatings } from './src/ratings.ts'
import { audienceBreakdown } from './src/audience.ts'
import { makeSite } from './scripts/pages.mjs'

const site = new URL(process.env.SITE_URL || (process.env.VERCEL_PROJECT_PRODUCTION_URL
  ? 'https://' + process.env.VERCEL_PROJECT_PRODUCTION_URL
  : 'https://www.programmingpodcast.com')).origin

const read = path => readFileSync(path, 'utf8')
// Give crawlers a fresh image URL whenever the social card changes.
const version = existsSync('public/share.jpg')
  ? '?v=' + createHash('sha256').update(readFileSync('public/share.jpg')).digest('hex').slice(0, 12)
  : ''
const shareImage = site + '/share.jpg' + version
const render = makeSite({ site, shareImage, episodes, guests, shell: read('page.html'), home: read('index.html'), art: read('src/art.svg') })
const input = ['index.html']
// Use the same crawlable HTML for local development and production builds.
for (const path of render.paths) {
  const page = path.endsWith('/')
  const file = page ? path.slice(1) + 'index.html' : 'public' + path
  if (page) input.push(file)
  const { html } = render(path)
  if (!existsSync(file) || read(file) !== html) {
    mkdirSync(dirname(file), { recursive:true })
    writeFileSync(file, html)
  }
}

export default defineConfig({
  appType: 'mpa',
  build: { rollupOptions: { input } },
  plugins: [{
    name: 'podcast-home',
    transformIndexHtml(html, ctx) {
      if (ctx.path !== '/index.html') return html
      return html.replaceAll('content="/share.jpg"', 'content="' + shareImage + '"')
        .replace('<!--audience-->', audienceBreakdown)
        .replace('<!--approved-companies-->', () => approvedCompanies(guests, html))
        .replace('id="listener-score"></span>', 'id="listener-score">' + listenerScore + '</span>')
        .replace('id="rating-count"></span>', 'id="rating-count">' + totalRatings.toLocaleString('en-US') + '</span>')
        .replace('</head>', '<link rel="canonical" href="' + site + '/">\n</head>')
    }
  }]
})

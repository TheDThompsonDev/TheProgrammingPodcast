import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { preview } from 'vite'
import { chromium } from 'playwright'
import axe from 'axe-core'

const paths = [...readFileSync('dist/sitemap.xml', 'utf8').matchAll(/<loc>(.*?)<\/loc>/g)]
  .map(([, url]) => new URL(url).pathname)
const templates = ['/', '/guests/', '/episodes/', '/sponsors/', '/episodes/85/']
const narrow = [...templates, '/episodes/47/', '/episodes/26/', '/episodes/82/']
const states = [
  ['/', 'header [data-contact]'], ['/', '.stamp'], ['/', '.menu'], ['/sponsors/', '.menu']
]
const jobs = [
  ...paths.map(path => [path, 1366]),
  ...narrow.map(path => [path, 320]),
  ...states.map(([path, trigger]) => [path, 320, trigger]),
  ...states.slice(0, 2).map(([path, trigger]) => [path, 1366, trigger])
]
const scans = jobs.length
const failures = []
const manual = new Set()
const browser = await chromium.launch({
  channel: existsSync(chromium.executablePath()) ? undefined : 'chrome',
  args: ['--mute-audio']
})
const server = await preview({ preview: { host: '127.0.0.1', port: 0 } })
const base = server.resolvedUrls.local[0]

async function newPage() {
  const page = await browser.newPage({ reducedMotion: 'reduce' })
  page.setDefaultTimeout(10000)
  // Exercise player handoff without contacting third-party services.
  await page.route('**/*', route => {
    const request = route.request()
    if (request.url().startsWith(base)) return route.continue()
    if (request.resourceType() === 'document') return route.fulfill({ contentType: 'text/html', body: '<button>Player</button>' })
    return route.abort()
  })
  return page
}

async function visit(page, path, width, height = 850) {
  await page.setViewportSize({ width, height })
  const response = await page.goto(new URL(path, base).href)
  assert(response.ok(), path)
  await page.evaluate(() => document.fonts.ready)
}

async function checkHomepage(page) {
  const gallery = page.getByRole('group', { name: 'Guest interviews' })
  const cards = await gallery.locator('.guest').allInnerTexts()
  assert(cards.length > 0)
  for (const text of cards) {
    assert.equal(await gallery.getByRole('button', { name: text }).count(), 1, text)
  }
  assert.equal(await page.getByRole('button', { name: 'Watch highlights', exact: true }).count(), 1)

  // Axe doesn't measure text rendered through SVG <use>. Check the ink against its backing.
  const ratios = await page.evaluate(() => {
    const { Color, getContrast } = window.axe.commons.color
    function contrast(background, foreground) {
      const bg = new Color(), fg = new Color()
      bg.parseString(background)
      fg.parseString(foreground)
      return getContrast(bg, fg)
    }
    const [outline, names] = document.querySelectorAll('#show-art .labels use')
    const stamp = document.querySelector('.stamp')
    return {
      hosts: contrast(getComputedStyle(outline).stroke, getComputedStyle(names).fill),
      stamp: contrast(getComputedStyle(stamp).backgroundColor, getComputedStyle(stamp.querySelector('use')).fill)
    }
  })
  for (const [label, ratio] of Object.entries(ratios)) assert(ratio >= 4.5, label + ' contrast ' + ratio)
}

async function scan() {
  const page = await newPage()
  await page.addInitScript({ content: axe.source })
  while (jobs.length) {
    const [path, width, trigger] = jobs.shift()
    await visit(page, path, width, width === 320 ? 256 : 850)
    if (trigger) await page.locator(trigger).click()
    if (path === '/' && !trigger) await checkHomepage(page)
    const result = await page.evaluate(async () => {
      const { violations, incomplete } = await window.axe.run({
        runOnly: { type: 'tag', values: ['wcag2a','wcag2aa','wcag21a','wcag21aa','wcag22aa','best-practice'] },
        resultTypes: ['violations','incomplete'], iframes: false
      })
      return {
        overflow: document.documentElement.scrollWidth > innerWidth,
        violations: violations.map(rule => [rule.id, rule.nodes[0].target, rule.helpUrl]),
        manual: incomplete.map(rule => rule.id),
        unmeasured: incomplete.find(rule => rule.id === 'color-contrast')?.nodes.map(node => node.target)
      }
    })
    if (result.overflow || result.violations.length || (path === '/' && !trigger && result.unmeasured?.length))
      failures.push({ path, width, trigger, ...result })
    result.manual.forEach(id => manual.add(id))
  }
  await page.close()
}

async function keyboard() {
  const page = await newPage()
  const key = key => page.keyboard.press(key)
  async function focused(selector) {
    const active = await page.evaluate(() => {
      const el = document.activeElement
      const rect = el.getBoundingClientRect()
      const hit = document.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2)
      return { name: el.outerHTML.slice(0, 120), visible: el.contains(hit) }
    })
    assert(await page.locator(selector).evaluate(el => el === document.activeElement) && active.visible,
      `${page.url()} expected visible focus on ${selector}, got ${JSON.stringify(active)}`)
  }

  for (const path of templates) {
    await visit(page, path, 320, 256)
    await page.focus('.menu')
    await key('Enter')
    await focused('nav a:first-child')
    await key('Tab')
    await focused('nav a:nth-child(2)')
    await key('Escape')
    await focused('.menu')
    await key('Enter')
    await key('Shift+Tab')
    await focused('.menu')
    await key('Tab')
    await key('Tab')
    await key('Tab')
    await key('Tab')
    assert.equal(await page.locator('nav').isVisible(), false, path)
    await page.addStyleTag({ content: '* {line-height:1.5!important;letter-spacing:.12em!important;word-spacing:.16em!important} p {margin-bottom:2em!important}' })
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), path + ' text spacing')
    if (path === '/') {
      await page.locator('.listen button').click()
      assert(await page.locator('#platforms').evaluate(el => el.getBoundingClientRect().left >= 0))
      await key('Escape')
      await page.focus('.company-logos button:first-child')
      for (let i = 1; i < await page.locator('.company-logos button').count(); i++) await key('ArrowRight')
      await focused('.company-logos button:last-child')
    }
  }

  for (const [path, query, player] of [['/episodes/85/', 'expo', '#watch iframe'], ['/episodes/47/', 'json', 'audio']]) {
    await visit(page, path, 390)
    await page.locator('.passage').nth(30).scrollIntoViewIfNeeded()
    await page.fill('#find', query)
    assert(await page.locator('.passage:visible').first().evaluate(el => {
      const top = el.getBoundingClientRect().top
      return top >= document.querySelector('.transcript-tools').getBoundingClientRect().bottom && top < innerHeight
    }), path + ' filtered passage below search')
    await key('Tab')
    await key('Tab')
    await focused('.skip-passages')
    await key('Tab')
    const source = await page.evaluate(() => document.activeElement.closest('.passage').id)
    await key('Enter')
    await focused(player)
    for (let i = 0; i < 12 && !await page.locator('#return-to-source:focus').count(); i++) await key('Tab')
    await focused('#return-to-source')
    await key('Enter')
    await focused('#' + source + ' a')
    assert.equal(await page.inputValue('#find'), query)
    assert((await page.locator('#correction-email').getAttribute('href')).includes(encodeURIComponent('#' + source)))
    await key('Shift+Tab')
    await key('Enter')
    await focused('#more-episodes')
  }

  await visit(page, '/episodes/85/', 1366)
  await page.press('#watch a', 'Enter')
  await focused('#watch iframe')
  await page.press('.markers a:nth-child(2)', 'Enter')
  await focused('#watch iframe')
  await page.press('#return-to-source', 'Enter')
  await focused('.markers a:nth-child(2)')

  await visit(page, '/', 1366)
  assert.equal(await page.evaluate(() => document.getAnimations().length), 0)
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  assert(await page.evaluate(() => document.getAnimations().every(a => a.effect.getComputedTiming().endTime <= 5000)))
  await page.emulateMedia({ forcedColors: 'active', reducedMotion: 'reduce' })
  await visit(page, '/', 390)
  assert(await page.locator('.company-logos button').evaluateAll(buttons => buttons.every(button => button.innerText.trim())))
  await visit(page, '/episodes/', 390)
  await page.focus('#query')
  assert.equal(await page.locator('.filters label').evaluate(el => getComputedStyle(el).outlineStyle), 'solid')
  await page.close()
}

try {
  await keyboard()
  console.log('Keyboard, spacing and forced-color checks passed.')
  await Promise.all([scan(), scan(), scan()])
  console.log(`${scans} scans across ${paths.length} pages using axe-core ${axe.version}. Manual review needed for ${[...manual].join(', ')}.`)
  assert.deepEqual(failures, [])
} finally {
  await browser.close()
  await server.close()
}

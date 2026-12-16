import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'
import { preview } from 'vite'
import { chromium } from 'playwright'
const server = await preview({preview:{port:0,host:'127.0.0.1'}})
const b = await chromium.launch({channel:existsSync(chromium.executablePath()) ? undefined : 'chrome'})
try {
  const p = await b.newPage({reducedMotion:'reduce'})
  const base = server.resolvedUrls.local[0]
  await p.route('**/*',r=>r.request().url().startsWith(base)?r.continue():r.abort())
  await p.goto(base)
  assert.equal(await p.locator('.latest').getAttribute('data-episode'),process.env.LATEST)
  assert.equal(await p.locator('#clip-list .tile').first().getAttribute('data-episode'),process.env.LATEST)
  assert.equal(await p.locator('.guest .caption strong').nth(8).textContent(),'Avery Rivera')
  assert.equal((await p.locator('.added-company').last().textContent()).trim(),'GitHub')
  await p.locator('.stamp').click()
  assert.match(await p.locator('#screen iframe').getAttribute('src'),/sampleid003.*start=36&end=121/)
  await p.goto(base+'guests/')
  await p.fill('#guest-query','Avery Rivera')
  assert.equal(await p.locator('.guest').count(),1)
  await p.locator('.guest').click()
  await p.waitForURL(base+'episodes/'+(Number(process.env.LATEST)-3)+'/')
  await p.goto(base+'episodes/')
  await p.fill('#query','Avery Rivera')
  assert.equal(await p.locator('.episode-card:visible').count(),2)
} finally { await b.close(); await server.close() }

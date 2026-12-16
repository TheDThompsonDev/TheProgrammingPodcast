import assert from 'node:assert/strict'
import { randomBytes } from 'node:crypto'
import { handle } from '../api/guest-review.js'
import { compose } from './guest-mail.mjs'
import { endpoint, reader } from './review-links.mjs'

const key = randomBytes(32).toString('hex')
const code = 'example-aabbccdd-000102030405'
const sample = {card:{name:'Jordan <Example>',episode:88,role:'Engineer',credit:'Guest',photo:'example-aabbccdd'},
  code, sha:'a'.repeat(40)}
const record = new Map()
let current = true
const db = {
  pending: async version => current && version === code,
  read: async path => record.get(path),
  save: async (path,action) => {
    if (record.has(path)) throw Error('Duplicate')
    record.set(path,{action})
  }
}
function request(body, auth, database = db) {
  return handle(new Request(endpoint, {method:'POST', headers:{'content-type':'application/json',authorization:'Bearer '+auth},
    body: JSON.stringify(body)}),database,key)
}
function links(message) {
  const {parts} = message.payload
  const html = parts[1].body.content
  assert(!html.includes('<Example>'))
  return [...html.matchAll(/href="[^"]+\/api\/guest-review#([^"]+)"/g)].map(m=>m[1])
}
const delivered = compose({...sample,image:Buffer.from('preview')},key)
assert.equal(delivered.payload.parts[1].content_id,'<guest-card>')
assert.match(delivered.payload.parts[0].parts[1].body.content,/src="cid:guest-card"/)
const [yes,no] = links({payload:delivered.payload.parts[0]})
assert(yes && no && yes !== no)
const inspect = token => request({token,confirm:false})
const act = token => request({token,confirm:true})
assert.equal((await handle(new Request(endpoint+'?token='+yes),db,key)).status,200)
assert.equal((await handle(new Request(endpoint,{method:'HEAD'}),db,key)).status,200)
assert.equal((await (await inspect(yes)).json()).button,'Confirm approval')
assert.equal((await (await inspect(no)).json()).button,'Confirm rejection')
assert.equal((await act(yes+'x')).status,403)
assert.equal((await act(code)).status,403)
const [old] = links(compose(sample,key,0))
assert.equal((await act(old)).status,403)
current = false
assert.equal((await act(yes)).status,409)
current = true
assert.equal(record.size,0)
const [a,b] = await Promise.all([act(no), act(yes)])
assert.equal((await a.json()).title, (await b.json()).title)
assert.equal(record.size,1)
assert.equal((await request({read:code},'wrong')).status,403)
assert.deepEqual(await (await request({read:code},reader(key))).json(),{code,action:'dismiss'})
assert.equal((await (await act(yes)).json()).title,'Rejection recorded')
record.clear()
await act(yes)
assert.deepEqual(await (await request({read:code},reader(key))).json(),{code,action:'approve'})
record.clear()
const demo = compose({...sample,demo:true,image:Buffer.from('test')}, key)
const [demoToken] = links({payload:demo.payload.parts[0]})
assert.equal((await (await act(demoToken)).json()).title,'Test complete')
assert.equal((await (await request({read:code},reader(key))).json()).action,null)
console.log('Review links passed: previews, tampering, expiry, stale cards, simultaneous decisions, read permissions and test isolation.')

import { createHmac, timingSafeEqual } from 'node:crypto'

export const origin = 'https://theprogrammingpodcast.vercel.app'
export const endpoint = origin + '/api/guest-review'
export const validCode = /^[a-z0-9-]{1,45}-[a-f0-9]{8}-[a-f0-9]{12}$/

function sign(key, value) {
  if (!key || key.length < 40) throw Error('Missing review key')
  return createHmac('sha256', key).update(value).digest('base64url')
}

// The workflow gets only the read capability. It cannot mint an approval.
export const reader = key => sign(key, 'read-decisions-v1')
export function matches(value, expected) {
  const a = Buffer.from(value || ''), b = Buffer.from(expected)
  return a.length === b.length && timingSafeEqual(a, b)
}

export function link(key, claims) {
  const body = Buffer.from(JSON.stringify(claims)).toString('base64url')
  return endpoint + '#' + body + '.' + sign(key, 'review-v1:' + body)
}

export function verify(key, token, now = Date.now()) {
  if (typeof token !== 'string' || token.length > 2048) return null
  const parts = token.split('.')
  if (parts.length !== 2 || !matches(parts[1], sign(key, 'review-v1:' + parts[0]))) return null
  const claim = JSON.parse(Buffer.from(parts[0], 'base64url').toString())
  if (!['approve','dismiss'].includes(claim.action) || !validCode.test(claim.code)
      || !Number.isSafeInteger(claim.expires) || claim.expires <= now
      || typeof claim.demo !== 'boolean' || typeof claim.name !== 'string'
      || !Number.isSafeInteger(claim.episode)) return null
  return claim
}

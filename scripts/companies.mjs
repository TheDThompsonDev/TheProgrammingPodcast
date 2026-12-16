import * as marks from 'simple-icons'

const brands = new Map(Object.values(marks).map(icon => [icon.title.toLowerCase(), icon]))

// A role is not proof that a guest represents a previous employer. Only use
// an explicit affiliation from the approved profile, with an exact brand match.
export function approvedCompanies(guests, home) {
  const seen = new Set([...home.matchAll(/<span class="(?:company-name|expo-mark)">(?:<img[^>]+>)?([^<]+)<\/span>/g)]
    .map(match => match[1].toLowerCase()))
  return guests.map(({company, episode, name}) => {
    const key = company?.trim().toLowerCase()
    const icon = brands.get(key)
    if (!icon || seen.has(key)) return ''
    seen.add(key)
    const label = ('Watch ' + name + ' from ' + icon.title).replaceAll('&','&amp;').replaceAll('"','&quot;').replaceAll('<','&lt;')
    return `<button class="added-company" data-episode="${episode}" aria-label="${label}">
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="${icon.path}"/></svg>${icon.title.replaceAll('&','&amp;').replaceAll('<','&lt;')}
    </button>`
  }).join('')
}

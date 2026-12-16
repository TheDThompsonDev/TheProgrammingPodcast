import { apple, spotify, asOf } from './ratings'

export function audienceBreakdown() {
  const date = new Date(asOf + 'T12:00Z').toLocaleDateString('en-US', {
    month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC'
  })
  // The platform distribution comes from slide 5 of the 40-episode media kit.
  const mix: [string, number][] = [['Spotify', 71.7], ['Apple Podcasts', 18.4], ['Other apps', 9.9]]
  const row = (name: string, platform: typeof spotify) => `<a class="rating-link" href="${platform.url}" target="_blank" rel="noopener">
    <span>${name} <i data-lucide="arrow-up-right"></i></span>
    <span>${platform.count.toLocaleString('en-US')} ratings</span>
    <strong>${platform.score.toFixed(1)} <i data-lucide="star"></i></strong>
  </a>`
  return `<div class="distribution">
      <h2>Where they <em>listen</em></h2>
      <div class="breakdown">
        <div class="share-chart" aria-hidden="true" style="--spotify:${mix[0][1]}%; --audio:${mix[0][1]+mix[1][1]}%">
          <span>${mix[0][1]}%<small>Spotify</small></span>
        </div>
        <dl>${mix.map(([label,percent])=>`<div><dt>${label}</dt><dd>${percent}%</dd></div>`).join('')}</dl>
      </div>
      <small>Share of listens when the show had 40 episodes</small>
    </div>
    <div class="public-ratings">
      <h2>Listener <em>ratings</em></h2>
      <div class="rating-list">
        ${row('Spotify',spotify)}
        ${row('Apple Podcasts (US)',apple)}
      </div>
      <small>Public ratings as of <time datetime="${asOf}">${date}</time></small>
    </div>`
}

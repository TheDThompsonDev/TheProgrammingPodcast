// The masks follow the square crops of the original headshots. Each print has
// its own ink color and an accent drawn behind the guest.
const prints: Record<string, [string, string]> = {
  logan: ['#99dfcf', 'M0 310Q4 302 70 281L116 256 129 258 121 201 117 186Q102 185 99 146Q98 122 110 134Q96 71 140 48Q200 29 232 62Q253 86 246 130Q261 123 251 169Q246 191 236 185L230 217 230 249 246 253Q343 285 360 306V360H0Z'],
  monica: ['#ff925d', 'M42 360L43 319 40 288Q40 249 58 223L90 207 96 175Q86 96 122 47Q137 24 164 23Q201 6 229 77L245 139Q240 188 272 210L302 216Q320 219 325 270L341 319 334 345 328 344 321 360Z'],
  kent: ['#ff9e8e', 'M0 340Q19 325 117 281L129 281 132 235 119 196Q98 195 92 158Q90 141 100 149Q83 86 121 56L132 34 151 27 166 31Q243 31 246 136Q260 124 254 161Q251 179 236 185L235 215 240 276 255 284 360 342V360H0Z'],
  barbara: ['#b4cdff', 'M53 360L65 295Q89 264 131 246L143 228 128 230 116 227 101 232 114 219 91 224 99 213 79 210 94 201Q86 63 164 49Q204 36 223 70Q252 107 248 174Q245 221 268 230L261 233Q309 254 321 269L356 360Z'],
  matt: ['#9bcaff', 'M0 319Q4 284 22 272L90 234 119 201 110 205 117 193 105 188 120 185Q93 150 104 111Q112 58 144 47L150 30 169 24Q222 19 250 71Q276 111 265 162L259 174 268 177 258 181 262 187 249 189 254 194 234 200 247 227Q287 243 318 267Q330 276 335 360H0Z'],
  ide: ['#e1ef72', 'M0 360L25 340 112 298 125 280 114 221Q103 215 102 178L95 155 100 105Q105 62 148 43Q192 20 222 41L228 38 226 46Q265 68 266 135L257 194 251 211 244 219 246 272 260 284 321 303 350 322 360 336V360Z'],
  ray: ['#f3b5da', 'M0 321L86 293 105 264 118 262 105 206Q92 196 94 168L99 160Q83 26 195 44Q272 54 258 163Q270 190 249 209L230 252 231 266 243 268 255 290 360 324V360H0Z'],
  shruti: ['#dce974', 'M65 360Q66 269 92 253L81 245Q108 211 119 134Q130 62 180 45Q243 37 261 118Q267 209 298 232L284 234Q335 279 338 360Z'],
  adam: ['#b4caff', 'M16 360Q62 311 141 277L130 214Q100 201 102 163Q76 99 139 51L160 19 177 33 182 18 193 40Q249 58 251 140Q275 204 251 257L255 276 360 320V360Z'],
  robbie: ['#ffad93', 'M0 320Q63 279 115 269L116 220 111 201Q90 189 82 152Q62 53 148 34Q235 13 248 108L255 128 267 174Q270 237 251 270L360 319V360H0Z'],
  james: ['#f6b9d6', 'M8 360L130 287 126 242Q104 216 101 190Q85 167 88 143L97 138Q65 26 150 26Q253 21 246 136Q262 118 253 166L239 191 241 235 266 269 360 309V360Z'],
  dev: ['#e5ef77', 'M37 360L34 288 70 270 72 248 116 148 147 131 132 108 110 99Q87 53 140 23L162 0H213L245 47 278 128 268 137Q324 166 306 238L266 344Z'],
  quincy: ['#f6b7d4', 'M7 360Q17 339 37 328L134 280Q93 241 94 185L80 162 80 151 85 150Q83 49 106 40L132 32Q159 2 205 31Q255 55 262 97L264 167 253 200 249 240Q256 270 283 271L360 314V360Z'],
  mark: ['#90dfcc', 'M12 360Q22 317 55 306L150 260 143 228Q121 211 108 167L99 150Q96 140 104 143Q94 99 123 58Q149 28 192 50Q226 66 234 116Q247 108 244 137L238 159 244 204 256 240 360 273V360Z'],
  andy: ['#ffbc6e', 'M49 360L66 326 129 305 127 272Q95 245 96 162L99 143Q96 62 161 43Q219 25 272 82Q286 93 277 171Q300 148 286 201Q280 232 262 226L253 291 270 300 333 360Z'],
  santiago: ['#ffc25d', 'M0 339L47 321Q56 304 107 298L112 280 104 222Q86 228 83 175Q82 156 93 164L96 103Q109 52 144 43Q194 11 225 26L250 21 253 44 268 39 257 83 270 167Q290 153 282 191L268 219 251 266 261 290 360 326V360Z'],
  griffing: ['#9dcfff', 'M0 360L98 317 97 281Q81 252 79 222L64 213 51 205Q41 191 51 144Q66 52 113 20Q169 -5 229 18Q292 39 300 146Q305 190 286 211L273 223Q272 265 246 290L247 310 339 360Z'],
  castile: ['#d2b8ff', 'M0 330L96 288 115 266Q98 240 97 212L87 167Q82 94 111 63Q136 29 195 34Q262 39 273 97L271 172 261 204 248 250 263 278 360 317V360H0Z'],
  pariss: ['#ffcb61', 'M15 360L12 335Q25 300 90 294L114 310Q153 295 154 259L154 236Q106 193 124 119L126 80Q126 44 169 19Q207 -9 252 22Q295 49 282 119Q302 111 287 164L270 179 271 243 275 290 345 360Z'],
  leah: ['#ff925d', 'M14 360Q18 268 34 254L75 229 100 212 104 174 108 149 113 99 130 61Q161 31 212 56L238 117 229 133 235 160 207 198 211 208 255 221Q316 221 323 360Z'],
  parker: ['#cdb6ff', 'M0 360Q6 311 45 292L128 251 133 223 117 183Q109 184 108 147L113 131 104 99Q121 48 149 42Q188 2 228 29Q251 33 246 78L249 139Q258 140 249 179L242 189 229 215 235 247 314 280Q354 295 360 330V360Z'],
  yoon: ['#ffa998', 'M20 360L24 294Q9 270 56 253L72 239 57 212 81 168 67 174 93 148Q99 63 139 28Q164 6 188 15Q226 5 265 57Q283 86 264 164L258 198 242 232 254 255 245 279Q304 323 305 302Q308 325 282 324L291 360Z'],
  zac: ['#91dfcc', 'M0 360V238Q20 190 114 184L116 158Q105 151 103 118L105 107 102 66Q104 18 172 13Q235 19 237 91L244 135Q240 194 205 218L233 240 280 287 360 332V360Z'],
}

const extensions: Record<string, string> = { barbara: 'webp', mark: 'png' }

const accents = [
  '<path d="M282 14Q282 83 224 90Q281 89 288 151Q286 95 343 89Q289 87 282 14ZM58 123Q57 157 26 163Q55 165 59 200Q58 166 92 162Q63 157 58 123Z"/>',
  '<path d="M281 12L240 101 278 92 265 144 335 47 295 57 326 2Z"/><path d="M70 159L33 110M76 138L68 96M60 177L21 166" stroke="currentColor" stroke-width="8"/>',
  '<g transform="translate(273 83) rotate(22)" fill="none" stroke="currentColor" stroke-width="6"><ellipse rx="76" ry="27"/><ellipse rx="76" ry="27" transform="rotate(60)"/><ellipse rx="76" ry="27" transform="rotate(120)"/></g><circle cx="273" cy="83" r="10"/>',
  '<g fill="none" stroke="currentColor" stroke-width="6"><path d="M268 41Q337 37 327 112T259 120Q221 63 281 58T307 124Q267 150 257 108T299 82Q323 101 289 117T282 89L294 100M31 165l46-22M42 120l30 4M66 88l16 18"/></g>',
]

const escapeText = (value: string) => value.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
const inks = ['#ff925d','#b4caff','#99dfcf','#f6b9d6','#ffc25d','#e1ef72']

export function guestPrint({ photo, name, role, credit, episode, initials, format }: typeof import('./data').guests[number], index: number) {
  if (!/^[a-z0-9-]+$/.test(photo)) throw Error('Invalid guest portrait ID')
  const letters = initials ? name.split(' ').map(part => part[0]).join('').slice(0, 2) : ''
  return `<span class="polaroid">
      <span class="guest-image">${coverArt(photo, index, letters, format)}<span class="serial">EP. ${episode}</span><span class="play"><i data-lucide="play"></i></span></span>
      <span class="caption"><strong>${escapeText(name)}</strong><span class="role">${escapeText(role)}</span><span class="credit">${escapeText(credit)}</span></span>
    </span>`
}

function coverArt(photo: string, index: number, letters: string, format?: string) {
  const [color, mask] = prints[photo] ?? [inks[index % inks.length], 'M32 360V179a148 148 0 0 1 296 0V360Z']
  const extension = format ?? extensions[photo] ?? 'jpg'
  if (!['jpg', 'png', 'webp'].includes(extension)) throw Error('Invalid portrait format')
  const src = '/guests/' + photo + '.' + extension
  const position = photo === 'pariss' ? 'translate(-17 17)' : photo === 'yoon' ? 'translate(5 12)' : ''
  return `<svg class="print" viewBox="0 0 360 335" aria-hidden="true" style="background:${color}">
    <defs>
      <clipPath id="mask-${photo}"><path d="${mask}"/></clipPath>
      <pattern id="dots-${photo}" width="5" height="5" patternUnits="userSpaceOnUse" patternTransform="rotate(30)">
        <circle cx="2.5" cy="2.5" r="1.1" fill="#111"/>
      </pattern>
    </defs>
    <g fill="currentColor">${accents[index % accents.length]}</g>
    <path fill="url(#dots-${photo})" d="M0 235L360 140V335H0Z"/>
    <g class="cut" transform="${position}">
      <path fill="#fffdf5" stroke="#fffdf5" stroke-width="10" stroke-linejoin="round" d="${mask}"/>
      <g clip-path="url(#mask-${photo})">
        ${letters
          ? `<text x="180" y="242" text-anchor="middle" font-size="130" font-family="Anton">${escapeText(letters)}</text>`
          : `<image href="${src}" width="360" height="360" preserveAspectRatio="xMidYMid slice"/>`}
        <rect width="360" height="360" fill="url(#dots-${photo})" opacity=".23"/>
      </g>
    </g>
  </svg>`
}

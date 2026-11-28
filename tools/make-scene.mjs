// Draws Neon Noir's backdrop and its two hidden scenes, and writes them to
// hooks/scene.js. Run it again after changing anything here:
//
//   node tools/make-scene.mjs
//
// A rainy city at night: a hazy moon, searchlights, flying cars, neon signs that
// buzz and flicker, an elevated train line, and a wet street that holds their
// reflections. The tallest buildings and biggest signs frame the sides.
// The rain itself moves in the shader (hooks/neon.ts), lit by the pointer.

import { writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const W = 1600
const H = 1000
const STREET = 845

function random(seed) {
  let s = seed >>> 0
  return () => {
    s = (s + 0x6d2b79f5) >>> 0
    let t = s
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
const rand = random(88)
const between = (a, b) => a + (b - a) * rand()
const r1 = n => Math.round(n * 10) / 10
const smooth = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)))
  return t * t * (3 - 2 * t)
}

const NEON = {
  magenta: ['#ff2bd6', '#ffd6f6'],
  cyan: ['#00e5ff', '#d9fcff'],
  amber: ['#ffae2e', '#fff1d6'],
  violet: ['#a35bff', '#efe3ff'],
  red: ['#ff3355', '#ffd9df'],
}

// ---------------------------------------------------------------------------
// Neon lettering: a monoline face in a 40 by 60 cell, and three characters in 80 by 80.

const GLYPH = {
  A: 'M0 60L20 0L40 60M8 38L32 38',
  C: 'M40 9Q34 0 20 0Q0 0 0 30Q0 60 20 60Q34 60 40 51',
  D: 'M0 0L0 60L16 60Q40 60 40 30Q40 0 16 0Z',
  E: 'M40 0L0 0L0 60L40 60M0 30L30 30',
  G: 'M40 9Q34 0 20 0Q0 0 0 30Q0 60 20 60Q40 60 40 36L22 36',
  H: 'M0 0L0 60M40 0L40 60M0 30L40 30',
  I: 'M20 0L20 60M8 0L32 0M8 60L32 60',
  L: 'M0 0L0 60L38 60',
  N: 'M0 60L0 0L40 60L40 0',
  O: 'M20 0Q0 0 0 30Q0 60 20 60Q40 60 40 30Q40 0 20 0Z',
  R: 'M0 60L0 0L24 0Q40 0 40 16Q40 32 24 32L0 32M22 32L40 60',
  T: 'M0 0L40 0M20 0L20 60',
  2: 'M2 12Q6 0 20 0Q38 0 38 16Q38 28 24 38L0 60L40 60',
  4: 'M30 60L30 0L0 42L40 42',
  ',': 'M14 52L8 66',
  ' ': '',
}
const HANZI = {
  电: 'M14 18L66 18L66 52L14 52Z M14 35L66 35 M40 4L40 62Q40 74 52 74L68 74Q76 74 76 64',
  子: 'M14 10L62 10L42 30 M42 30L42 70Q42 78 32 74 M6 44L74 44',
  雨: 'M8 6L72 6 M40 6L40 74 M12 22L12 76 M12 22L68 22L68 70Q68 76 60 76 M24 36L30 44 M24 54L30 62 M50 36L56 44 M50 54L56 62',
}

// Moves and scales absolute path data (M, L, Q, C and Z only).
function place(d, ox, oy, s) {
  return d.replace(/([MLQCZ])([^MLQCZ]*)/g, (_, cmd, args) => {
    if (cmd === 'Z') return 'Z'
    const nums = args.trim().split(/[\s,]+/).filter(Boolean).map(Number)
    const out = []
    for (let i = 0; i < nums.length; i += 2) out.push(r1(ox + nums[i] * s), r1(oy + nums[i + 1] * s))
    return cmd + out.join(' ')
  })
}

function lettering(text, x, y, s, gap, vertical = false) {
  let d = ''
  let cx = x
  let cy = y
  for (const ch of text) {
    const glyph = GLYPH[ch]
    if (glyph === undefined) throw new Error(`no glyph for ${ch}`)
    if (glyph) d += place(glyph, cx, cy, s)
    if (vertical) cy += 60 * s + gap
    else cx += 40 * s + gap
  }
  return d
}

const hanzi = (ch, x, y, s) => place(HANZI[ch], x, y, s)

// A neon tube: a wide soft glow, a brighter body and a near-white core.
function tube(d, [color, core], cls = '', width = 1) {
  return (
    `<g${cls ? ` class="${cls}"` : ''}>` +
    `<path class="t" d="${d}" stroke="${color}" stroke-width="${r1(11 * width)}" opacity=".13"/>` +
    `<path class="t" d="${d}" stroke="${color}" stroke-width="${r1(4.6 * width)}" opacity=".5"/>` +
    `<path class="t" d="${d}" stroke="${core}" stroke-width="${r1(1.7 * width)}"/>` +
    '</g>'
  )
}

const board = (x, y, w, h) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="3" fill="#0a0a16" stroke="#23264a" stroke-width="1.2"/>`

// ---------------------------------------------------------------------------
// Buildings and their lit windows.

const windows = new Map()
function addWindow(color, bucket, x, y, w, h) {
  const key = `${color}|${bucket}`
  windows.set(key, (windows.get(key) ?? '') + `M${r1(x)} ${r1(y)}h${w}v${h}h-${w}z`)
}
const WINDOW_COLORS = [
  ['#ffb35c', 0.4],
  ['#8be9ff', 0.25],
  ['#cfe0ff', 0.2],
  ['#ff79e8', 0.15],
]
function windowColor() {
  let pick = rand()
  for (const [color, weight] of WINDOW_COLORS) {
    if ((pick -= weight) < 0) return color
  }
  return WINDOW_COLORS[0][0]
}

function skyline({ from, to, base, height, widths, lit, cell, win, buckets }) {
  let d = ''
  const tops = []
  let x = from
  while (x < to) {
    const w = Math.round(between(widths[0], widths[1]))
    const h = height(x + w / 2)
    const top = Math.round(base - h)
    d += `M${x} ${base}V${top}H${x + w}V${base}Z`
    // A setback crown on some.
    if (rand() < 0.25 && w > 50) {
      const inset = Math.round(w * between(0.15, 0.3))
      const crown = Math.round(between(14, 40))
      d += `M${x + inset} ${top}V${top - crown}H${x + w - inset}V${top}Z`
      tops.push({ x: x + w / 2, top: top - crown, w: w - 2 * inset })
    } else {
      tops.push({ x: x + w / 2, top, w })
    }
    const share = lit * between(0.5, 1.5)
    for (let wy = top + cell[1]; wy < base - cell[1]; wy += cell[1]) {
      for (let wx = x + 5; wx < x + w - win[0] - 3; wx += cell[0]) {
        if (rand() < share) addWindow(windowColor(), Math.floor(rand() * buckets.length), wx, wy, win[0], win[1])
      }
    }
    x += w + Math.round(between(0, 8))
  }
  return { d, tops }
}

const far = skyline({
  from: -40,
  to: W + 40,
  base: 770,
  height: x => 90 + 150 * smooth(0.1, 0.7, Math.abs(x - W / 2) / (W / 2)) + between(0, 90),
  widths: [34, 90],
  lit: 0.08,
  cell: [6, 9],
  win: [2, 3],
  buckets: [0.14, 0.24, 0.34],
})
const farWindows = new Map(windows)
windows.clear()

const mid = skyline({
  from: -60,
  to: W + 60,
  base: STREET,
  height: x => 200 + 300 * smooth(0.22, 0.62, Math.abs(x - W / 2) / (W / 2)) + between(0, 90),
  widths: [56, 140],
  lit: 0.16,
  cell: [9, 14],
  win: [4, 7],
  buckets: [0.3, 0.5, 0.75],
})
const midWindows = new Map(windows)

function windowPaths(map, buckets) {
  let out = ''
  for (const [key, d] of map) {
    const [color, bucket] = key.split('|')
    out += `<path d="${d}" fill="${color}" opacity="${buckets[Number(bucket)]}"/>`
  }
  return out
}

// Rooftop masts with slow red lights, and small rooftop signs.
let masts = ''
let lights = ''
let roofSigns = ''
mid.tops.forEach((roof, k) => {
  {
    if (rand() < 0.32) {
      const h = Math.round(between(30, 80))
      masts += `M${Math.round(roof.x)} ${roof.top}V${roof.top - h}`
      lights += `<circle class="bl" cx="${Math.round(roof.x)}" cy="${roof.top - h}" r="2.4" fill="#ff3355" style="animation-delay:-${(k * 0.7) % 3}s"/>`
    } else if (rand() < 0.45 && roof.w > 60) {
      const color = [NEON.cyan, NEON.magenta, NEON.amber][k % 3]
      const sw = Math.min(roof.w - 10, 70)
      roofSigns += tube(`M${Math.round(roof.x - sw / 2)} ${roof.top - 22}h${sw}v14h-${sw}z`, color, `fk${(k % 3) + 1}`, 0.7)
    }
  }
})
// Neon strips down the edges of some side buildings.
let edges = ''
mid.tops.forEach((roof, k) => {
  if (rand() < 0.38) {
    const left = rand() < 0.5
    const x = Math.round(left ? roof.x - roof.w / 2 + 2 : roof.x + roof.w / 2 - 2)
    const len = Math.round(between(80, 220))
    edges += tube(`M${x} ${roof.top + 6}V${roof.top + len}`, [NEON.cyan, NEON.magenta, NEON.violet][k % 3], k % 2 ? 'pulse' : '', 0.55)
  }
})

// Holographic banners hanging in the middle distance, dim so words read over them.
const banner = (x, y, w, h, fill, color) =>
  `<g class="pulse" opacity=".7"><rect x="${x}" y="${y}" width="${w}" height="${h}" fill="url(#${fill})"/>` +
  tube(`M${x} ${y}h${w}v${h}h-${w}z`, color, '', 0.45) +
  tube(`M${x + 8} ${y + 22}l${w / 2 - 8} 14l${w / 2 - 8} -14M${x + 8} ${y + 52}l${w / 2 - 8} 14l${w / 2 - 8} -14M${x + 10} ${y + h - 40}h${w - 20}M${x + 10} ${y + h - 26}h${w - 28}`, color, '', 0.4) +
  '</g>'
const banners = banner(452, 498, 38, 150, 'banner', NEON.magenta) + banner(1100, 470, 38, 160, 'bannerC', NEON.cyan)

// The middle of the city: an elevated line with a neon underside, a train that
// crosses now and then, signs hung beneath it, and a holographic ring above it all.
const RAIL = 640
let pillars = ''
for (let x = 60; x < W; x += 210) pillars += `M${x} ${RAIL + 14}V${STREET}`
const overpass = [
  `<path d="${pillars}" stroke="#0d0f20" stroke-width="10"/>`,
  `<rect x="-20" y="${RAIL}" width="${W + 40}" height="14" fill="#0b0c1a"/>`,
  tube(`M-20 ${RAIL + 15}H${W + 20}`, NEON.cyan, 'pulse', 0.55),
  `<g class="train" transform="translate(500 ${RAIL - 22})">` +
    '<rect x="-4" y="2" width="428" height="16" rx="7" fill="#ff2bd6" opacity=".2"/>' +
    '<rect width="420" height="20" rx="6" fill="#10122a"/>' +
    '<rect x="6" y="6" width="408" height="7" rx="2" fill="#ffd6f6" opacity=".85"/>' +
    '<path d="M140 2v16M280 2v16" stroke="#10122a" stroke-width="3"/>' +
    '</g>',
  `<path d="M520 ${RAIL + 14}v8M664 ${RAIL + 14}v8M930 ${RAIL + 14}v8M1028 ${RAIL + 14}v8" stroke="#23264a" stroke-width="2"/>`,
  board(508, RAIL + 22, 168, 44),
  tube(lettering('ARCADE', 522, RAIL + 31, 0.42, 7), NEON.magenta, 'fk2'),
  board(918, RAIL + 22, 122, 44),
  tube(lettering('RAIN', 932, RAIL + 31, 0.42, 7), NEON.cyan, 'fk1'),
  '<ellipse cx="800" cy="470" rx="90" ry="22" fill="url(#gC)"/>',
  '<rect x="796" y="420" width="8" height="160" fill="url(#door)" opacity=".7"/>',
  '<ellipse cx="800" cy="410" rx="180" ry="70" fill="url(#gM)" opacity=".8"/>',
  tube('M650 410A150 40 0 1 0 950 410A150 40 0 1 0 650 410', NEON.cyan, 'ring', 0.55),
  tube('M700 410A100 26 0 1 0 900 410A100 26 0 1 0 700 410', NEON.magenta, 'ring ringB', 0.55),
  tube('M800 352L826 410L800 468L774 410Z', NEON.violet, 'pulse', 0.7),
].join('')

// Light the signs throw onto the walls around them.
const spill = [
  [286, 240, 95, 150, 'gM'],
  [290, 354, 55, 34, 'gA'],
  [129, 510, 160, 140, 'gM'],
  [1314, 290, 85, 215, 'gC'],
  [1481, 221, 115, 105, 'gV'],
  [1470, 380, 95, 85, 'gM'],
  [1481, 550, 160, 70, 'gA'],
  [1415, 800, 75, 80, 'gC'],
]
  .map(([cx, cy, rx, ry, id]) => `<ellipse cx="${cx}" cy="${cy}" rx="${rx}" ry="${ry}" fill="url(#${id})"/>`)
  .join('')

// Window light smeared down the wet street.
const smears = new Map()
for (let k = 0; k < 170; k++) {
  const color = windowColor()
  const x = Math.round(between(60, W - 60))
  const depth = rand()
  const h = Math.round(between(8, 30) * (1 + depth))
  smears.set(color, (smears.get(color) ?? '') + `M${x} ${STREET + 4 + Math.round(depth * 70)}h${r1(between(1.5, 3))}v${h}h-2z`)
}
const smearPaths = [...smears].map(([color, d]) => `<path class="refl" d="${d}" fill="${color}" opacity=".2"/>`).join('')

far.tops.forEach(roof => {
  if (rand() < 0.12) masts += `M${Math.round(roof.x)} ${roof.top}V${roof.top - Math.round(between(16, 40))}`
})

// A few windows that switch on and off on their own slow clocks.
let livingWindows = ''
for (let k = 0; k < 14; k++) {
  const roof = mid.tops[Math.floor(rand() * mid.tops.length)]
  const x = Math.round(roof.x - roof.w / 2 + 8 + rand() * Math.max(4, roof.w - 20))
  const y = Math.round(roof.top + 20 + rand() * (STREET - roof.top - 60))
  const duration = Math.round(between(19, 53))
  livingWindows += `<rect class="lw" x="${x}" y="${y}" width="4" height="7" fill="${windowColor()}" opacity=".7" style="animation-duration:${duration}s;animation-delay:-${Math.round(rand() * duration)}s"/>`
}

// ---------------------------------------------------------------------------
// The near buildings and their signs.

const nearLeft = 'M-40 1000V110H250V1000Z'
const nearRight = 'M1352 1000V70H1640V1000Z'
let nearWindows = ''
for (const [x0, x1, top] of [
  [-30, 236, 140],
  [1366, 1630, 100],
]) {
  for (let y = top; y < STREET - 20; y += 22) {
    for (let x = x0; x < x1; x += 16) {
      if (rand() < 0.07) nearWindows += `M${x} ${y}h8v12h-8z`
    }
  }
}

const signs = []
const reflect = []

// Left: 电子 on a vertical board, 24H beneath it, and a billboard on the wall.
signs.push(board(256, 150, 60, 168), board(262, 330, 54, 46))
signs.push(`<path d="M250 160h6v6h-6zM250 300h6v6h-6zM250 340h12v6h-12z" fill="#23264a"/>`)
signs.push(tube(hanzi('电', 263, 166, 0.58) + hanzi('子', 263, 236, 0.58), NEON.magenta, 'fk1'))
signs.push(tube(lettering('24H', 270, 344, 0.3, 4), NEON.amber, 'fk3', 0.8))
reflect.push([286, 34, NEON.magenta[0]], [289, 24, NEON.amber[0]])

const BB = { x: 30, y: 420, w: 198, h: 180 }
signs.push(
  `<rect x="${BB.x}" y="${BB.y}" width="${BB.w}" height="${BB.h}" fill="url(#bb)"/>`,
  `<g clip-path="url(#bbClip)"><rect class="scan" x="${BB.x}" y="${BB.y - 40}" width="${BB.w}" height="40" fill="url(#bbScan)"/></g>`,
  `<path d="M${BB.x} ${BB.y + 128}h${BB.w}M${BB.x + 20} ${BB.y + 146}h70M${BB.x + 20} ${BB.y + 158}h110" stroke="#ff9cf0" stroke-width="2" opacity=".35"/>`,
  tube(`M${BB.x} ${BB.y}h${BB.w}v${BB.h}h-${BB.w}z`, NEON.magenta, 'pulse', 0.6),
  tube(lettering('NEON', BB.x + 35, BB.y + 22, 0.6, 8), NEON.cyan, 'fk2'),
  tube(lettering('NOIR', BB.x + 35, BB.y + 72, 0.6, 8), NEON.magenta, 'fk1', 0.9),
)
reflect.push([BB.x + BB.w / 2, BB.w * 0.8, NEON.magenta[0]])

// Right: HOTEL down a vertical board, 雨 on the wall, an eye, NOODLE and a lit doorway.
signs.push(board(1284, 118, 60, 336))
signs.push(`<path d="M1344 130h8v6h-8zM1344 430h8v6h-8z" fill="#23264a"/>`)
const hotel = 'HOTEL'
;[...hotel].forEach((ch, k) => {
  signs.push(tube(lettering(ch, 1301, 134 + k * 62, 0.62, 0), NEON.cyan, ch === 'T' ? 'fk3' : 'fk2'))
})
reflect.push([1314, 40, NEON.cyan[0]])

signs.push(board(1420, 160, 122, 122))
signs.push(tube(hanzi('雨', 1437, 177, 1.1), NEON.violet, 'pulse'))
reflect.push([1481, 70, NEON.violet[0]])

signs.push(
  tube('M1428 380A42 42 0 1 0 1512 380A42 42 0 1 0 1428 380', NEON.magenta, 'fk1'),
  tube('M1442 380Q1470 358 1498 380Q1470 402 1442 380Z', NEON.magenta, 'fk1', 0.8),
  `<circle cx="1470" cy="380" r="6" fill="#ffd6f6"/>`,
)
reflect.push([1470, 60, NEON.magenta[0]])

signs.push(board(1370, 520, 222, 60))
signs.push(tube(lettering('NOODLE', 1400, 535, 0.5, 8), NEON.amber, 'fk2'))
reflect.push([1481, 150, NEON.amber[0]])

signs.push(`<rect x="1392" y="752" width="46" height="93" fill="url(#door)"/>`, tube('M1392 845V752H1438V845', NEON.cyan, '', 0.6))
reflect.push([1415, 46, NEON.cyan[0]])

// ---------------------------------------------------------------------------
// The wet street: broken reflections under every sign, shimmering slowly.

const reflections = new Map()
for (const [x, w, color] of reflect) {
  let d = reflections.get(color) ?? ''
  for (let k = 0; k < 15; k++) {
    const y = STREET + 6 + k * 9.5 + rand() * 3
    const width = w * between(0.35, 1.1) * (1 - k * 0.03)
    const cx = x + between(-10, 10)
    d += `M${r1(cx - width / 2)} ${r1(y)}h${r1(width)}v${r1(between(1.4, 3))}h-${r1(width)}z`
  }
  reflections.set(color, d)
}
let streetGlints = ''
for (let k = 0; k < 90; k++) {
  const x = Math.round(between(0, W))
  const y = Math.round(between(STREET + 8, H - 4))
  streetGlints += `M${x} ${y}h${Math.round(between(6, 28))}v1.6h-${Math.round(between(6, 28))}z`
}

// Rain that stays put, for when the shader isn't running: faint, slanted.
let still = ''
for (let k = 0; k < 240; k++) {
  const x = Math.round(between(-40, W + 40))
  const y = Math.round(between(-20, H))
  const len = Math.round(between(18, 44))
  still += `M${x} ${y}l${r1(-len * 0.16)} ${len}`
}

// Flying cars: a dark hull, a light strip, a headlight and a trail.
function car(id, y, flip, scale, color) {
  const hull = 'M0 0Q6 -6 22 -6L44 -6Q54 -6 56 0Q54 6 44 6L22 6Q6 6 0 0Z'
  return (
    `<g class="${id}" transform="translate(${flip ? 1060 : 960} ${y})">` +
    `<g transform="scale(${flip ? -scale : scale} ${scale})">` +
    `<path d="M-150 0L0 0" stroke="url(#trail)" stroke-width="2.2"/>` +
    `<path d="M58 0L190 -16L190 16Z" fill="url(#headbeam)"/>` +
    `<path d="${hull}" fill="#0b0c18" stroke="#2b3060" stroke-width=".8"/>` +
    `<path d="M14 2L48 2" stroke="${color}" stroke-width="1.4"/>` +
    `<circle cx="57" cy="0" r="2.3" fill="#effcff"/><circle cx="0" cy="0" r="1.9" fill="#ff3355"/>` +
    '</g></g>'
  )
}

// ---------------------------------------------------------------------------

const css = [
  '.t{fill:none;stroke-linecap:round;stroke-linejoin:round}',
  '.fk1{animation:fk 7.3s infinite}',
  '.fk2{animation:fk 11.1s infinite;animation-delay:-4s}',
  '.fk3{animation:fk 5.9s infinite;animation-delay:-2s}',
  '@keyframes fk{0%,91%,100%{opacity:1}94%{opacity:.5}}',
  '.pulse{animation:pulse 4.2s ease-in-out infinite alternate}',
  '@keyframes pulse{from{opacity:.72}to{opacity:1}}',
  '.bl{animation:bl 2.8s ease-in-out infinite}',
  '@keyframes bl{0%,100%{opacity:.2}50%{opacity:1}}',
  '.lw{animation:lw 31s steps(1) infinite}',
  '@keyframes lw{0%{opacity:.7}55%{opacity:0}}',
  '.refl{animation:refl 5.5s ease-in-out infinite alternate}',
  '@keyframes refl{from{opacity:.55}to{opacity:1}}',
  '.d1{animation:d1 80s ease-in-out infinite alternate}',
  '@keyframes d1{from{transform:translateX(-70px)}to{transform:translateX(70px)}}',
  '.d2{animation:d2 64s ease-in-out infinite alternate}',
  '@keyframes d2{from{transform:translateX(60px)}to{transform:translateX(-60px)}}',
  '.sA{transform-box:view-box;transform-origin:430px 780px;animation:sA 17s ease-in-out infinite alternate}',
  '@keyframes sA{from{transform:rotate(-14deg)}to{transform:rotate(10deg)}}',
  '.sB{transform-box:view-box;transform-origin:1150px 790px;animation:sB 23s ease-in-out infinite alternate}',
  '@keyframes sB{from{transform:rotate(12deg)}to{transform:rotate(-9deg)}}',
  '.scan{animation:scan 4s linear infinite}',
  '@keyframes scan{from{transform:translateY(0)}to{transform:translateY(220px)}}',
  '.c1{animation:c1 29s linear infinite}',
  '@keyframes c1{0%{transform:translate(-260px,214px);opacity:0}4%,96%{opacity:1}100%{transform:translate(1860px,176px);opacity:0}}',
  '.c2{animation:c2 41s linear infinite;animation-delay:-14s}',
  '@keyframes c2{0%{transform:translate(1900px,292px);opacity:0}4%,96%{opacity:1}100%{transform:translate(-300px,318px);opacity:0}}',
  '.c3{animation:c3 23s linear infinite;animation-delay:-6s}',
  '@keyframes c3{0%{transform:translate(-200px,122px);opacity:0}4%,96%{opacity:1}100%{transform:translate(1820px,104px);opacity:0}}',
  '.train{animation:train 26s linear infinite}',
  '@keyframes train{0%{transform:translate(-520px,618px)}40%,100%{transform:translate(1700px,618px)}}',
  '.ring path{stroke-dasharray:46 18;animation:ring 1.6s linear infinite}',
  '.ringB path{animation-direction:reverse}',
  '@keyframes ring{to{stroke-dashoffset:-64}}',
  '@media (prefers-reduced-motion: reduce){.fk1,.fk2,.fk3,.pulse,.bl,.lw,.refl,.d1,.d2,.sA,.sB,.scan,.c1,.c2,.c3,.train,.ring path{animation:none}}',
].join('')

const defs = [
  '<linearGradient id="sky" x1="0" y1="0" x2="0" y2="1">',
  '<stop offset="0" stop-color="#03040a"/><stop offset=".42" stop-color="#0a0c1d"/><stop offset=".64" stop-color="#1b0f2f"/>',
  '<stop offset=".76" stop-color="#2c1239"/><stop offset=".86" stop-color="#0f0a19"/><stop offset="1" stop-color="#05050a"/>',
  '</linearGradient>',
  '<radialGradient id="haze" cx="50%" cy="50%" r="50%"><stop offset="0" stop-color="#ff2bd6" stop-opacity=".3"/><stop offset="1" stop-color="#ff2bd6" stop-opacity="0"/></radialGradient>',
  '<radialGradient id="hazeC" cx="50%" cy="50%" r="50%"><stop offset="0" stop-color="#00e5ff" stop-opacity=".16"/><stop offset="1" stop-color="#00e5ff" stop-opacity="0"/></radialGradient>',
  '<radialGradient id="moon" cx="50%" cy="50%" r="50%"><stop offset="0" stop-color="#c9d3ff" stop-opacity=".2"/><stop offset=".3" stop-color="#c9d3ff" stop-opacity=".08"/><stop offset="1" stop-color="#c9d3ff" stop-opacity="0"/></radialGradient>',
  '<linearGradient id="beam" x1="0" y1="1" x2="0" y2="0"><stop offset="0" stop-color="#8fe9ff" stop-opacity=".2"/><stop offset=".6" stop-color="#8fe9ff" stop-opacity=".05"/><stop offset="1" stop-color="#8fe9ff" stop-opacity="0"/></linearGradient>',
  '<linearGradient id="beamM" x1="0" y1="1" x2="0" y2="0"><stop offset="0" stop-color="#ff8ef0" stop-opacity=".16"/><stop offset=".6" stop-color="#ff8ef0" stop-opacity=".04"/><stop offset="1" stop-color="#ff8ef0" stop-opacity="0"/></linearGradient>',
  '<radialGradient id="cloud" cx="50%" cy="50%" r="50%"><stop offset="0" stop-color="#7a2f9c" stop-opacity=".5"/><stop offset="1" stop-color="#7a2f9c" stop-opacity="0"/></radialGradient>',
  ...Object.entries({ gM: '#ff2bd6', gC: '#00e5ff', gA: '#ffae2e', gV: '#a35bff' }).map(
    ([id, color]) => `<radialGradient id="${id}" cx="50%" cy="50%" r="50%"><stop offset="0" stop-color="${color}" stop-opacity=".3"/><stop offset="1" stop-color="${color}" stop-opacity="0"/></radialGradient>`,
  ),
  '<linearGradient id="banner" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#a35bff" stop-opacity=".55"/><stop offset="1" stop-color="#ff2bd6" stop-opacity=".25"/></linearGradient>',
  '<linearGradient id="bannerC" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#00e5ff" stop-opacity=".45"/><stop offset="1" stop-color="#2b6cff" stop-opacity=".2"/></linearGradient>',
  '<linearGradient id="streetGlow" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ff2bd6" stop-opacity=".18"/><stop offset=".55" stop-color="#ff2bd6" stop-opacity="0"/></linearGradient>',
  '<linearGradient id="far" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#23275a"/><stop offset="1" stop-color="#0c0d22"/></linearGradient>',
  '<linearGradient id="mid" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#121531"/><stop offset="1" stop-color="#07080f"/></linearGradient>',
  '<linearGradient id="fogA" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#6b2a8f" stop-opacity="0"/><stop offset=".65" stop-color="#6b2a8f" stop-opacity=".3"/><stop offset="1" stop-color="#6b2a8f" stop-opacity="0"/></linearGradient>',
  '<linearGradient id="fogB" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ff2bd6" stop-opacity="0"/><stop offset=".6" stop-color="#ff2bd6" stop-opacity=".12"/><stop offset="1" stop-color="#ff2bd6" stop-opacity="0"/></linearGradient>',
  '<linearGradient id="street" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#0d0e1c"/><stop offset="1" stop-color="#030307"/></linearGradient>',
  '<linearGradient id="bb" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#3a0d4f"/><stop offset=".55" stop-color="#1a0f3f"/><stop offset="1" stop-color="#05253a"/></linearGradient>',
  '<linearGradient id="bbScan" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#00e5ff" stop-opacity="0"/><stop offset="1" stop-color="#00e5ff" stop-opacity=".22"/></linearGradient>',
  `<clipPath id="bbClip"><rect x="${BB.x}" y="${BB.y}" width="${BB.w}" height="${BB.h}"/></clipPath>`,
  '<linearGradient id="door" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#00e5ff" stop-opacity=".15"/><stop offset="1" stop-color="#00e5ff" stop-opacity=".45"/></linearGradient>',
  '<linearGradient id="trail" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#ff2bd6" stop-opacity="0"/><stop offset="1" stop-color="#ff2bd6" stop-opacity=".6"/></linearGradient>',
  '<linearGradient id="headbeam" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#dff8ff" stop-opacity=".28"/><stop offset="1" stop-color="#dff8ff" stop-opacity="0"/></linearGradient>',
  '<radialGradient id="calm" cx="50%" cy="47%" r="50%"><stop offset="0" stop-color="#05060c" stop-opacity=".5"/><stop offset="1" stop-color="#05060c" stop-opacity="0"/></radialGradient>',
  '<radialGradient id="vignette" cx="50%" cy="50%" r="75%"><stop offset=".6" stop-color="#000000" stop-opacity="0"/><stop offset="1" stop-color="#000000" stop-opacity=".4"/></radialGradient>',
]

const reflectionPaths = [...reflections].map(([color, d]) => `<path class="refl" d="${d}" fill="${color}" opacity=".28"/>`).join('')

const SCENE = [
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMid slice">`,
  `<style>${css}</style>`,
  `<defs>${defs.join('')}</defs>`,
  `<rect width="${W}" height="${H}" fill="url(#sky)"/>`,
  '<ellipse cx="800" cy="700" rx="1000" ry="300" fill="url(#haze)"/>',
  '<ellipse cx="1360" cy="640" rx="420" ry="220" fill="url(#hazeC)"/>',
  '<circle cx="1215" cy="135" r="190" fill="url(#moon)"/>',
  '<circle cx="1215" cy="135" r="38" fill="#dfe5ff" opacity=".5"/>',
  '<ellipse cx="1215" cy="146" rx="150" ry="11" fill="#0a0c1d" opacity=".45"/>',
  '<g class="d2" opacity=".55"><ellipse cx="300" cy="70" rx="520" ry="70" fill="url(#cloud)"/><ellipse cx="1060" cy="34" rx="620" ry="64" fill="url(#cloud)"/><ellipse cx="760" cy="168" rx="420" ry="38" fill="url(#cloud)"/></g>',
  '<g class="sA"><path d="M426 780L434 780L505 -140L375 -140Z" fill="url(#beam)"/></g>',
  '<g class="sB"><path d="M1146 790L1154 790L1232 -140L1078 -140Z" fill="url(#beamM)"/></g>',
  `<path d="${far.d}" fill="url(#far)"/>`,
  windowPaths(farWindows, [0.14, 0.24, 0.34]),
  '<g class="d1"><rect x="-200" y="560" width="2000" height="240" fill="url(#fogA)"/></g>',
  car('c3', 122, false, 0.55, '#00e5ff'),
  `<path d="${masts}" stroke="#1c2040" stroke-width="2"/>`,
  `<path d="${mid.d}" fill="url(#mid)"/>`,
  windowPaths(midWindows, [0.38, 0.58, 0.85]),
  livingWindows,
  lights,
  roofSigns,
  edges,
  banners,
  overpass,
  car('c1', 214, false, 0.9, '#00e5ff'),
  car('c2', 292, true, 0.8, '#ff2bd6'),
  '<g class="d2"><rect x="-200" y="760" width="2000" height="130" fill="url(#fogB)"/></g>',
  `<rect x="0" y="${STREET}" width="${W}" height="${H - STREET}" fill="url(#street)"/>`,
  `<rect x="0" y="${STREET}" width="${W}" height="${H - STREET}" fill="url(#streetGlow)"/>`,
  `<path d="${streetGlints}" fill="#2a2e58" opacity=".45"/>`,
  smearPaths,
  reflectionPaths,
  `<path d="${nearLeft}" fill="#05060b"/><path d="${nearRight}" fill="#05060b"/>`,
  spill,
  `<path d="${nearWindows}" fill="#ffb35c" opacity=".16"/>`,
  '<path d="M250 110V1000M1352 70V1000" stroke="#ff2bd6" stroke-width="1.2" opacity=".22"/>',
  '<path d="M120 110V40M1500 70V10" stroke="#1c2040" stroke-width="2.5"/>',
  '<circle class="bl" cx="120" cy="40" r="3" fill="#ff3355"/><circle class="bl" cx="1500" cy="10" r="3" fill="#ff3355" style="animation-delay:-1.3s"/>',
  ...signs,
  `<path d="${still}" stroke="#a9b8ff" stroke-width="1" opacity=".07"/>`,
  `<rect width="${W}" height="${H}" fill="url(#vignette)"/>`,
  '</svg>',
].join('')

// ---------------------------------------------------------------------------
// Hidden scene one: a holographic whale crossing the sky, right to left.

const WHALE_BODY = 'M0 6C10 -20 70 -50 170 -54C280 -58 380 -38 452 -10L470 -6L470 8L452 12C380 36 280 54 170 52C90 50 30 36 0 6Z'
const WHALE_TAIL = 'M466 0C480 -6 500 -30 540 -62C548 -40 536 -16 522 0C536 16 548 40 540 62C500 30 480 6 466 0Z'
const WHALE_FIN = 'M150 36C176 70 214 102 262 118C238 88 214 60 196 42Z'
const WHALE_LINES = 'M20 16C70 34 120 42 180 46M28 26C78 42 128 50 186 52M100 -40C200 -52 320 -42 430 -14'
let motes = ''
for (let k = 0; k < 22; k++) {
  const x = Math.round(between(480, 760))
  const y = Math.round(between(-46, 46))
  motes += `<circle class="em" cx="${x}" cy="${y}" r="${r1(between(1, 2.6))}" fill="#9ff8ff" style="animation-delay:-${r1(rand() * 4)}s"/>`
}
const holoLine = (d, w = 1) =>
  `<path class="t" d="${d}" stroke="#00e5ff" stroke-width="${r1(7 * w)}" opacity=".16"/>` +
  `<path class="t" d="${d}" stroke="#7df9ff" stroke-width="${r1(2.2 * w)}" opacity=".6"/>` +
  `<path class="t" d="${d}" stroke="#e6feff" stroke-width="${r1(0.9 * w)}"/>`
const WHALE = [
  '<defs><pattern id="whaleScan" width="8" height="5" patternUnits="userSpaceOnUse"><rect width="8" height="1.3" fill="#7df9ff"/></pattern></defs>',
  '<style>',
  '.ew{animation:ew 34s linear 1 both}',
  '@keyframes ew{0%{transform:translate(1760px,230px);opacity:0}6%{opacity:1}92%{opacity:1}100%{transform:translate(-760px,170px);opacity:0}}',
  '.eb{animation:eb 7s ease-in-out infinite alternate}',
  '@keyframes eb{from{transform:translateY(-16px) rotate(-1.5deg)}to{transform:translateY(16px) rotate(1.5deg)}}',
  '.et{transform-box:fill-box;transform-origin:0% 50%;animation:et 3.6s ease-in-out infinite alternate}',
  '@keyframes et{from{transform:rotate(-8deg)}to{transform:rotate(8deg)}}',
  '.ef{transform-box:fill-box;transform-origin:10% 5%;animation:ef 5s ease-in-out infinite alternate}',
  '@keyframes ef{from{transform:rotate(-7deg)}to{transform:rotate(9deg)}}',
  '.em{animation:em 3.2s ease-in-out infinite alternate}',
  '@keyframes em{from{opacity:.15}to{opacity:.9}}',
  '@media (prefers-reduced-motion: reduce){.ew,.eb,.et,.ef,.em{animation:none}}',
  '</style>',
  '<g class="ew" transform="translate(620 210)"><g class="eb">',
  `<path d="${WHALE_BODY}" fill="#00e5ff" opacity=".07"/>`,
  `<path d="${WHALE_BODY}" fill="url(#whaleScan)" opacity=".32"/>`,
  `<path class="t" d="${WHALE_BODY}" stroke="#ff2bd6" stroke-width="1.4" opacity=".35" transform="translate(5 -3)"/>`,
  holoLine(WHALE_BODY),
  holoLine(WHALE_LINES, 0.6),
  `<g class="ef"><path d="${WHALE_FIN}" fill="url(#whaleScan)" opacity=".3"/>${holoLine(WHALE_FIN, 0.8)}</g>`,
  `<g class="et"><path d="${WHALE_TAIL}" fill="url(#whaleScan)" opacity=".3"/>${holoLine(WHALE_TAIL, 0.9)}</g>`,
  '<circle cx="52" cy="4" r="3.2" fill="#e6feff"/>',
  motes,
  '</g></g>',
].join('')

// Hidden scene two: the billboard is taken over, the city pulses, and the moon becomes an eye.
const SIGNAL = [
  '<style>',
  '.fk1,.fk2,.fk3,.pulse{animation:sw 2.8s ease-in-out infinite alternate}',
  '@keyframes sw{from{opacity:.35}to{opacity:1}}',
  '.sx1{animation:ap .5s steps(1) both}.sx2{animation:ap 1.2s steps(1) both}.sx3{animation:ap 1.9s steps(1) both}',
  '@keyframes ap{from{opacity:0}to{opacity:1}}',
  '.gl{animation:gl 2.4s steps(1) infinite}',
  '@keyframes gl{0%{transform:translate(0,0)}25%{transform:translate(3px,0)}50%{transform:translate(-2px,1px)}75%{transform:translate(1px,-1px)}}',
  '.mo{transform-box:fill-box;transform-origin:50% 50%;animation:mo 14s linear infinite}',
  '@keyframes mo{to{transform:rotate(360deg)}}',
  '.mi{transform-box:fill-box;transform-origin:50% 50%;animation:mo 9s linear infinite reverse}',
  '@media (prefers-reduced-motion: reduce){.fk1,.fk2,.fk3,.pulse,.sx1,.sx2,.sx3,.gl,.mo,.mi{animation:none}}',
  '</style>',
  `<rect x="${BB.x}" y="${BB.y}" width="${BB.w}" height="${BB.h}" fill="#0a0614"/>`,
  tube(`M${BB.x} ${BB.y}h${BB.w}v${BB.h}h-${BB.w}z`, NEON.cyan, '', 0.6),
  '<g class="gl">',
  `<g class="sx1">${tube(lettering('HELLO,', BB.x + 22, BB.y + 22, 0.42, 7), NEON.magenta)}</g>`,
  `<g class="sx2">${tube(lettering('NIGHT', BB.x + 22, BB.y + 72, 0.42, 7), NEON.cyan)}</g>`,
  `<g class="sx3">${tube(lettering('CODER', BB.x + 22, BB.y + 122, 0.42, 7), NEON.cyan)}</g>`,
  '</g>',
  '<circle cx="1215" cy="135" r="38" fill="#ff2bd6" opacity=".35"/>',
  `<g class="mo">${tube('M1215 75A60 60 0 1 0 1215 195A60 60 0 1 0 1215 75', NEON.magenta, '', 0.7)}</g>`,
  '<g class="mi"><circle cx="1215" cy="135" r="48" fill="none" stroke="#00e5ff" stroke-width="2" stroke-dasharray="14 10" opacity=".8"/></g>',
  '<path d="M1185 135Q1215 112 1245 135Q1215 158 1185 135Z" fill="#05060b" stroke="#ffd6f6" stroke-width="1.6"/>',
  '<circle cx="1215" cy="135" r="7" fill="#00e5ff"/>',
].join('')

// ---------------------------------------------------------------------------

const here = dirname(fileURLToPath(import.meta.url))
const out = join(here, '..', 'hooks', 'scene.js')
writeFileSync(
  out,
  [
    '// scene.js: written by tools/make-scene.mjs. Change that file and run it again, not this one.',
    '',
    '/** The backdrop: a rainy neon city at night. */',
    `export const SCENE = ${JSON.stringify(SCENE)}`,
    '',
    '/** Drawn over the city when the whale surfaces. */',
    `export const WHALE = ${JSON.stringify(WHALE)}`,
    '',
    '/** Drawn over the city when the transmission comes in. */',
    `export const SIGNAL = ${JSON.stringify(SIGNAL)}`,
    '',
  ].join('\n'),
)
const sizes = [SCENE.length, SCENE.length + WHALE.length, SCENE.length + SIGNAL.length]
console.log(`scene ${sizes[0]}, with whale ${sizes[1]}, with signal ${sizes[2]} characters (limit 131072)`)
console.log(`wrote ${out}`)

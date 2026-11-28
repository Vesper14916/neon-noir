// Neon Noir's shader: rain on the GPU, a neon light that follows the pointer,
// and a ripple for every press. Drawn over the city scene and added to it.
//
// Kept gentle on purpose: the rain is faint except where the light catches it,
// each press sends out one ring that is gone within a second, and nothing
// swings from light to dark more than a few times a second.

import {
  abs,
  clamp,
  exp,
  floor,
  fract,
  length,
  mix,
  picture,
  pointers,
  shader,
  sin,
  smoothstep,
  step,
  time,
  values,
  vec2,
  vec3,
  vec4,
} from 'claude-code/shader'

// 1 while an easter egg plays, eased by the app.
const mod = values({ egg: [0, 1] })

const hash = (x: number, y: number) => fract(sin(x * 127.1 + y * 311.7) * 43758.5453)

// One sheet of rain: thin slanted streaks `scale` points apart, falling at `speed`.
const rain = (x: number, y: number, scale: number, speed: number, seed: number) => {
  const slanted = x + y * 0.16
  const column = floor(slanted / scale)
  const h = hash(column, seed)
  const across = abs(fract(slanted / scale) - 0.25 - h * 0.5) * scale
  const line = smoothstep(1.1, 0.0, across)
  const fall = y / (scale * 7) + time * speed * (0.75 + h * 0.5) + h * 13
  const along = fract(fall)
  const dash = smoothstep(0.0, 0.08, along) * smoothstep(0.45, 0.08, along)
  const shown = step(0.45, hash(column + 0.5, floor(fall) + seed))
  return line * dash * shown
}

const light = picture(p => {
  const at = p.point
  let glow = vec3(0)
  let lit = 0

  for (const q of pointers) {
    const fade = 1 - clamp(q.gone, 0, 1)
    const d = length(vec2(at - q.at))

    if (q.down < 0.5) {
      // The hovering pointer is a neon lamp: magenta at the left, cyan at the right,
      // with a thin horizontal flare through it like a lens catching the light.
      const hue = mix(vec3(1.0, 0.16, 0.82), vec3(0.0, 0.88, 1.0), clamp(q.where.x, 0, 1))
      const halo = exp(-d / 230) * 0.16 + exp(-d / 46) * 0.2
      const flare = exp(-abs(at.y - q.at.y) / 1.6) * exp(-abs(at.x - q.at.x) / 300) * 0.28
      glow = vec3(glow + (hue * halo + vec3(0.55, 0.9, 1.0) * flare) * fade)
      lit = lit + exp(-d / 260) * fade
    } else {
      // A press: one bright ring racing outward, gone within a second.
      const radius = q.age * 560
      const off = (d - radius) / 5
      const ring = exp(-off * off) * clamp(1 - q.age, 0, 1)
      const flash = exp(-d / 26) * clamp(0.25 - q.age, 0, 0.25)
      glow = vec3(glow + vec3(0.35, 0.95, 1.0) * ring * 0.8 + vec3(1.0, 0.2, 0.85) * flash)
      lit = lit + ring * 2
    }
  }

  // Two sheets of rain, faint until the light catches them.
  const drops = rain(at.x, at.y, 26, 3.4, 1) + rain(at.x, at.y, 13, 2.6, 7) * 0.55
  const wet = vec3(0.62, 0.74, 1.0) * drops * (0.045 + clamp(lit, 0, 1.5) * 0.15)

  // While an easter egg plays: a slow holographic scan sweeping down the window.
  const sweep = fract(time * 0.09)
  const band = exp(-abs(p.uv.y - (1 - sweep)) * 28) * mod.egg
  const holo = vec3(0.0, 0.9, 1.0) * band * 0.12 + vec3(0.6, 0.1, 0.9) * mod.egg * 0.025

  return vec4(vec3(glow + wet + holo), 0)
})

export default shader({ fps: 60, passes: [light] })

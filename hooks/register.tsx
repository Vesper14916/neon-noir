import type { EngineInterface, Register, ThemeColors, ThemeSetArgs, ThemeStyle, Timer } from 'claude-code'

import { makeColors } from './make-colors.js'
import { SCENE, SIGNAL, WHALE } from './scene.js'

// Neon Noir: a rainy city at night. Magenta and cyan on blue-black, signs that
// buzz, rain the pointer's light catches, and something hidden in the sky.

const SCENE_NAME = 'neon-noir'

const { theme, problems } = makeColors({
  label: 'Neon Noir',
  only: 'dark',
  roles: { accent: '#00d8ff', danger: '#ff3d4a', success: '#22f08a', warning: '#ffcf3a', pro: '#ff2bd6' },
  dark: {
    gray: {
      anchors: {
        'surface-0': '#07080f',
        'surface-1': '#0c0e1a',
        'surface-2': '#111426',
        'surface-3': '#13162a',
        'text-primary': '#e9f2ff',
        'text-secondary': '#b4c0de',
        'text-muted': '#8d99bb',
      },
    },
    git: {
      added: '#2bf08c',
      removed: '#ff4d6a',
      modified: '#ffcf3a',
      merged: '#d27dff',
      closed: '#ff4d6a',
      conflicting: '#ff9a3c',
      draft: '#8d99bb',
    },
  },
})

const colors: ThemeColors = {
  ...theme,
  inputs: {
    dark: {
      ...theme.inputs.dark,
      'bg-user-message': '#150a1d',
      'text-user-message': '#fdeaff',
      'bg-assistant-message': '#0a1220',
      'text-assistant-message': '#e6f3ff',
    },
  },
}

// A message panel with two corners cut off, a thin neon edge and bright corner ticks.
// The edge colors are kept dim enough that the words stay readable on them;
// the glow comes from the shadow, which follows the cut outline.
function panel(cutTopLeft: boolean, fill: `#${string}`, edge: `#${string}`, tick: `#${string}`) {
  const shape = cutTopLeft ? 'M14 0H64V50L50 64H0V14Z' : 'M0 0H50L64 14V64H14L0 50Z'
  const corners = cutTopLeft ? 'M0 14L14 0M64 50L50 64' : 'M50 0L64 14M14 64L0 50'

  return {
    vector: {
      viewBox: 64,
      slice: 18,
      paths: [
        { d: shape, color: fill },
        { d: shape, strokeWidth: 1.2, color: edge },
        { d: corners, strokeWidth: 3, color: tick },
      ],
    },
  }
}

const style: ThemeStyle = {
  Text: { fontFamily: ['code'] },
  Heading: { fontFamily: ['code'], fontWeight: 'bold', letterSpacing: 1.2, color: '#bff7ff' },
  UserMessage: {
    color: 'text-user-message',
    backgroundColor: 'bg-user-message',
    fill: panel(false, '#150a1d', '#c0189f', '#d61cb0'),
    shadow: { blur: 16, color: '#ff2bd666' },
    paddingX: 18,
    paddingY: 12,
  },
  AssistantMessage: {
    color: 'text-assistant-message',
    backgroundColor: 'bg-assistant-message',
    fill: panel(true, '#0a1220', '#007f9c', '#008fb0'),
    shadow: { blur: 14, color: '#00e5ff38' },
    paddingX: 18,
    paddingY: 12,
  },
  ToolUse: {
    fontFamily: ['code'],
    color: '#8fe9ff',
    backgroundColor: '#0a0f1cf0',
    borderColor: '#0b6f86',
    radius: 2,
    paddingX: 10,
    paddingY: 4,
  },
}

const look: ThemeSetArgs = {
  colors,
  overrideColorScheme: 'dark',
  // Thin glass: the city stays sharp enough to read through every panel.
  backdrop: { scene: SCENE_NAME, glass: { blur: 4, tint: '#06070d', opacity: 0.35 } },
}

// The easter eggs, drawn over the city for a while and then gone.
type Egg = 'whale' | 'signal'

const EGG_SCENE: Record<Egg, string> = {
  whale: SCENE.replace('</svg>', `${WHALE}</svg>`),
  signal: SCENE.replace('</svg>', `${SIGNAL}</svg>`),
}
const EGG_MS: Record<Egg, number> = { whale: 36_000, signal: 22_000 }
const EGG_STATUS: Record<Egg, string> = {
  whale: '◢◤ something vast is moving above the rain',
  signal: '◢◤ incoming transmission',
}
// Scene names that draw an egg outright, for tests and previews.
const NAMED: Record<string, Egg | null> = {
  [SCENE_NAME]: null,
  [`${SCENE_NAME}-whale`]: 'whale',
  [`${SCENE_NAME}-signal`]: 'signal',
}

// `drawn` turns true once an app draws the city, so a terminal session stays quiet.
type Sky = { egg: Egg | undefined; waiting: Timer | undefined; clicks: number[]; drawn: boolean }

// From time to time, on its own: somewhere between three and eight minutes.
function later($: EngineInterface, sky: Sky) {
  sky.waiting?.cancel()
  sky.waiting = $.clock.after((3 + Math.random() * 5) * 60_000, () => surface($, sky))
}

function surface($: EngineInterface, sky: Sky, kind?: Egg) {
  if (sky.egg !== undefined || !sky.drawn) {
    return
  }
  const shown: Egg = kind ?? (Math.random() < 0.5 ? 'whale' : 'signal')
  sky.egg = shown
  sky.waiting?.cancel()
  $.ui.invalidate('ui.render')
  $.ui.status(EGG_STATUS[shown])
  $.clock.after(EGG_MS[shown], () => {
    sky.egg = undefined
    $.ui.invalidate('ui.render')
    $.ui.status(undefined)
    later($, sky)
  })
}

export const register: Register = on => {
  const sky: Sky = { egg: undefined, waiting: undefined, clicks: [], drawn: false }

  on('session.start', async ($, e, next) => {
    // While building: the line that would stop Desktop painting these colors.
    const unpainted = problems.find(line => line.startsWith("Desktop won't paint"))

    if (unpainted !== undefined) {
      $.ui.toast(unpainted)
    }

    // A build that doesn't take `style` refuses the whole set, so try without it.
    for (const attempt of [{ ...look, style }, look]) {
      try {
        await $.theme.set(attempt)
        break
      } catch (error) {
        $.ui.log(`neon-noir: ${String(error)}`)
      }
    }
    later($, sky)

    return next(e)
  })

  on('ui.render', { component: 'Backdrop' }, ($, e, next) => {
    const named = NAMED[e.props.scene]

    if (named === undefined || (e.surface !== 'desktop' && e.surface !== 'mobile')) {
      return next(e)
    }
    sky.drawn = true
    const shown = named ?? sky.egg
    const { Shader, Svg } = $.ui.resolve(e)

    return (
      <Shader module="./neon.ts" values={{ egg: shown === undefined ? 0 : 1 }}>
        <Svg
          source={shown === undefined ? SCENE : EGG_SCENE[shown]}
          alt="A rainy neon city at night, seen between two towers of glowing signs"
        />
      </Shader>
    )
  })

  // Clicks on the bare backdrop: the moon looks back, and a quick triple click wakes the sky.
  on('ui.pointer', async ($, e, next) => {
    if (e.scene === SCENE_NAME) {
      const now = await $.clock.now()
      sky.clicks = [...sky.clicks.filter(t => now - t < 3000), now]

      if (e.x > 0.68 && e.x < 0.86 && e.y < 0.28) {
        surface($, sky, 'signal')
      } else if (sky.clicks.length >= 3) {
        sky.clicks = []
        surface($, sky)
      }
    }

    return next(e)
  })

  // Some words carry further than others.
  on('prompt.submit', ($, e, next) => {
    if (e.command === undefined) {
      if (/\bwhales?\b|鲸/i.test(e.text)) {
        surface($, sky, 'whale')
      } else if (/\b(neon|cyberpunk)\b|霓虹|赛博/i.test(e.text)) {
        surface($, sky, 'signal')
      }
    }

    return next(e)
  })
}

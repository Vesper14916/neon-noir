import { expect, test } from 'claude-code/testing'

const GLASS = { blur: 4, tint: '#06070d', opacity: 0.35 }

test('the look is set at session start, messages restyled', async ($, on) => {
  const sets: object[] = []

  // Stands for the engine: records each set and answers that a client draws it.
  on('theme.set', (_, e) => {
    sets.push(e)

    return { value: { isDrawn: true, requestId: 'neon-noir' } }
  })
  on('session.start', (_, e) => ({ cwd: e.cwd }))

  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })

  // One set, the first and fullest: nothing in it was refused.
  expect(sets).toHaveLength(1)
  expect(Object.keys(sets[0] ?? {}).sort()).toEqual(['backdrop', 'colors', 'overrideColorScheme', 'style'])
})

test('the city, and both hidden scenes, draw under the shader on desktop and mobile', async $ => {
  for (const scene of ['neon-noir', 'neon-noir-whale', 'neon-noir-signal']) {
    for (const surface of ['desktop', 'mobile'] as const) {
      const ui = await $.ui.mount({
        plugin: 'neon-noir',
        surface,
        component: 'Backdrop',
        props: { scene, plugin: 'neon-noir', glass: GLASS, overrideColorScheme: 'dark' },
      })

      // Rejects with the refusal if the surface won't draw what the hook returned.
      expect(await ui.drawn()).toMatchObject({ type: 'Shader' })
      expect(await ui.find({ type: 'Svg' })).toBeDefined()
      await ui.unmount()
    }
  }
})

test('another scene is left alone', async $ => {
  const ui = await $.ui.mount({
    plugin: 'neon-noir',
    surface: 'desktop',
    component: 'Backdrop',
    props: { scene: 'someone-elses', plugin: 'other', glass: false },
  })

  expect(await ui.find({ type: 'Shader' })).toBeUndefined()
  await ui.unmount()
})

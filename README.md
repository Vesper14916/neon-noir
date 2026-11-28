# Neon Noir

A cyberpunk look for Claude Code in the desktop app: a rainy city at night, in magenta and cyan on blue-black. It is dark-only.

- **The city:** a hazy moon, searchlights, flying cars, an elevated train line under a holographic ring, neon signs (电子, HOTEL, 雨, NOODLE, ARCADE, RAIN) that buzz and flicker, and a wet street holding their reflections. It fills the whole window behind thin glass, and messages sit in solid panels so text stays readable.
- **The GPU layer** (`hooks/neon.ts`): rain falls across the window. Your pointer is a neon lamp, magenta on the left and cyan on the right, with a lens flare, and the rain lights up as it passes through it. Every click sends out a ripple.
- **Messages:** monospace type in cut-corner panels with neon edges, magenta for yours and cyan for Claude's.
- **Something hidden:** it turns up now and then on its own, and there's more than one way to call it. The spoilers are at the bottom of `hooks/register.tsx`.

## Changing it

- Colors and message style: `hooks/register.tsx`.
- The city: `tools/make-scene.mjs`. Run `node tools/make-scene.mjs` afterwards to rewrite `hooks/scene.js`.
- Rain, pointer light and ripples: `hooks/neon.ts`.
- Checks: `claude plugin validate .` and `claude plugin test .` from this folder.

With reduced motion on, the city holds still and the GPU layer is off.

## Install

At the prompt of a terminal session:

```
/plugin install neon-noir --marketplace Vesper14916/neon-noir
```

From a shell:

```
claude plugin install neon-noir --marketplace Vesper14916/neon-noir
```

In the desktop app, where `/plugin` does not run: click + next to the prompt box, then Plugins, Add marketplace with `Vesper14916/neon-noir`, then Add plugin.

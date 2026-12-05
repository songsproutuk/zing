# Zing

![Zing on a phone](docs/zing-phone.png)

A colourful one-tap hopping game.

Play it live: [zing.stashxyz.workers.dev](https://zing.stashxyz.workers.dev)

A cheerful round character hops up through gaps in moving bands of colour. Slip through a gap to score. Touch a band, or drop off the bottom, and the run is over. It is built for a phone held upright, and it plays with a mouse or a keyboard too.

Made by [Sprout Studio](https://github.com/songsproutuk). Built with Grok Bot and Grok Build.

## How to play

- **Phone:** tap anywhere to hop.
- **Mouse:** click to hop.
- **Keyboard:** Space, W, or the Up arrow hops. Enter or Space starts a game and plays again. M mutes the sound.

The speaker in the corner mutes the sound. The first gaps are wide. Later ones sway faster, and the sky shifts colour as the score climbs.

## Features

- One tap, click, or key press to hop
- Moving colour bands with gaps you have to thread
- A colour burst each time you score
- Colours that change as the score rises
- Best score and mute choice saved in the browser
- A start screen and a game-over screen with play again
- Portrait phones and desktop, with no account, ads, or tracking

## Tech

- [TypeScript](https://www.typescriptlang.org/) and [Vite](https://vite.dev/)
- Canvas for the game, and the Web Audio API for the sound
- [Fredoka](https://fonts.google.com/specimen/Fredoka) and [Titan One](https://fonts.google.com/specimen/Titan+One), self-hosted with Fontsource

There is no backend. `npm run build` writes a static site to `dist/`.

## Run it locally

```bash
npm install
npm run dev
```

Vite prints a local address. Open it in a browser.

```bash
npm test
npm run build
npm run preview
```

The tests check collisions, scoring, and that each gap stays open long enough to be fair.

## Font licences

The game code is [MIT](LICENSE). The fonts are not, and this MIT licence does not cover them.

Both faces are under the [SIL Open Font License 1.1](https://openfontlicense.org/open-font-license-official-text/). They stay under that licence when the site is built.

- **Fredoka** — Copyright 2016 The Fredoka Project Authors (https://github.com/hafontia/Fredoka-One)
- **Titan One** — Copyright (c) 2011 Rodrigo Fuenzalida (hello@rfuenzalida.com), with Reserved Font Name "Titan One"

## Made by Sprout Studio

[github.com/songsproutuk](https://github.com/songsproutuk)

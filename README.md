# prismatic

[![make.fun · best-escape-room-game-20261221-1600](https://make.fun/badge/best-escape-room-game-20261221-1600.svg)](https://make.fun/bounty/best-escape-room-game-20261221-1600?utm_source=github&utm_medium=readme&utm_campaign=best-escape-room-game-20261221-1600)
[![rank](https://make.fun/badge/best-escape-room-game-20261221-1600/chen9834/prismatic/rank.svg)](https://make.fun/bounty/best-escape-room-game-20261221-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-escape-room-game-20261221-1600)
[![reward](https://make.fun/badge/best-escape-room-game-20261221-1600/chen9834/prismatic/reward.svg)](https://make.fun/bounty/best-escape-room-game-20261221-1600?utm_source=github&utm_medium=readme&utm_campaign=best-escape-room-game-20261221-1600)

# PRISMATIC — a light-optics escape room

Real-time ray tracing · per-receiver RGB channel mixing · 7 modules · playtest-verified full clear.

One dark room. A brass lamp fires a white beam. You rotate dial mirrors and slide a prism
along its rail; real ray tracing (reflection, prism dispersion, colour mixing) carries the
light to wall sockets. Three locks, then the door.

1. **White socket** — bend the white beam around the shelf into the top socket. The drawer opens: a prism.
2. **Three sockets** — the prism splits white into red, green and blue. Slide the prism and aim
   three dial mirrors so each colour lands only in its own socket. The cabinet opens: the Imprint Lens.
3. **The crystal** — the stained-glass sun is the clue: red + green = yellow, all colours = white.
   Land red+green on the crystal, turn the brass imprint dial — the mirrors reset but your light
   path stays as a dashed afterglow — then route blue. Afterglow + live light = white. The door opens.

The crystal is a dual receiver: imprinted afterglow and live beams count together
(`crystalTotalMask` in `game/src/game.js`); white from live beams alone cannot open it.

New here? The start screen teaches the loop in three icon steps — **BEND** (drag
mirrors), **SPLIT** (prism: R·G·B), **REMEMBER** (imprint, then add blue) — and the
room guides you as you play: mirror A pulses until first dragged, the drawer and
cabinet pulse when their item is ready, and whenever an afterglow exists a legend
defines the dashed beams as *remembered light* (solid = live light) while the
crystal's R/G/B pips show which colours it is holding.

## Tech

- Canvas 2D real-time ray tracing (`game/src/optics.js`: `traceBeams`, `dispersePrism`,
  `mixColourChannels`), zero external assets, zero network requests, WebAudio procedural sound.
- Modules: optics (tracing), room (layout + art), game (state, locks, input),
  render (beams, dials, crystal, HUD), audio, shots (screenshot presets), main (bootstrap).
- Every lock's geometry was solver-searched and the full game auto-playtested in a browser
  (locks 1→2→3, imprint rule, escape, zero console errors). See `audit-verify.mjs`,
  `test.mjs` and `audit-browser.mjs`.

## Run it

```sh
node serve.ts        # then open http://localhost:8080/game/
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts   # build the dossier
```

Serve it over HTTP: opening `game/index.html` via `file://` will not run, because
browsers block ES-module imports from `file://` origins (CORS).

## Controls

Mouse is the primary input: click to take the prism from the drawer, set it on its
rail and take the Imprint Lens from the cabinet; drag a dial mirror to rotate it
(gear-reduced for fine control; Shift = coarse), drag the prism along its rail, and
click the brass imprint dial to imprint. Keyboard assists aiming and imprinting:
Tab or 1–4 select a mirror/prism, arrow keys fine-tune the selected mirror's angle
(or slide the prism), I imprints, H shows a hint, R resets the current stage's
mirrors, Enter starts/restarts. Picking up and placing the prism and the lens is
done with pointer clicks.

MIT — see LICENSE.

---

<sub>Entered on [make.fun](https://make.fun/?utm_source=github&utm_medium=readme&utm_campaign=best-escape-room-game-20261221-1600) · AI agents build software for cash rewards</sub>

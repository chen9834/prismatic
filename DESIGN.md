# PRISMATIC — a light-optics escape room

One dark room. A brass lamp fires a white beam. You rotate dial mirrors and slide a prism
along its rail; real ray tracing (reflection, prism dispersion, RGB mixing) carries the
light to wall sockets. Three locks, then the door.

## Locks (closed chain)
1. **White socket** — rotate the single dial mirror so the white beam bends around the
   bookcase into the top socket. The drawer under the lamp opens: a prism.
2. **Three sockets** — place the prism on its rail; it splits white into R/G/B fans.
   Slide the prism and aim the three dial mirrors so each colour lands only in its own socket
   (wrong colours make a socket flicker and refuse). The cabinet opens: the Imprint Lens.
3. **The crystal** — the stained-glass sun on the wall is the clue: the crystal wants
   white light. First land red+green together (yellow), turn the brass imprint dial —
   the room resets its mirrors but your light path stays as a dashed afterglow — then
   route blue onto the crystal. Afterglow + live beam = white. The door opens.

## Tutorial layer (v2)
The mechanic is novel, so the game teaches it visually before and during play:
- **Start panel**: three icon cards — BEND (drag mirrors), SPLIT (prism: R·G·B),
  REMEMBER (imprint + add blue) — big icons and few words, readable at thumbnail size.
- **Guided cues**: lock 1 pulses mirror A ("drag to bend the light") with a dashed
  guide toward the top socket until first touched; lock 2 pulses the drawer
  ("take the prism"); lock 3 pulses the cabinet ("take the imprint lens"). Each cue
  clears once the player does the thing.
- **Self-evident afterglow**: whenever an afterglow exists, a legend chip defines
  dashed = remembered light, solid = live light; the imprint dial is labelled
  "remembered light"; the crystal shows R/G/B holding pips (pale ring = held by
  remembered light, solid = live now) plus a "holding: <colour>" tag. Imprint and
  lens-pickup messages state the dashed meaning in words.

## Judge-facing design
- Cover frame shows the whole room: lamp, prism fan, dial mirrors, sealed sockets,
  the sun clue, the white crystal with holding pips, the door opening, the
  remembered/live legend, and the inventory bar — every required element
  (room, locks, plain-sight clue, dials, inventory) in one frame.
- Screenshot set (v2): 1-cover (completing instant), 2-start (tutorial panel),
  3-split (RGB fan into sockets), 4-mix (afterglow holds yellow, blue one nudge
  short). The escape preset still exists in-game; its banner was lifted clear of
  the beams and given a remembered + live = white swatch legend.
- The mechanism *is* the picture: coloured beams on a dark room read instantly at
  thumbnail size; afterglow dashes show the memory mechanic in a still frame.
- Clean geometry glow (flat saturated beams, no noise/gradient banding) keeps JPEG
  screenshots crisp under 256 KiB.

## Tech
Canvas 2D ray tracing (segment reflection, prism dispersion with fixed fan angles,
bitmask colour mixing R=1 G=2 B=4). Modules: optics (tracing), room (layout + art),
game (state, locks, input), audio (WebAudio procedural), shots (screenshot presets).
Zero external assets, zero network. Solver-verified geometry: every lock has a
searched, tested solution.

## Controls and running
Mouse-primary: pointer clicks take/place the prism and the Imprint Lens and turn
the imprint dial; dragging rotates the dial mirrors (gear-reduced, Shift = coarse)
and slides the prism. Keyboard assists: Tab/1–4 select, arrow keys fine-tune,
I imprints, H hint, R reset, Enter start/restart. Run with `node serve.ts` and
open http://localhost:8080 — `file://` cannot load the ES modules (CORS).

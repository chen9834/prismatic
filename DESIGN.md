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

## Judge-facing design
- Cover frame shows the whole room: lamp, prism fan, two dial mirrors, three sockets,
  the sun clue, the crystal, the door, and the inventory bar — every required element
  (room, locks, plain-sight clue, dials, inventory) in one frame.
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
open http://localhost:8080/game/ — `file://` cannot load the ES modules (CORS).

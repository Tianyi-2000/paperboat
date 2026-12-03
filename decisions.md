# Decisions

Newest first. Each entry: options → what was chosen → why (Tianyi's own words where they exist). Suggestions from Claude are labelled **(Claude's suggestion)**.

---

## D19 — The loading page is 97 % opaque, not 100 % (2026-12-03) **(Claude's suggestion)**
- Chrome stops drawing a fully covered canvas, which made the calibration behind the loading page measure frames twice as cheap as they really are (I21). At 97 % over the dark table colour the game behind is invisible to the eye, but Chrome keeps drawing it and the measurement is honest.

## D18 — A paper loading page with a little man rowing (2026-12-03)
- Tianyi: *"there's a loading page (same art style), and the loading bar is like a little man in the boat rowing … so they know its moving, cuz they might just close it when the page is freezed"*.
- How **(Claude's choices)**:
  - The page is inline in `index.html`, so it shows before the 1 MB game script arrives.
  - It is a cream paper card on upstream's dark table: a little rowing boat moves along a dotted route toward a lighthouse as the download progresses, with paper wave strips sliding underneath.
  - Everything moves with CSS transforms on HTML layers, so it keeps moving even while the page is busy compiling. (Animations inside an SVG would freeze.)
  - Progress is real (bytes of finished files vs. a total that Vite writes into the page), then "folding the islands" (set-up), then a short calibration (D17).
  - Never a silent freeze: "slow seas, still rowing…" after 15 s without progress, and on an error or a 90 s hang, "the boat ran aground" with a try-again button.

## D17 — Automatic quality: lower resolution first, then effects (2026-12-03) **(Claude's suggestion)**
- Options: hand-tune the sea shader / pick a fixed lower default / **measure each device and step down a ladder until it's smooth**.
- Chosen: a governor walks a 6-rung ladder (high@2× → high@1.5× → med@1.25× → med@1× → low@1× → low@0.75×) whenever the median frame is over 19 ms (more than 33 ms: two rungs). It only steps down within a session (no flicker), and remembers the rung per browser; the next visit starts one rung better and settles behind the loading page. After each step it compiles every shader in the scene at once, behind the loading page. `?quality=` still forces a fixed level.
- Plus a measured shader trim: open-sea pixels skip the ground print, the lily-pad maths and the twin fetch (50 → 60 fps at fixed "med" on the 2× screen; the plan's keep-gate was ≥ 10 %).
- Why: the cost is per pixel and depends on the screen and GPU (I19); a 2× laptop and a 1× desktop need different settings, and one tuned shader wouldn't fix both.

## D16 — Publish: commit, push, GitHub Pages from `main` (2026-12-03)
- Tianyi: *"commit and push it, turn on github pages"*.
- How **(Claude's choices)**: commit on `sea`, push it, then fast-forward the fork's `main` to `sea`. The Pages workflow that came with upstream only deploys from `main`, and we can't edit workflows (I7). Turn on Actions for the fork and set Pages to "GitHub Actions". The page is retitled **Paperboat**, with credit and its share links pointing at our own URL, not upstream's site.
- URL: https://tianyi-2000.github.io/paperboat/

## D15 — The chart fills a 3 × 3 patch of cells around the boat (2026-12-03) **(Claude's suggestion)**
- Upstream marks only the cell under the walker as explored. A one-cell-wide strip looked thin on a sea chart, and from a boat you see the water around you. "Explored" counts grow faster as a result.

## D14 — Sea cells on the chart are painted from the island field (2026-12-03) **(Claude's suggestion)**
- Shallow to deep blue by distance from land, a sand rim, grass. Island tiles keep upstream's thumbnails.

## D13 — Lighthouses are a new module beside the lanterns (2026-12-03) **(Claude's suggestion)**
- Options: put lamp meshes into island tiles so upstream's `lanterns.js` finds them / **a separate `game/lighthouses.js`**.
- Chosen: separate. Lanterns are tied to lamp meshes inside the baked tiles (no Blender pipeline, I3). Lighthouses save through the same `progress.light()`, so they count as "Lanterns" on the chart and play the same chime. At most one per 7 × 7-cell region, always on a beach the boat can reach.

## D12 — "Drifting bottles" are upstream's paper keepsakes floating on the water (2026-12-03) **(Claude's suggestion)**
- Options: draw a new bottle piece / **reuse the five biome keepsakes (pressed leaf, fossil shell, snowflake, blossom, feather) + the night star, floating**.
- Chosen: reuse for now. Upstream's collection screen, counts and per-biome sets work unchanged; a bottle drawing can be added later if Tianyi wants one (it touches upstream's frozen catalogue).

## D11 — The boat floats ON the page, not in it (2026-12-03) **(Claude's suggestion)**
- The page is opaque. A keel below it would make the page's water show through INSIDE the hull. So the keel sits 2 cm above the printed water (`sea.boat.float`), and bobbing never takes it below.

## D10 — Sea cells reuse the meadow's printed base (2026-12-03) **(Claude's suggestion)**
- Options: a new painted sea texture / a flat colour / **the meadow tile with every prop removed**.
- Chosen: meadow base. The island grass on coast cells then matches the island tiles exactly (the page shader repaints both with the same ground tone), and we need no new art (I3).

## D9 — One island field drives both the picture and the collision (2026-12-03) **(Claude's suggestion)**
- Options: draw coasts in the shader with its own noise / per-tile coast models / **one field computed in JS, uploaded as a texture**.
- Chosen: JS computes a signed-distance-like field (`seagen.field`). The boat collides against it directly; `book.js` writes the same numbers into a half-float texture (16 texels per tile) that the water shader reads. What you see and what you bump into come from the same numbers.

## D8 — Archipelago tuning: many mid-size islands, one guaranteed island at the start (2026-12-03) **(Claude's suggestion)**
- First try (island size 24) gave big continents ~30 units apart: 20 s of empty sea at the start. Now size 15 and threshold 0.6, plus an extra island 8 units up-screen of the start and open water in a 5-unit circle round it. Checked over 8 seeds: 11–42 island tiles within 6 cells of the start.
- Island tiles: every upstream tile whose edges are all grass, plus tiles with ONE lane (houses, church, manor, watchtower, camps...), which are turned so the lane runs down to the beach. Streets and rivers are left out (they need neighbours that continue them). Ponds are left out too. No two identical tiles side by side.

## D7 — Camera stays north-up for now (2026-12-03) **(Claude's suggestion)**
- Options: fixed north-up camera (as upstream) / camera slowly turns to follow the bow.
- Chosen: fixed north-up first, re-evaluate after the first sea trial.
- Why: a rotating camera may show the book edges at odd angles and fight the "cards turn to face the camera" logic. Rudder controls under a fixed camera feel like tank controls, which is fine at slow boat speeds.

## D6 — Upwind is slow, never stopped (2026-12-03) **(Claude's suggestion)**
- Options: realistic no-go zone (dead upwind = 0 speed, must tack) / soft curve (upwind keeps ~35 % speed).
- Chosen: soft curve, with a config switch `sea.sail.noGo` to turn on the hard no-go zone later.
- Why: keep it cozy like the original walking toy; tacking can be added once the world is fun to sail.

## D5 — Sail settings are 3 steps, not hold-to-accelerate (2026-12-03) **(Claude's suggestion)**
- W/S step the sail between 0 furled / 1 half / 2 full. You don't have to hold a key the whole trip.

## D4 — Controls: rudder + throttle + wind (2026-12-02)
- Options: arrow keys + inertia (Claude recommended) / **rudder + throttle + wind** / click to sail there.
- Chosen by Tianyi: **rudder + throttle + wind** — A/D rudder, W/S sail (throttle), and a slowly turning wind decides how fast each heading is.

## D3 — Waves: paper-theatre wave strips (2026-12-02)
- Options: **paper-theatre cut-paper wave strips + printed water** / flat printed water only / real 3D displaced sea.
- Chosen by Tianyi: paper-theatre strips — rows of scalloped cut-paper waves stand up around the boat and sway, like stage scenery.

## D2 — World: endless sea, islands pop up (2026-12-02)
- Options: **endless sea + islands pop up from the page** / same + dock and walk on islands / one fixed hand-made sea chart.
- Chosen by Tianyi: endless sea, islands fold up out of the page as the boat comes near; the boat cannot go ashore.

## D1 — Game loop: sailing + light goals (2026-12-02)
- Options: **sailing + light goals** / pure cozy sailing / quests and deliveries between islands.
- Chosen by Tianyi: sail freely; light lighthouses by sailing past, fish up drifting bottles, chart the sea on the Tab map (re-uses upstream's lantern / scrap / atlas-map systems).

## D0 — Fork papertrails, make "a little boat in the ocean" in its paper art style (2026-12-02)
- Tianyi: *"lets start with https://github.com/xikhar/papertrails, based on what they have, lets fork it and do something fun but it like lilttle boat in the ocean and its gonna be this art style."*
- Read as: keep papertrails' pop-up paper-book look; replace the walking traveller with a boat and the land world with a sea.
- Architecture **(Claude's suggestion)**: keep the renderer / materials / post / day-night / life / audio / map / loop; replace only (1) the player with `src/player/boat.js` and (2) the WFC land generator with a sea generator. Reason: the paper look lives in `materials.paper()` + post, so code-built meshes (boat, waves, lighthouse) get it for free; the WFC can't express a sea (only grass/path/river edges, 95 of 96 option slots used).

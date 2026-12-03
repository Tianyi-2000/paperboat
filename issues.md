# Issues

Newest first. Status: **open** / **worked around** / **fixed** / **accepted**.

---

## I22 — First time a new kind of thing appears, one short hitch (first visit only) (2026-12-03) — open
Counting compiled shader programs in the dev build showed one ~0.3 s hitch where 22 programs compiled at once, about 6 s into sailing (something new came into view). Chrome caches compiled shaders on disk, so repeat visits don't have it. `renderer.compile()` behind the loading page only covers what already exists then; lighthouses and keepsakes are created later. Possible fix: build one of each, hidden, before the hand-off.

## I21 — The loading page made the quality calibration lie (2026-12-03) — fixed
With the opaque loading page covering the game, Chrome skips drawing the hidden canvas. The same scene measured 17.6 ms per frame covered and 32–40 ms uncovered (36.7 ms with a 97 % cover). So calibration picked rung 0 and the governor then stepped down after the hand-off: a 1.2 s freeze and a run of 30 fps frames on first visits. Fix: the loading page background is 97 % opaque. With it, first visits run at 60 fps from the hand-off (≤ 2 slow frames in 6 s, max 27.5 ms), the same as repeat visits.

## I20 — Too many keepsakes floating at sea (2026-12-03) — fixed
Upstream's density (0.42 of cells may hold a piece) assumes only ~40 % of them find open ground, about 1 piece per 7 cells. At sea nearly every candidate cell is open water, so the screen was dotted with maple leaves. Sea density is now 0.14 (`sea.game.scrapDensity`).

## I19 — Choppy frame rate on 2× (Retina) screens (2026-12-03) — fixed (D17 + shader trim)
Tianyi: *"the fps is a bit weird feel like the frame is not continuous"*. Measured in Chrome at a MacBook-like 1512×945 CSS × 2 (3024×1890 px), sailing:

| setup | fps | median frame |
|---|---|---|
| sea, quality high (the default) | ~18 | 56 ms |
| original walking game, high | ~29 | 32 ms |
| sea, med | ~49 | 20 ms |
| sea, low | 60 | 16.7 ms |

At 1× density everything holds 60 fps, so my first "60 fps" check (I6) was misleading. Turning off the water mirror pass or the wave strips changes nothing; the cost is per pixel: "high" draws 5.7 M pixels with 4× MSAA plus AO, depth-of-field and bloom, and at sea almost every pixel also runs the water shader. The game loop uses a variable timestep and cell crossings cause no hitches.

Fixes:
1. **Shader trim**: deep-sea pixels (island field < −0.6) skip the ground print, the lily-pad maths and the twin-layer fetch, which open water paints over anyway. At fixed "med" on the 2× screen this took the sea from 50 to 60 fps (frames over 20 ms: ~205 → ~12 in 8 s). The plan's gate was ≥ 10 %, so it stays. The sea looks identical.
2. **Governor (D17)**. Result on the 2× screen:

   | mode | before | after | settled rung |
   |---|---|---|---|
   | sea | 18 fps | 60 fps (median 16.7 ms, p90 17.6 ms) | med, 1.25× |
   | walking | 29 fps | ~50 fps (median 16.9 ms) | med, 1.25× |

   At 1× it stays on rung 0 (high) at 60 fps.
3. **Hand-off** (I21): the loading page stays up while the governor settles, and all existing shaders are compiled behind it (`renderer.compile`), so the steps and compiles happen out of sight. Production build at 2×, cold first visit, 6 s of sailing right after the loading page fades: 60 fps, p90 17.4 ms.

## I18 — Pages workflow warns that Node 20 actions are deprecated (2026-12-03) — accepted
The deploy run succeeded, with an annotation that `actions/checkout@v4`, `setup-node@v4`, `configure-pages@v5`, `upload-artifact@v4` and `deploy-pages@v4` target Node 20 and are forced onto Node 24. Upstream's workflow; updating it needs a token with `workflow` scope (I7). Harmless for now.

## I17 — A boat can't reach lamps inside islands (2026-12-03) — accepted
Lamps on island tiles (cottage doors, posts) are mostly further inland than the 1.6 catch radius. Lighthouses are the sea's lamps; lamps near a beach can still be caught from the water.

## I16 — Sound not tuned for the sea yet (2026-12-03) — open
The bow splash reuses upstream's 'water' footstep voice, and the ambience is still the land loop. Headless screenshots are muted, so this needs Tianyi's ears: listen and say what feels off.

## I15 — Islands read sandy, not green (2026-12-03) — accepted (asked Tianyi)
Measured the screenshots: island ground at sea ≈ rgb(188,154,82), the walking game's ground ≈ rgb(204,175,102). It's the same upstream ground tone; it only looks sandier next to teal water instead of green bushes. Left as is; whether islands should be greener is a taste question for Tianyi (in WALKTHROUGH.zh.md).

## I14 — No touch controls at sea (2026-12-03) — open
Upstream supports tap-to-walk; the helm is keyboard only (A/D, W/S). Phones can't sail yet.

## I13 — Collectible scraps still spawn on land (2026-12-03) — fixed
At sea `game/scraps.js` places them on open water (island field < −0.3) and the pick radius is 0.6 (D12).

## I12 — Tab map drew sea cells as meadow thumbnails (2026-12-03) — fixed
Confirmed on screen (a green L-shaped patch). Sea cells are now painted from the island field (D14).

## I11 — Boat spawned facing south, away from the first island (2026-12-03) — fixed
The spawn search tried headings starting at 0 (= south). Now it starts at north (up the screen).

## I10 — "First island" came out as a sandbar with no tiles (2026-12-03) — fixed
The bump was too weak and not centred on a cell, so no cell was land all the way through. Stronger bump centred on cell (3, −4). See D8.

## I9 — Port/starboard naming was backwards (2026-12-03) — fixed
In three.js a model facing +Z has its local +x on its LEFT (port). The sailing maths was right, but the comment and test said starboard. `scripts/test-sailing.mjs` caught it.

## I8 — Claude-in-Chrome extension not connected (2026-12-03) — worked around
Screenshots are taken with headless Chrome driven by `playwright-core` from a scratch folder instead (WebGL works with the GPU flags). Nothing about this is in the repo.

## I7 — GitHub token has no `workflow` scope (2026-12-03) — accepted
Pushing a change to `.github/workflows/*` would be rejected. We don't touch the Pages workflow. Also: GitHub disables Actions on forks by default, so nothing deploys until Tianyi turns Pages on.

## I6 — The water mirror pass runs every frame at sea (2026-12-03) — accepted for now
`render/water.js renderReflection` redraws the scene with a mirrored camera whenever any water cell is on screen, which at sea is always. Measured 60 fps (vsync cap) in headless Chrome at 1400×800, quality high, with the waves, wake and lighthouses on. Kept; `?quality=low` already turns the mirror off. Recheck on a weaker machine or a phone.

## I5 — A boat is faster than the pop-up (2026-12-03) — open
Tiles rise within `REVEAL_RADIUS` = 3 tiles, tuned for walking at 1.15 units/s. A sailing boat outruns it. Plan: raise the reveal radius / forward bias at sea, and cap boat speed (~2 units/s).

## I4 — Water is a wall in the engine (2026-12-03) — open
`world.clearance()` returns −0.05 on water (`src/world/world.js` ~1234) and `isWalkable` = clearance > 0. The player, click-to-walk A*, scraps, animals and the spawn search all use it. The boat needs the inverse ("water is free, land blocks").

## I3 — No asset pipeline in the repo (2026-12-03) — accepted
`tiles.glb` and the painted `atlas.webp` were made with Blender scripts (`tools/blender/build_assets.py`) that are not in the repo. We can't paint new cards in the same style. New things (boat, sail, waves, lighthouse) are built in code with `materials.paper()`; existing cards (ducks, rocks, palms, reeds, birds, stone_tower) are reused.

## I2 — No coast / beach / sea tiles (2026-12-03) — open
The only water tiles are river pieces, pond, oasis and frozen pond. Shores exist only inside a tile's own baked print. The sea generator must draw coasts itself (island field → shader).

## I1 — The WFC can't express a sea (2026-12-03) — accepted (we replace it)
Edges are only grass / path / river and the solver is capped at 96 tile options with 95 used (`src/world/wfc.js`, `src/core/models.js`). We write our own sea generator instead of extending it.

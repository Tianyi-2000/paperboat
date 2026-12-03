# Progress

One entry per working session, newest first.

---

## Session 1 — 2026-12-02 / 03: fork, the boat, the sea, waves, lighthouses

**Did**
- Read papertrails (Three.js + Vite, MIT) and asked Tianyi four design questions (decisions D1–D4).
- Forked to **github.com/Tianyi-2000/paperboat**; all work is on branch **`sea`** (nothing committed or pushed yet).
- **Phase 0**: dev server runs (`npm run dev` → http://127.0.0.1:5273/); logs created.
- **Phase 1, the boat**: paper sailboat built in code, the traveller sitting at the stern; sailing maths with wind, sail steps and rudder; 10 checks in `scripts/test-sailing.mjs` (all pass).
- **Phase 2, the sea**: island generator in place of the WFC; island tiles fold up from the page; the shader prints sea, depth bands, surf and beaches from one island field; the boat collides with the shore.
- **Phase 3, the paper-theatre sea**: scalloped cut-paper wave strips that fold up around the boat and sway like a stage wave machine; a wake of cream chevrons; wind streaks.
- **Phase 4, light goals**: lighthouses that fold up on beaches and light when you sail past (with a night beam); upstream's keepsakes floating on the water; the Tab chart paints the sea and charts a 3 × 3 patch around the boat.
- Checked: `npm run build` passes; 60 fps in headless Chrome; `?walk=1` still gives the original game unchanged.
- **Published** (Tianyi: "commit and push it, turn on github pages"): committed on `sea`, fast-forwarded `main`, pushed both. Actions and Pages are on for the fork; the deploy run passed. **Live: https://tianyi-2000.github.io/paperboat/**: opened in headless Chrome, the boat sails, no console errors (D16).
- Screenshots: `docs/shots/2026-12-03-*.jpg`.

**Changed**
- New: `src/player/{boat,sailing,helm}.js`, `src/world/seagen.js`, `src/render/waves.js`, `src/game/lighthouses.js`, `src/core/config/sea.js`, `scripts/{test-sailing,sea-map}.mjs`.
- Edited: `main.js`, `core/config.js`, `player/controls.js`, `world/world.js`, `world/book.js`, `render/water.js`, `game/index.js`, `game/scraps.js`, `game/atlasmap.js`, `README.md`.
- Details: `architecture.md`.

**Why**: Tianyi's choices D1–D4. Everything else is labelled Claude's suggestion in `decisions.md` (D5–D15).

**How to try it**: `cd paperboat && npm run dev`, open http://127.0.0.1:5273/.
- **W / S** raise / lower the sail (3 steps), **A / D** rudder, **Tab** chart, **N** night, **M** music, **V** camera view.
- `?seed=3` another sea, `?walk=1` the original walking game, `?ghost=1` the boat ignores land.

**Stuck or waiting**
- Nothing blocking. Published; from now on, a push to `main` redeploys the site.
- Needs Tianyi: how it *feels* to sail (speed, turning, wind changes) and how it *sounds* (I16), since headless runs are muted.
- Open: I16 sound, I14 no touch controls, I5 pop-up vs boat speed (looks fine so far), I15 island colour (taste question).

**Next** (suggested, in order)
1. Tianyi plays it, then tune the feel in `src/core/config/sea.js`.
2. Sea sound: a soft wash ambience, splash and creak voices.
3. Touch: tap the left / right half of the screen for the rudder, swipe up / down for the sail.
4. (done) commit, push, GitHub Pages.

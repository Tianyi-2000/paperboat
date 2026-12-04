# Progress

One entry per working session, newest first.

---

## Session 2 — 2026-12-03: smooth frames + the rowing loading page

**End of day (where to pick up)**
- Everything from this session is live at https://tianyi-2000.github.io/paperboat/. `sea` and `main` are equal at 55dd9e6. Only this close-out note and the walkthrough refresh are uncommitted.
- The local dev server is stopped. Restart it with `npm run dev`.
- Next session starts by asking Tianyi how it felt on a real screen: smooth now? boat speed, turning, wind?
- If they don't have notes, the next job is the "Next" list below, in order.
- The measuring scripts (frame timing at 2×, cold-load timing, loading-page filmstrip) were throwaway Playwright scripts in a temp folder and are gone. To measure again, rebuild them: Chrome at 1512×945 CSS × 2, sailing for 8 s, record every frame's duration.
- **Lesson**: always check frame rate at 2× pixel density. 1× hid an 18 fps problem (I19).

**Asked**
- Tianyi: *"the fps is a bit weird feel like the frame is not continuous"*.
- Tianyi: *"there's a loading page (same art style), and the loading bar is like a little man in the boat rowing"*.

**Did**
- **Measured before changing anything** (I19). At a MacBook-like 2× screen the default "high" quality ran the sea at **~18 fps**; the original walking game ran at ~29. At 1× everything was 60, which is why my session-1 check missed it. The cost is per pixel, not the mirror pass or the waves.
- **Quality governor** (`src/render/governor.js`, D17): steps pixel density, then quality, down until the median frame is under 19 ms, and remembers the result per browser.
- **Sea shader trim**: open water skips the hidden ground print. 50 → 60 fps at a fixed setting; the plan's keep-gate was ≥ 10 %.
- **Loading page** (`index.html`, D18): a paper card where a little man rows a boat toward a lighthouse as the download progresses. It keeps moving even while the page is busy (68 distinct frames during a 3 s freeze). "Slow seas, still rowing" when slow; "the boat ran aground" + try again on errors.
- **Found and fixed** (I21): the opaque loading page made Chrome skip drawing the game, so the calibration measured too-fast frames. Now 97 % opaque (D19).
- Fewer floating keepsakes (I20: about 1 per 7 cells, like upstream).

**Result** (Chrome, 2× screen, production build)

| | before | after |
|---|---|---|
| sea | 18 fps | **60 fps** (median 16.7 ms, p90 17.4 ms), first and repeat visits, from the moment the loading page fades |
| walking | 29 fps | ~50 fps |
| 1× screen | 60 | 60 (keeps the top quality) |

- Loading page throttled to 5 Mbps: the boat moves the whole time; the game took over at ~35 s.
- **Live check after deploy** (https://tianyi-2000.github.io/paperboat/, real internet, 2× screen):
  - cold first visit: loading page 11 s, then 60 fps (p90 17.4 ms, no frame over 25 ms);
  - repeat visit: loading page 3.5 s, then 60 fps;
  - at 5 Mbps the boat moved 0 → 2 → 12 → 82 % ("folding the islands") and the game started at 30 s, no errors.
  - The bar jumps late on slow connections because the biggest files (animals.png 4.5 MB, atlas.webp 2.8 MB) finish last; making them smaller is the next step.

**Changed**
- New: `src/render/governor.js`.
- Edited: `index.html`, `vite.config.js`, `src/main.js`, `src/render/renderer.js`, `src/render/water.js`, `src/world/book.js`, `src/core/config/sea.js`.
- Screenshots: `docs/shots/2026-12-03-loading-*.jpg`, `…-auto-quality-2x.jpg`.

**Stuck or waiting**
- Needs Tianyi's eyes on a real screen: does it feel smooth now?
- Open: I22 (one short hitch the first time something new appears, first visit only), I16 (sound), I14 (touch).

**Next**
1. Tianyi checks the live site.
2. I22: build one of each thing hidden before the hand-off.
3. Make the download smaller (WebP), so the rowing is shorter.
4. Sound, touch.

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

// paperboat: automatic quality (decision D17, issue I19). Measures real frame times and walks DOWN a ladder of
// settings (CONFIG.sea.perf.ladder: pixel density first, then upstream's quality presets) until the median frame
// is under targetMs. Never steps up within a session (no flicker); the rung is remembered per browser and the next
// visit starts one rung better, settling again behind the loading page.
import { CONFIG } from '../core/config.js';

const KEY = 'paperboat:rung:v1';

/** Rung to boot with: one better than the one saved last time (0 = best when nothing is saved). */
export function bootRung() {
  const L = CONFIG.sea.perf.ladder;
  let saved = NaN;
  try { saved = parseInt(localStorage.getItem(KEY) ?? '', 10); } catch { /* private mode */ }
  return { rung: Number.isFinite(saved) ? Math.max(0, Math.min(L.length - 1, saved - 1)) : 0, saved: Number.isFinite(saved) };
}

/**
 * @param {object} o  rendererApi (createRenderer result), lights, post, materials, resize (main's resize()), precompile,
 *                    rung (starting rung; its quality preset is what the modules were created with), enabled
 */
export function createGovernor({ rendererApi, lights, post, materials, resize, precompile, rung = 0, enabled = true }) {
  const P = CONFIG.sea.perf;
  const L = P.ladder;
  let cur = Math.max(0, Math.min(L.length - 1, rung));
  let quality = L[cur].quality;
  const frames = [];
  let windowStart = 0;
  let settleUntil = 0;
  let last = 0;
  let okWindows = 0;
  let steps = 0;
  const save = () => { try { localStorage.setItem(KEY, String(cur)); } catch { /* ignore */ } };

  function apply(r) {
    const next = L[r];
    if (next.quality !== quality) {
      quality = next.quality;
      rendererApi.setQuality(quality);
      lights.setQuality(quality);
      post.setQuality(quality);
      materials.setQuality(quality);
    }
    rendererApi.setDprCap(next.dpr);
    resize();
    // compile every program now (behind the loading page, which keeps rowing on the compositor) instead of one by one
    // the first time each thing is drawn - those first-draw compiles were the hitches right after the hand-off
    if (precompile) try { precompile(); } catch { /* best effort */ }
    cur = r;
    steps++;
    save();
  }
  if (enabled) rendererApi.setDprCap(L[cur].dpr); // main calls resize() right after creating us

  return {
    get rung() { return cur; },
    get quality() { return quality; },
    get steps() { return steps; },
    /** True once a full window ran under the target (or there is nowhere left to go). */
    get settled() { return !enabled || okWindows > 0 || cur === L.length - 1; },
    /** Call once per rendered frame. */
    frame(now) {
      if (!enabled) return;
      const dt = last ? now - last : 0;
      last = now;
      // tab hidden, a long stall (tab switch, debugger), or right after a change: start a fresh window
      if (document.hidden || dt <= 0 || dt > 250 || now < settleUntil) { frames.length = 0; windowStart = now; return; }
      frames.push(dt);
      if (now - windowStart < P.windowS * 1000 || frames.length < 20) return;
      frames.sort((a, b) => a - b);
      const median = frames[frames.length >> 1];
      frames.length = 0;
      windowStart = now;
      if (median > P.targetMs && cur < L.length - 1) {
        apply(Math.min(L.length - 1, cur + (median > P.panicMs ? 2 : 1)));
        settleUntil = now + P.settleS * 1000;
        okWindows = 0;
      } else if (okWindows++ === 0) save(); // first good verdict: remember it (lets a better rung stick next visit)
    },
  };
}

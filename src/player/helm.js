// paperboat: the helm. A / D (or Left / Right) hold the rudder; W / S (or Up / Down) step the sail
// between furled, half and full (one press = one step, so you don't hold a key the whole trip).
// controls.js still owns 'input:first' (the hint fades on the first key) and the pointer; click-to-walk is off at sea.
import { CONFIG } from '../core/config.js';
import { bus } from '../core/events.js';

const PORT = new Set(['KeyA', 'ArrowLeft']);
const STARBOARD = new Set(['KeyD', 'ArrowRight']);
const MORE = new Set(['KeyW', 'ArrowUp']);
const LESS = new Set(['KeyS', 'ArrowDown']);

export function createHelm() {
  const steps = CONFIG.sea.sail.steps;
  let step = CONFIG.sea.sail.startStep ?? 1;
  let left = false;
  let right = false;
  let enabled = true;
  const out = { rudder: 0, step, x: 0, z: 0 };

  const onDown = (e) => {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    if (PORT.has(e.code)) left = true;
    else if (STARBOARD.has(e.code)) right = true;
    else if (!e.repeat && enabled && (MORE.has(e.code) || LESS.has(e.code))) {
      const next = Math.max(0, Math.min(steps.length - 1, step + (MORE.has(e.code) ? 1 : -1)));
      if (next !== step) { step = next; bus.emit('sail:step', { step }); }
    }
  };
  const onUp = (e) => {
    if (PORT.has(e.code)) left = false;
    else if (STARBOARD.has(e.code)) right = false;
  };
  const onBlur = () => { left = false; right = false; };
  window.addEventListener('keydown', onDown);
  window.addEventListener('keyup', onUp);
  window.addEventListener('blur', onBlur);

  return {
    get step() { return step; },
    /** Ignore the helm (atlas page open): rudder centres, sail setting is kept. */
    setEnabled(on) { enabled = !!on; },
    /** { rudder: -1..1 (+1 = starboard), step } */
    getInput() {
      out.rudder = enabled ? (right ? 1 : 0) - (left ? 1 : 0) : 0;
      out.step = step;
      return out;
    },
    dispose() {
      window.removeEventListener('keydown', onDown);
      window.removeEventListener('keyup', onUp);
      window.removeEventListener('blur', onBlur);
    },
  };
}

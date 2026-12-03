// paperboat: sailing maths. PURE - no three.js, no DOM, no globals - so it runs in node (scripts/test-sailing.mjs).
//
// Conventions (same as the traveller): heading h is rotation.y; the bow points along (sin h, cos h) on XZ.
// h = PI faces north (-Z, up the screen). Rudder +1 (D) turns the bow to starboard (clockwise seen from above),
// which DEcreases h. The wind vector (x, z) is the direction the air moves TO.

const TWO_PI = Math.PI * 2;
const DEG = Math.PI / 180;
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
const smoothstep = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

/**
 * Point-of-sail curve: share of the best speed reachable at `rel` radians between the bow and the downwind direction
 * (0 = run, PI/2 = beam reach, PI = dead upwind). f = a0 + a1 cos(rel) + a2 cos(2 rel), fitted through
 * f(0) = run, f(90 deg) = beamReach, f(180 deg) = upwind: smooth, fastest a little behind the beam (broad reach).
 */
export function sailFactor(rel, c) {
  const r = Math.abs(wrap(rel));
  const a1 = (c.run - c.upwind) / 2;
  const a0 = (c.run + c.upwind) / 4 + c.beamReach / 2;
  const a2 = a0 - c.beamReach;
  let f = a0 + a1 * Math.cos(r) + a2 * Math.cos(2 * r);
  if (c.noGo) f *= smoothstep(0, 12 * DEG, Math.PI - (c.noGoDeg ?? 40) * DEG - r + 6 * DEG);
  return f < 0 ? 0 : f;
}

/** Small integer hash of the seed -> [0, 1). */
function seedUnit(seed, k) {
  let h = (seed | 0) ^ (k * 0x9e3779b1);
  h = Math.imul(h ^ (h >>> 16), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}

/** Wind at time t (s) for a world seed: { angle (rad, of the TO direction, same convention as a heading), x, z, strength }. */
export function windAt(t, seed, c, out = { angle: 0, x: 0, z: 1, strength: 1 }) {
  const base = seedUnit(seed, 1) * TWO_PI;
  const p1 = seedUnit(seed, 2) * TWO_PI;
  const p2 = seedUnit(seed, 3) * TWO_PI;
  const p3 = seedUnit(seed, 4) * TWO_PI;
  const a = base
    + c.swingDeg * DEG * Math.sin((TWO_PI * t) / c.swingPeriod + p1)
    + c.wobbleDeg * DEG * Math.sin((TWO_PI * t) / c.wobblePeriod + p2);
  const g = Math.sin((TWO_PI * t) / c.gustPeriod + p3) * Math.sin((TWO_PI * t) / (c.gustPeriod * 2.3) + p1);
  out.angle = wrap(a);
  out.x = Math.sin(out.angle);
  out.z = Math.cos(out.angle);
  out.strength = 1 + c.gust * g;
  return out;
}

/** Fresh boat state. */
export function createSailState(c, heading = Math.PI) {
  return {
    heading, // rad
    speed: 0, // world units / s along the bow (never negative)
    rudder: 0, // -1 .. 1 (eased)
    step: c.startStep ?? 1, // sail setting index into c.steps
    trim: (c.steps[c.startStep ?? 1] ?? 0), // 0 .. 1, eased toward steps[step]
    rel: 0, // rad, bow vs downwind (0 = run .. PI = upwind)
    side: 1, // sign of the wind in boat-local x (+x local = PORT for a model facing +Z): the sail swings to that side
    drive: 0, // 0 .. 1: how hard the sail pulls right now (trim x wind x point of sail)
    yawRate: 0, // rad / s actually applied this step
  };
}

/**
 * Advance the boat by dt.
 * input: { rudder: -1..1 (held keys), step: sail setting index or undefined (keep) }
 * wind: windAt(...) result. Returns s (mutated). Position integration and collision are the caller's job.
 */
export function stepSailing(s, input, wind, c, dt) {
  if (!(dt > 0)) return s;
  // sail setting
  if (input && Number.isInteger(input.step)) s.step = clamp(input.step, 0, c.steps.length - 1);
  const trimTarget = c.steps[s.step] ?? 0;
  s.trim += (trimTarget - s.trim) * (1 - Math.exp(-dt / c.trimTau));

  // rudder eases toward the held key, centres when released
  const want = clamp((input && input.rudder) || 0, -1, 1);
  const rate = want === 0 ? c.rudderReturn : c.rudderRate;
  s.rudder += (want - s.rudder) * (1 - Math.exp(-rate * dt));
  if (Math.abs(s.rudder) < 1e-4 && want === 0) s.rudder = 0;

  // point of sail
  const fx = Math.sin(s.heading); const fz = Math.cos(s.heading);
  const dot = clamp(fx * wind.x + fz * wind.z, -1, 1);
  s.rel = Math.acos(dot);
  // which side the wind pushes toward, in boat-local x. Local +x = world (cos h, -sin h) = PORT (the model faces +Z, so
  // its +x is on its left); the sail swings out on the downwind side.
  const lx = wind.x * Math.cos(s.heading) - wind.z * Math.sin(s.heading);
  if (Math.abs(lx) > 0.02) s.side = lx > 0 ? 1 : -1;
  s.drive = s.trim * wind.strength * sailFactor(s.rel, c);

  // speed: quick to build, slow to coast down
  const target = c.maxSpeed * s.drive;
  const tau = target > s.speed ? c.accelTau : c.dragTau;
  s.speed += (target - s.speed) * (1 - Math.exp(-dt / tau));
  if (s.speed < 1e-4) s.speed = 0;

  // turning: the rudder only bites with water flowing past it, plus a small sculling floor
  const bite = Math.max(c.turnFloor / c.turnRate, Math.min(1, s.speed / c.turnRefSpeed));
  s.yawRate = -s.rudder * c.turnRate * bite;
  s.heading = wrap(s.heading + s.yawRate * dt);
  return s;
}

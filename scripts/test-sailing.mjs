// paperboat: checks of the pure sailing maths. Run: node scripts/test-sailing.mjs
import assert from 'node:assert/strict';
import { sea } from '../src/core/config/sea.js';
import { sailFactor, windAt, createSailState, stepSailing } from '../src/player/sailing.js';

const C = sea.sail;
const DEG = Math.PI / 180;
let n = 0;
const ok = (name, fn) => { fn(); n++; console.log('ok  ', name); };
const near = (a, b, eps = 1e-6) => Math.abs(a - b) <= eps;

ok('curve passes through run / beam reach / upwind', () => {
  assert.ok(near(sailFactor(0, C), C.run));
  assert.ok(near(sailFactor(90 * DEG, C), C.beamReach));
  assert.ok(near(sailFactor(180 * DEG, C), C.upwind));
});

ok('reaching is the fastest point of sail, upwind the slowest', () => {
  let best = 0; let bestAt = 0; let worst = 9;
  for (let d = 0; d <= 180; d++) { const f = sailFactor(d * DEG, C); if (f > best) { best = f; bestAt = d; } worst = Math.min(worst, f); }
  assert.ok(bestAt > 60 && bestAt < 110, `best at ${bestAt} deg`);
  assert.ok(near(worst, C.upwind, 1e-3), `worst ${worst}`);
});

ok('cozy upwind is never zero (D6); noGo switch makes it zero', () => {
  assert.ok(sailFactor(Math.PI, C) > 0.3);
  const hard = { ...C, noGo: true };
  assert.equal(sailFactor(Math.PI, hard), 0);
  assert.ok(sailFactor(90 * DEG, hard) > 0.9);
});

function sailFor(seconds, setup, input) {
  const s = createSailState(C, setup.heading ?? Math.PI);
  if (setup.step !== undefined) { s.step = setup.step; s.trim = C.steps[s.step]; }
  if (setup.speed !== undefined) s.speed = setup.speed;
  const wind = setup.wind;
  for (let t = 0; t < seconds; t += 1 / 60) stepSailing(s, input, wind, C, 1 / 60);
  return s;
}
const windTo = (deg) => ({ angle: deg * DEG, x: Math.sin(deg * DEG), z: Math.cos(deg * DEG), strength: 1 });

ok('beam reach is faster than heading into the wind', () => {
  // wind blows toward the east (+x, angle 90); boat heads north (PI): wind on the beam
  const beam = sailFor(20, { heading: Math.PI, step: 2, wind: windTo(90) }, { rudder: 0 });
  // boat heads west (-x, -90 deg) = straight into the wind
  const up = sailFor(20, { heading: -90 * DEG, step: 2, wind: windTo(90) }, { rudder: 0 });
  assert.ok(beam.speed > 0.9 * C.maxSpeed, `beam ${beam.speed}`);
  assert.ok(up.speed > 0.25 * C.maxSpeed && up.speed < 0.45 * C.maxSpeed, `up ${up.speed}`);
});

ok('furled sail (step 0) coasts to a stop', () => {
  const s = sailFor(25, { heading: Math.PI, step: 0, speed: C.maxSpeed, wind: windTo(90) }, { rudder: 0 });
  assert.ok(s.speed < 0.01, `speed ${s.speed}`);
});

ok('a stopped boat turns only slowly; a sailing boat turns fast', () => {
  const still = sailFor(1, { heading: Math.PI, step: 0, speed: 0, wind: windTo(90) }, { rudder: 1 });
  const moving = sailFor(1, { heading: Math.PI, step: 2, speed: C.maxSpeed, wind: windTo(90) }, { rudder: 1 });
  const turnedStill = Math.abs(Math.atan2(Math.sin(still.heading - Math.PI), Math.cos(still.heading - Math.PI)));
  const turnedMoving = Math.abs(Math.atan2(Math.sin(moving.heading - Math.PI), Math.cos(moving.heading - Math.PI)));
  assert.ok(turnedStill > 0.05, 'still boat can scull round a little');
  assert.ok(turnedMoving > 2.5 * turnedStill, `moving ${turnedMoving} vs still ${turnedStill}`);
});

ok('rudder +1 (D) turns to starboard: heading north it swings toward east', () => {
  const s = sailFor(0.6, { heading: Math.PI, step: 2, speed: C.maxSpeed, wind: windTo(90) }, { rudder: 1 });
  assert.ok(Math.sin(s.heading) > 0.1, `bow x ${Math.sin(s.heading)}`); // bow has turned toward +x
});

ok('rudder centres itself when the key is released', () => {
  const s = createSailState(C);
  s.rudder = 1;
  for (let i = 0; i < 120; i++) stepSailing(s, { rudder: 0 }, windTo(90), C, 1 / 60);
  assert.ok(Math.abs(s.rudder) < 0.06, `rudder ${s.rudder}`);
});

ok('sail swings to the side the wind blows toward', () => {
  const s = sailFor(0.1, { heading: Math.PI, step: 2, wind: windTo(90) }, { rudder: 0 });
  // heading north, wind toward east = toward the boat's starboard = boat-local -x (local +x is port)
  assert.equal(s.side, -1);
  const p = sailFor(0.1, { heading: Math.PI, step: 2, wind: windTo(-90) }, { rudder: 0 });
  assert.equal(p.side, 1);
});

ok('wind is deterministic per seed, varies over time, stays in range', () => {
  const W = sea.wind;
  const a = windAt(37, 7, W, {}); const b = windAt(37, 7, W, {});
  assert.deepEqual(a, b);
  const c = windAt(37, 8, W, {});
  assert.notEqual(a.angle, c.angle);
  let minS = 9; let maxS = 0; let swing = 0; const a0 = windAt(0, 7, W, {}).angle;
  for (let t = 0; t < 600; t += 0.5) {
    const w = windAt(t, 7, W, {});
    minS = Math.min(minS, w.strength); maxS = Math.max(maxS, w.strength);
    swing = Math.max(swing, Math.abs(Math.atan2(Math.sin(w.angle - a0), Math.cos(w.angle - a0))));
    assert.ok(near(Math.hypot(w.x, w.z), 1, 1e-9));
  }
  assert.ok(minS >= 1 - W.gust - 1e-9 && maxS <= 1 + W.gust + 1e-9);
  assert.ok(swing > 60 * DEG, `wind swings ${swing / DEG} deg in 10 min`);
});

console.log(`\n${n} checks passed`);

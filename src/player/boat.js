// paperboat: the player's paper sailboat. Drop-in replacement for player/traveller.js (same duck-typed API:
// group 'traveller-root', position, velocity, moveDir, speed, update(dt, input), teleport, canStand, canPass, groundAt,
// 'step' bus events, dispose) so camera, lights, mirror, map, lanterns, scraps and animals keep working.
//
// Hierarchy:  group (position on the water, heading)  ->  rig (bob, pitch, roll, heel)  ->  hull, mast, sail, sitter
// The motion of the swell lives on the rig only: everything that reads `position` (camera, gameplay) stays steady.
// Steering maths: player/sailing.js (pure). Input: player/helm.js ({ rudder, step }).
import * as THREE from 'three';
import { CONFIG } from '../core/config.js';
import { bus } from '../core/events.js';
import { createSailState, stepSailing, windAt, sailFactor } from './sailing.js';

const DEG = Math.PI / 180;
const TWO_PI = Math.PI * 2;
const hypot2 = (a, b) => Math.sqrt(a * a + b * b);
const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
const smoothstep = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

/** Non-indexed geometry from a list of triangles [[x,y,z],[x,y,z],[x,y,z]] (flat-shaded: every face its own normal). */
function triGeometry(tris) {
  const pos = new Float32Array(tris.length * 9);
  let i = 0;
  for (const t of tris) for (const v of t) { pos[i++] = v[0]; pos[i++] = v[1]; pos[i++] = v[2]; }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.computeVertexNormals();
  return g;
}
const lerp3 = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

/** The folded paper hull: flat bottom, two sides, pointed bow and stern tips that stand up like a newspaper boat. */
function buildHull(B, paper) {
  const L2 = B.length / 2; const W2 = B.beam / 2; const D = B.depth; const T = B.tipRise;
  const bw = W2 * 0.55; const bl = L2 * 0.46; const rl = L2 * 0.55;
  const b0 = [bw, 0, -bl]; const b1 = [-bw, 0, -bl]; const b2 = [-bw, 0, bl]; const b3 = [bw, 0, bl];
  const r0 = [W2, D, -rl]; const r1 = [-W2, D, -rl]; const r2 = [-W2, D, rl]; const r3 = [W2, D, rl];
  const tf = [0, D + T, L2]; const ta = [0, D + T, -L2];
  const tris = [
    [b0, b1, b2], [b0, b2, b3], // bottom
    [b1, r1, r2], [b1, r2, b2], // -x side (starboard)
    [b3, r3, r0], [b3, r0, b0], // +x side (port)
    [b2, r2, tf], [b3, tf, r3], [b2, tf, b3], // bow: two flaps + the fold under the tip
    [b1, ta, r1], [b0, r0, ta], [b0, ta, b1], // stern
  ];
  const hull = new THREE.Mesh(triGeometry(tris), paper(B.hull));
  hull.name = 'boat-hull';

  // printed band under the rim, along both sides (a thin strip standing just off the side face)
  const band = [];
  const bandAt = (bA, rA, bB, rB, out) => {
    const t0 = 0.66; const t1 = 0.84;
    const p0 = lerp3(bA, rA, t0); const p1 = lerp3(bB, rB, t0); const p2 = lerp3(bB, rB, t1); const p3 = lerp3(bA, rA, t1);
    for (const p of [p0, p1, p2, p3]) p[0] += out * 0.004;
    band.push([p0, p1, p2], [p0, p2, p3]);
  };
  bandAt(b1, r1, b2, r2, -1);
  bandAt(b0, r0, b3, r3, 1);
  const stripe = new THREE.Mesh(triGeometry(band), paper(B.stripe));
  stripe.name = 'boat-stripe';

  // a crease down the middle of the floor (one folded sheet)
  const crease = new THREE.Mesh(triGeometry([[[0.006, 0.003, -bl], [-0.006, 0.003, -bl], [-0.006, 0.003, bl]], [[0.006, 0.003, -bl], [-0.006, 0.003, bl], [0.006, 0.003, bl]]]), paper(B.inside));
  crease.name = 'boat-crease';
  const g = new THREE.Group();
  g.add(hull, stripe, crease);
  return g;
}

export function createBoat({ scene, assets, world, materials, seed = 7, ghost = false }) {
  const S = CONFIG.sea;
  const B = S.boat;
  const M = S.motion;
  const C = S.sail;
  const mats = new Map();
  // variant 'traveller': the hero is never dithered out of his own frame (materials.js PAPER_NO_CUTOUT)
  const paper = (color) => {
    if (!mats.has(color)) mats.set(color, materials.paper({ color, side: THREE.DoubleSide, variant: 'traveller' }));
    return mats.get(color);
  };

  const group = new THREE.Group();
  group.name = 'traveller-root'; // render/water.js mirrors this node by name
  const rig = new THREE.Group();
  rig.name = 'traveller-rig';
  group.add(rig);

  // ---- hull ------------------------------------------------------------------------------------------------
  rig.add(buildHull(B, paper));

  // ---- mast, boom + sail, pennant --------------------------------------------------------------------------
  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.011, B.mast, 6), paper(B.mastColor));
  mast.position.set(0, B.mast / 2, B.mastZ);
  mast.name = 'boat-mast';
  rig.add(mast);

  const sailPivot = new THREE.Group(); // turns about the mast; the sail hangs aft (-Z) from it
  sailPivot.position.set(0, B.boomY, B.mastZ);
  rig.add(sailPivot);
  const boom = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, B.boom, 5).rotateX(Math.PI / 2).translate(0, 0, -B.boom / 2), paper(B.mastColor));
  boom.name = 'boat-boom';
  sailPivot.add(boom);

  const NU = 6; const NV = 9;
  const sailGeo = new THREE.BufferGeometry();
  const sailPos = new Float32Array((NU + 1) * (NV + 1) * 3);
  const sailCol = new Float32Array((NU + 1) * (NV + 1) * 3);
  const idx = [];
  const cSail = new THREE.Color(B.sail); const cSeam = new THREE.Color(B.sailSeam);
  for (let v = 0; v <= NV; v++) {
    for (let u = 0; u <= NU; u++) {
      const k = v * (NU + 1) + u;
      const seam = v > 0 && v < NV && v % 3 === 0;
      const c = seam ? cSeam : cSail;
      sailCol[k * 3] = c.r; sailCol[k * 3 + 1] = c.g; sailCol[k * 3 + 2] = c.b;
      if (u < NU && v < NV) { const a = k; const b = k + 1; const d = k + NU + 1; const e = d + 1; idx.push(a, d, b, b, d, e); }
    }
  }
  sailGeo.setAttribute('position', new THREE.BufferAttribute(sailPos, 3).setUsage(THREE.DynamicDrawUsage));
  sailGeo.setAttribute('color', new THREE.BufferAttribute(sailCol, 3));
  sailGeo.setIndex(idx);
  const sail = new THREE.Mesh(sailGeo, paper('#ffffff'));
  sail.name = 'boat-sail';
  sail.frustumCulled = false; // positions move every frame
  sailPivot.add(sail);
  const sailTop = B.mast - B.boomY - 0.05;

  const pennantPivot = new THREE.Group();
  pennantPivot.position.set(0, B.mast - 0.005, B.mastZ);
  rig.add(pennantPivot);
  const pennant = new THREE.Mesh(triGeometry([[[0, 0, 0], [0, -0.055, 0], [0, -0.03, 0.15]]]), paper(B.pennant));
  pennant.name = 'boat-pennant';
  pennantPivot.add(pennant);

  // ---- the traveller, sitting at the stern with his legs folded forward -------------------------------------
  const sitter = assets && assets.traveller;
  if (sitter) {
    sitter.traverse((o) => { if (/base_tab/.test(o.name)) o.visible = false; });
    const legL = sitter.getObjectByName('leg_l'); const legR = sitter.getObjectByName('leg_r');
    const hipY = legL ? legL.position.y : CONFIG.TRAVELLER_HEIGHT * 0.33;
    for (const leg of [legL, legR]) if (leg) leg.rotation.x = -Math.PI / 2;
    const armL = sitter.getObjectByName('arm_l');
    if (armL) armL.rotation.x = -0.5; // hand on the tiller
    sitter.scale.setScalar(B.sitterScale);
    sitter.position.set(0, B.sitterLift - hipY * B.sitterScale, B.sitterZ);
    rig.add(sitter);
  }

  rig.position.y = B.float;
  group.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  scene.add(group);

  // ---- state ------------------------------------------------------------------------------------------------
  const s = createSailState(C);
  const wind = { angle: 0, x: 0, z: 1, strength: 1 };
  const velocity = new THREE.Vector3();
  const moveDir = new THREE.Vector3(0, 0, -1);
  let actualSpeed = 0;
  let clock = 0;
  let boomAngle = 0;
  let pennantAngle = 0;
  let splashAcc = 0;
  let touching = false;

  // ---- where the boat may float -----------------------------------------------------------------------------
  // world.isSea (sea generator, phase 2) when present, else the upstream rivers / ponds (+ under bridges).
  const navigable = ghost ? () => true
    : typeof world.isSea === 'function' ? (x, z) => world.isSea(x, z)
      : (x, z) => { const k = world.surfaceAt(x, z); return k === 'water' || k === 'bridge'; };
  /** How many hull probe points float at (x, z) with heading h. */
  function afloat(x, z, h) {
    const c = Math.cos(h); const sn = Math.sin(h);
    let n = 0;
    for (const [px, pz] of B.probe) if (navigable(x + px * c + pz * sn, z - px * sn + pz * c)) n++;
    return n;
  }
  const ALL = B.probe.length;

  // ---- per-frame visuals ------------------------------------------------------------------------------------
  function updateSail(dt, factor) {
    // boom swings to the downwind side: close in when beating, wide out when running; eased, so a gybe swings across
    const out = (14 + 66 * (1 - s.rel / Math.PI)) * DEG;
    const target = -s.side * out * (0.35 + 0.65 * Math.min(1, s.trim * 1.6));
    boomAngle += (target - boomAngle) * (1 - Math.exp(-dt / 0.45));
    sailPivot.rotation.y = boomAngle;

    const open = 0.1 + 0.9 * s.trim; // furled: the sail slides down to the boom
    const belly = 0.055 * s.trim * (0.35 + 0.65 * Math.min(1, factor)) * s.side;
    const luff = s.trim * (1 - smoothstep(0.32, 0.62, factor)) * wind.strength;
    const fl = M.sailFlutterDeg * DEG;
    for (let v = 0; v <= NV; v++) {
      const fv = v / NV;
      for (let u = 0; u <= NU; u++) {
        const fu = u / NU;
        const k = (v * (NU + 1) + u) * 3;
        const y = fv * sailTop * open;
        const z = -fu * (1 - fv) * B.boom;
        const shape = Math.sin(Math.PI * fu) * (1 - fv * 0.55);
        const flap = luff * fl * 0.35 * fu * Math.sin(clock * 15 + fu * 8 + fv * 5);
        sailPos[k] = belly * shape + flap;
        sailPos[k + 1] = y;
        sailPos[k + 2] = z;
      }
    }
    sailGeo.attributes.position.needsUpdate = true;
    sailGeo.computeVertexNormals();
    sailGeo.computeBoundingSphere();

    // pennant streams along the apparent wind (true wind minus the boat's own motion), flapping
    const h = s.heading;
    const ax = wind.x * wind.strength * 1.6 - velocity.x; const az = wind.z * wind.strength * 1.6 - velocity.z;
    const lx = ax * Math.cos(h) - az * Math.sin(h); const lz = ax * Math.sin(h) + az * Math.cos(h);
    const want = Math.atan2(lx, lz);
    let d = want - pennantAngle; d = Math.atan2(Math.sin(d), Math.cos(d));
    pennantAngle += d * (1 - Math.exp(-dt / 0.25));
    pennantPivot.rotation.y = pennantAngle + M.sailFlutterDeg * DEG * Math.sin(clock * 11.3) * wind.strength;
  }

  function updateRig(speedFrac) {
    const w = TWO_PI * M.bobHz;
    rig.position.y = B.float + M.bobAmp * (0.5 + 0.5 * Math.sin(w * clock) + 0.25 * Math.sin(w * 1.7 * clock + 1.1));
    // pitch: swell + the bow lifts a little with speed (euler X: +angle tips the bow (+Z) DOWN)
    rig.rotation.x = M.pitchDeg * DEG * Math.sin(w * clock + 0.8) * (0.6 + 0.4 * speedFrac) - 1.2 * DEG * speedFrac;
    // roll: swell + heel away from the wind (the downwind side, s.side, goes down) + lean out of turns
    const heel = M.heelDeg * DEG * s.drive * Math.sin(s.rel);
    const turn = clamp(s.yawRate * 0.5, -1, 1) * M.turnRollDeg * DEG * speedFrac;
    rig.rotation.z = M.rollDeg * DEG * Math.sin(w * 0.8 * clock + 2.1) - s.side * heel + turn;
  }

  const api = {
    group,
    rig,
    model: rig,
    parts: {},
    position: group.position,
    velocity,
    moveDir,
    get heading() { return s.heading; },
    get speed() { return actualSpeed; },
    /** Sailing state (heading, speed, rudder, step, trim, rel, side, drive). Read only. */
    sail: s,
    /** Current wind { angle, x, z, strength } (x, z = where the air goes). Read only. */
    wind,
    get gait() { return { phase: 0, blend: 0, lean: rig.rotation.x, roll: rig.rotation.z, hop: 0, lanternX: 0, lanternZ: 0, yawRate: s.yawRate }; },
    get collide() { return { c: touching ? 0 : 1, blocked: touching, side: 0, stall: 0, rounding: false, gaveUp: false }; },
    /** True when the whole hull (every probe point) floats at (x, z) with the current heading. */
    fits(x, z, h = s.heading) { return afloat(x, z, h) === ALL; },
    canStand(x, z) { return navigable(x, z); },
    canPass(x, z) { return navigable(x, z); },
    groundAt(x, z) { return world.heightAt(x, z) || 0; },
    /** input: { rudder: -1..1, step } from player/helm.js. A plain {x, z} (atlas open) = hands off the rudder. */
    update(dt, input) {
      if (!(dt > 0)) return;
      clock += dt;
      windAt(clock, seed, S.wind, wind);
      const p = group.position;
      const h0 = s.heading;
      stepSailing(s, input && input.rudder !== undefined ? input : null, wind, C, dt);

      // turning must not swing the bow or stern onto land (never makes a bad spot worse)
      const here = afloat(p.x, p.z, h0);
      if (afloat(p.x, p.z, s.heading) < Math.min(here, ALL)) s.heading = h0;

      // move along the bow, sub-stepped; slide along a shore, lose speed on a bump
      const ox = p.x; const oz = p.z;
      const dist = s.speed * dt;
      touching = false;
      if (dist > 1e-6) {
        const n = Math.max(1, Math.ceil(dist / 0.04));
        const fx = Math.sin(s.heading); const fz = Math.cos(s.heading);
        const sx = (fx * dist) / n; const sz = (fz * dist) / n;
        let cur = afloat(p.x, p.z, s.heading);
        for (let i = 0; i < n; i++) {
          const need = Math.min(cur, ALL);
          let a;
          if ((a = afloat(p.x + sx, p.z + sz, s.heading)) >= need) { p.x += sx; p.z += sz; cur = a; continue; }
          touching = true;
          if ((a = afloat(p.x + sx, p.z, s.heading)) >= need && Math.abs(sx) > 1e-5) { p.x += sx * 0.7; cur = a; continue; }
          if ((a = afloat(p.x, p.z + sz, s.heading)) >= need && Math.abs(sz) > 1e-5) { p.z += sz * 0.7; cur = a; continue; }
          break;
        }
        if (touching) s.speed *= Math.pow(B.bumpKeep, dt * 4);
      }
      const mx = p.x - ox; const mz = p.z - oz;
      const moved = hypot2(mx, mz);
      actualSpeed = moved / dt;
      velocity.set(mx / dt, 0, mz / dt);
      if (moved > 1e-5) moveDir.set(mx / moved, 0, mz / moved);
      else moveDir.set(Math.sin(s.heading), 0, Math.cos(s.heading));
      p.y = world.heightAt(p.x, p.z) || 0;
      group.rotation.y = s.heading;

      // bow splashes for the audio (upstream footstep voices already have a 'water' surface)
      splashAcc += moved;
      if (splashAcc >= M.splashEvery) {
        splashAcc -= M.splashEvery;
        bus.emit('step', { x: p.x, z: p.z, foot: 0, speed: actualSpeed, surface: 'water' });
      }

      const factor = sailFactor(s.rel, C);
      updateSail(dt, factor);
      updateRig(Math.min(1, actualSpeed / C.maxSpeed));
    },
    teleport(x, z, dx, dz) {
      group.position.set(x, world.heightAt(x, z) || 0, z);
      velocity.set(0, 0, 0);
      s.speed = 0; actualSpeed = 0;
      if (dx !== undefined && (dx || dz)) s.heading = Math.atan2(dx, dz);
      group.rotation.y = s.heading;
      moveDir.set(Math.sin(s.heading), 0, Math.cos(s.heading));
      windAt(clock, seed, S.wind, wind);
      updateSail(1, sailFactor(s.rel, C));
      updateRig(0);
    },
    dispose() { scene.remove(group); },
  };
  api.teleport(0, 0);
  return api;
}

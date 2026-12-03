// paperboat: paper-theatre sea (decision D3). Three instanced sets of cut paper, all built in code:
//  - wave strips: scalloped blue cards with a cream top rim, standing on a WORLD lattice (they do not swim with the boat).
//    They fold up out of the page as the boat comes near (like the tiles), sway sideways like a stage wave machine
//    (alternate rows opposite ways, amplitude with the wind) and fold down again behind it, near shores and next to the hull.
//  - wake: small cream V marks dropped behind the stern; they spread and thin away.
//  - wind streaks: a few long cream curls drifting downwind above the water (the wind made visible, no UI).
import * as THREE from 'three';
import { CONFIG } from '../core/config.js';

const TWO_PI = Math.PI * 2;
const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
function hash(i, j, k) {
  let h = (Math.imul(i | 0, 0x9e3779b1) ^ Math.imul(j | 0, 0x85ebca6b) ^ Math.imul(k | 0, 0xc2b2ae35)) >>> 0;
  h ^= h >>> 15; h = Math.imul(h, 0x2c1b3c6d) >>> 0; h ^= h >>> 12; h = Math.imul(h, 0x297a2d39) >>> 0; h ^= h >>> 15;
  return (h >>> 0) / 4294967296;
}

/** Wave strip: unit width (x -0.5..0.5), base on y = 0, scalloped crests up to y = 1, facing +Z. Body blue, rim cream. */
function stripGeometry(humps, body, rim) {
  const N = humps * 10;
  const crest = (u) => {
    const k = (u * humps) % 1;
    // a wave crest leaning right: steep front, long back, small curl at the top
    const s = k < 0.62 ? Math.sin((k / 0.62) * Math.PI * 0.5) : Math.cos(((k - 0.62) / 0.38) * Math.PI * 0.5);
    return 0.45 + 0.55 * Math.pow(Math.max(0, s), 0.8);
  };
  const pos = []; const col = []; const idx = [];
  const cb = new THREE.Color(body); const cr = new THREE.Color(rim);
  // rim layer (cream) slightly taller, 3 mm behind; body layer in front
  const foot = cb.clone().multiplyScalar(0.62); // darker at the water, lighter toward the crest (folded paper in its own shade)
  const layers = [[cr, cr, -0.003, 0.11], [foot, cb, 0.0, 0.0]];
  for (const [c0, c1, dz, lift] of layers) {
    const base = pos.length / 3;
    for (let i = 0; i <= N; i++) {
      const u = i / N; const x = u - 0.5;
      pos.push(x, 0, dz, x, crest(u) + lift, dz);
      col.push(c0.r, c0.g, c0.b, c1.r, c1.g, c1.b);
      if (i < N) { const a = base + i * 2; idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/** Flat lens (lying on the water, long along +Z): a wake / wind mark. */
function lensGeometry(color) {
  const N = 12; const pos = []; const idx = []; const col = []; const c = new THREE.Color(color);
  for (let i = 0; i <= N; i++) {
    const t = i / N; const z = t - 0.5; const w = Math.sin(t * Math.PI) * 0.5;
    pos.push(-w, 0, z, w, 0, z);
    col.push(c.r, c.g, c.b, c.r, c.g, c.b);
    if (i < N) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

export function createWaves({ scene, materials, world, boat, camera }) {
  const W = CONFIG.sea.waves;
  const group = new THREE.Group();
  group.name = 'sea_waves';
  scene.add(group);
  const field = world.wfc && typeof world.wfc.field === 'function' ? world.wfc.field : () => -4;

  // ---- wave strips --------------------------------------------------------------------------------------------
  const stripMat = materials.paper({ color: '#ffffff', side: THREE.DoubleSide });
  const strips = new THREE.InstancedMesh(stripGeometry(W.humps, W.body, W.rim), stripMat, W.maxStrips);
  strips.name = 'sea_wave_strips';
  strips.castShadow = true; strips.receiveShadow = true;
  strips.frustumCulled = false;
  strips.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  strips.count = 0;
  group.add(strips);
  const tint = new THREE.Color();
  for (let i = 0; i < W.maxStrips; i++) strips.setColorAt(i, tint.setScalar(1));
  const fold = new Map(); // lattice key -> eased rise 0..1
  const live = new Set();

  // ---- wake + wind streaks ------------------------------------------------------------------------------------
  const markMat = materials.paper({ color: '#ffffff', side: THREE.DoubleSide, fibre: 'none' });
  const wake = new THREE.InstancedMesh(lensGeometry(W.wakeColor), markMat, W.wakeMax);
  wake.name = 'sea_wake';
  wake.frustumCulled = false; wake.receiveShadow = true;
  wake.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  wake.count = 0;
  group.add(wake);
  const marks = []; // { x, z, h (heading), side, t }
  let dropAcc = 0;

  const windMesh = new THREE.InstancedMesh(lensGeometry(W.windColor), markMat, W.windCount);
  windMesh.name = 'sea_wind';
  windMesh.frustumCulled = false; windMesh.castShadow = false; // a hard shadow line under a thin streak read as a scratch
  windMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  group.add(windMesh);
  const gusts = Array.from({ length: W.windCount }, (_, i) => ({ t: -i * (W.windLife / W.windCount), x: 0, z: 0, y: 0, len: 1 }));

  const m4 = new THREE.Matrix4(); const q = new THREE.Quaternion(); const e = new THREE.Euler(0, 0, 0, 'YXZ');
  const v = new THREE.Vector3(); const s = new THREE.Vector3();
  const camDir = new THREE.Vector3();
  let clock = 0;

  function updateStrips(dt, yaw) {
    const p = boat.position;
    const wind = boat.wind || { x: 0, z: 1, strength: 1 };
    const R = W.radius;
    const DX = W.spacingX; const DZ = W.spacingZ;
    const j0 = Math.floor((p.z - R) / DZ); const j1 = Math.ceil((p.z + R) / DZ);
    const cy = Math.cos(yaw); const sy = Math.sin(yaw);
    const sway = W.sway * (0.6 + 0.4 * wind.strength);
    live.clear();
    let n = 0;
    for (let j = j0; j <= j1 && n < W.maxStrips; j++) {
      const off = (j & 1) * 0.5;
      const i0 = Math.floor((p.x - R) / DX - off); const i1 = Math.ceil((p.x + R) / DX - off);
      for (let i = i0; i <= i1 && n < W.maxStrips; i++) {
        const h0 = hash(i, j, 11);
        if (h0 > W.density) continue;
        const cx = (i + off + (hash(i, j, 12) - 0.5) * 0.5) * DX;
        const cz = (j + (hash(i, j, 13) - 0.5) * 0.4) * DZ;
        const d = Math.hypot(cx - p.x, cz - p.z);
        const key = i * 100003 + j;
        let r = fold.get(key) ?? 0;
        const width = W.width * (0.75 + 0.6 * hash(i, j, 14));
        // stand only on open water (both ends and the middle well off any shore) and not right on the boat
        const half = width * 0.5;
        const deep = field(cx, cz) < W.shoreKeep && field(cx + cy * half, cz - sy * half) < W.shoreKeep && field(cx - cy * half, cz + sy * half) < W.shoreKeep;
        const want = deep && d < R - 0.6 && d > W.boatClear ? 1 : 0;
        // rise rippling outward from the boat, fold quicker
        const rate = want > r ? 1 / (W.riseTime * (1 + 0.6 * hash(i, j, 15))) : 1 / W.foldTime;
        r = want > r ? Math.min(want, r + rate * dt) : Math.max(want, r - rate * dt);
        if (r <= 0.001) { fold.delete(key); continue; }
        fold.set(key, r);
        live.add(key);
        const k = r * r * (3 - 2 * r); // eased fold
        const height = W.height * (0.75 + 0.5 * hash(i, j, 16));
        const ph = hash(i, j, 17) * TWO_PI;
        const dir = (j & 1) ? 1 : -1;
        const sx = dir * sway * Math.sin(clock * TWO_PI / W.swayPeriod + ph * 0.3 + j * 0.9);
        const bob = W.bob * Math.sin(clock * TWO_PI / (W.swayPeriod * 0.8) + ph);
        v.set(cx + cy * sx, 0.004 + bob * k, cz - sy * sx);
        e.set(-(1 - k) * Math.PI * 0.5, yaw, 0); // hinge at the foot: flat lies away from the camera
        q.setFromEuler(e);
        s.set(width, height * (0.15 + 0.85 * k), 1);
        m4.compose(v, q, s);
        strips.setMatrixAt(n, m4);
        strips.setColorAt(n, tint.setScalar(0.86 + 0.24 * hash(i, j, 18)));
        n++;
      }
    }
    // forget strips that left the lattice window
    if (fold.size > live.size + 64) for (const key of fold.keys()) if (!live.has(key)) fold.delete(key);
    strips.count = n;
    strips.instanceMatrix.needsUpdate = true;
    if (strips.instanceColor) strips.instanceColor.needsUpdate = true;
  }

  function updateWake(dt) {
    const p = boat.position;
    const sp = boat.speed || 0;
    const h = boat.heading || 0;
    if (sp > W.wakeMinSpeed) {
      dropAcc += sp * dt;
      while (dropAcc >= W.wakeEvery) {
        dropAcc -= W.wakeEvery;
        const bx = p.x - Math.sin(h) * W.wakeBack; const bz = p.z - Math.cos(h) * W.wakeBack;
        for (const side of [-1, 1]) marks.push({ x: bx, z: bz, h, side, t: 0, sp: Math.min(1, sp / CONFIG.sea.sail.maxSpeed) });
        while (marks.length > W.wakeMax) marks.shift();
      }
    }
    let n = 0;
    for (let i = marks.length - 1; i >= 0; i--) {
      const m = marks[i];
      m.t += dt;
      if (m.t > W.wakeLife) { marks.splice(i, 1); continue; }
      const a = m.t / W.wakeLife;
      const spread = W.wakeSpread * m.t * (0.5 + 0.5 * m.sp);
      // the two arms of the V move out sideways from the track and turn a little outward
      const ang = m.h + m.side * W.wakeAngle;
      const ox = Math.cos(m.h) * m.side * spread; const oz = -Math.sin(m.h) * m.side * spread;
      v.set(m.x + ox, 0.006, m.z + oz);
      e.set(0, ang, 0);
      q.setFromEuler(e);
      s.set(W.wakeWidth * (1 - a) * (0.6 + 0.4 * m.sp), 1, W.wakeLength * (0.6 + 0.8 * a));
      m4.compose(v, q, s);
      wake.setMatrixAt(n++, m4);
    }
    wake.count = n;
    wake.instanceMatrix.needsUpdate = true;
  }

  function updateWind(dt) {
    const p = boat.position;
    const wind = boat.wind || { x: 0, z: 1, strength: 1, angle: 0 };
    const life = W.windLife;
    for (let i = 0; i < gusts.length; i++) {
      const g = gusts[i];
      g.t += dt;
      if (g.t >= life || (g.t >= 0 && g.t - dt < 0)) {
        // respawn upwind of the boat, off to one side
        const r1 = Math.random(); const r2 = Math.random();
        const side = (r1 - 0.5) * 2 * W.windSpread;
        g.x = p.x - wind.x * W.windAhead + wind.z * side;
        g.z = p.z - wind.z * W.windAhead - wind.x * side;
        g.y = 0.35 + 0.5 * r2;
        g.len = W.windLength * (0.7 + 0.6 * r2);
        if (g.t >= life) g.t = 0;
      }
      const live = g.t >= 0 ? g.t / life : 0;
      const a = Math.sin(clamp(live, 0, 1) * Math.PI); // in, out
      const run = W.windSpeed * wind.strength * g.t;
      v.set(g.x + wind.x * run, g.y + 0.05 * Math.sin(g.t * 2.3 + i), g.z + wind.z * run);
      e.set(0.25 * Math.sin(g.t * 1.7 + i), wind.angle, 0.4 * Math.sin(g.t * 2.1 + i * 2));
      q.setFromEuler(e);
      s.set(W.windWidth * a * (g.t >= 0 ? 1 : 0), 1, g.len * (0.6 + 0.4 * a));
      m4.compose(v, q, s);
      windMesh.setMatrixAt(i, m4);
    }
    windMesh.instanceMatrix.needsUpdate = true;
  }

  return {
    group,
    get stripCount() { return strips.count; },
    update(dt) {
      if (!(dt > 0)) return;
      clock += dt;
      camera.getWorldDirection(camDir);
      const yaw = Math.atan2(-camDir.x, -camDir.z);
      updateStrips(dt, yaw);
      updateWake(dt);
      updateWind(dt);
    },
    dispose() { scene.remove(group); },
  };
}

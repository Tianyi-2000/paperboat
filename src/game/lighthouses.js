// paperboat: lighthouses, the sea's version of the lanterns (decision D1: "light lighthouses by sailing past").
// Placement is a pure function of the seed: at most one per region of `region` x `region` cells, on a beach (island
// field between landMin and landMax) of a coast cell, with open water within `reach` so the boat can come close.
// Each one is a paper tower built in code; it folds up out of the page as the boat approaches (like the tiles) and
// lights for good when the boat passes within catchRadius (progress.light -> saved per seed, counted with the lamps).
// At night a lit lighthouse sweeps a soft beam. Contract: create(ctx) -> { update(dt), dispose(), count }.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { CONFIG, TILE_SIZE } from '../core/config.js';

const TAU = Math.PI * 2;
function hash(i, j, k) {
  let h = (Math.imul(i | 0, 0x9e3779b1) ^ Math.imul(j | 0, 0x85ebca6b) ^ Math.imul(k | 0, 0xc2b2ae35)) >>> 0;
  h ^= h >>> 15; h = Math.imul(h, 0x2c1b3c6d) >>> 0; h ^= h >>> 12; h = Math.imul(h, 0x297a2d39) >>> 0; h ^= h >>> 15;
  return (h >>> 0) / 4294967296;
}
const colored = (g, hex) => {
  const c = new THREE.Color(hex); const n = g.attributes.position.count; const a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { a[i * 3] = c.r; a[i * 3 + 1] = c.g; a[i * 3 + 2] = c.b; }
  g.setAttribute('color', new THREE.BufferAttribute(a, 3));
  return g.index ? g.toNonIndexed() : g;
};

/** Tower + gallery + cap in one geometry (vertex colours), the lamp room separate (its material switches when lit). */
function buildGeometry(C) {
  const parts = [];
  const H = C.towerHeight; const bands = C.bands; const r0 = 0.15; const r1 = 0.1;
  for (let b = 0; b < bands; b++) {
    const t0 = b / bands; const t1 = (b + 1) / bands;
    const ra = r0 + (r1 - r0) * t0; const rb = r0 + (r1 - r0) * t1;
    const g = new THREE.CylinderGeometry(rb, ra, H / bands, 10, 1, true).translate(0, H * (t0 + t1) / 2, 0);
    parts.push(colored(g, b % 2 ? C.stripe : C.paint));
  }
  parts.push(colored(new THREE.CylinderGeometry(0.17, 0.17, 0.025, 12).translate(0, H + 0.0125, 0), C.trim)); // gallery
  parts.push(colored(new THREE.ConeGeometry(0.115, 0.13, 10).translate(0, H + 0.025 + C.lampHeight + 0.065, 0), C.stripe)); // cap
  parts.push(colored(new THREE.PlaneGeometry(0.07, 0.12).translate(0, 0.06, r0 + 0.003), C.trim)); // door (faces the camera)
  parts.push(colored(new THREE.CylinderGeometry(0.22, 0.26, 0.04, 9).translate(0, 0.02, 0), C.rock)); // rock it stands on
  const body = mergeGeometries(parts.map((g) => { for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'color'].includes(k)) g.deleteAttribute(k); return g; }));
  body.computeVertexNormals();
  const lamp = new THREE.CylinderGeometry(0.085, 0.085, C.lampHeight, 8).translate(0, H + 0.025 + C.lampHeight / 2, 0);
  // beam: two long thin triangles in opposite directions from the lamp, lying flat-ish (turns about Y)
  const L = C.beamLength; const w = C.beamWidth; const y = H + 0.025 + C.lampHeight / 2;
  const beam = new THREE.BufferGeometry();
  beam.setAttribute('position', new THREE.Float32BufferAttribute([0, y, 0, L, y - 0.15, -w, L, y - 0.15, w, 0, y, 0, -L, y - 0.15, w, -L, y - 0.15, -w], 3));
  return { body, lamp, beam };
}

export function createLighthouses(ctx) {
  const { scene, world, traveller: boat, materials, progress, daynight, music } = ctx;
  const seed = ctx.seed | 0;
  const C = CONFIG.sea.lighthouses;
  const field = world.wfc && typeof world.wfc.field === 'function' ? world.wfc.field : null;
  const group = new THREE.Group();
  group.name = 'sea_lighthouses';
  scene.add(group);
  if (!field) return { group, update() {}, dispose() { scene.remove(group); }, get count() { return 0; }, sites: () => [] };

  const geo = buildGeometry(C);
  const bodyMat = materials.paper({ color: '#ffffff', side: THREE.DoubleSide });
  const darkMat = materials.paper({ color: C.lampDark, side: THREE.DoubleSide });
  const litMat = materials.paper({ color: '#fff1cf', side: THREE.DoubleSide, emissive: C.lampGlow, emissiveIntensity: C.glow, fibre: 'none', vary: false });
  const beamMat = new THREE.MeshBasicMaterial({ color: C.beamColor, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false });

  // ---- placement (pure) ---------------------------------------------------------------------------------------
  const RS = C.region * TILE_SIZE;
  const siteCache = new Map();
  function siteAt(rx, rz) {
    const k = rx * 100003 + rz;
    if (siteCache.has(k)) return siteCache.get(k);
    let site = null;
    if (hash(rx, rz, seed + 501) < C.chance) {
      for (let t = 0; t < C.tries && !site; t++) {
        const x = (rx + hash(rx, rz, seed + 600 + t)) * RS; const z = (rz + hash(rx, rz, seed + 700 + t)) * RS;
        const f = field(x, z);
        if (f < C.landMin || f > C.landMax) continue;
        const cell = world.tileAt(Math.round(x / TILE_SIZE), Math.round(z / TILE_SIZE));
        if (!cell || cell.model !== 'sea') continue; // on a printed beach, never inside an island tile's props
        // open water within reach (the boat must be able to sail by): the direction with the deepest water
        let best = 0; let bx = 0; let bz = 0;
        for (let a = 0; a < 12; a++) {
          const ax = Math.sin((a / 12) * TAU); const az = Math.cos((a / 12) * TAU);
          const fw = field(x + ax * C.reach, z + az * C.reach);
          if (fw < best) { best = fw; bx = ax; bz = az; }
        }
        if (best > -0.35) continue;
        site = { key: `lh:${rx},${rz}`, x, z, wx: bx, wz: bz, y: world.heightAt(x, z) || 0 };
      }
    }
    if (siteCache.size > 4000) siteCache.clear();
    siteCache.set(k, site);
    return site;
  }

  // ---- live lighthouses ---------------------------------------------------------------------------------------
  const live = new Map(); // key -> { site, root, lamp, beam, rise, lit, flash }
  function build(site) {
    const root = new THREE.Group();
    root.position.set(site.x, site.y + 0.004, site.z);
    const hinge = new THREE.Group(); // folds about its foot: flat lies away from the camera (north), like the tiles
    root.add(hinge);
    const body = new THREE.Mesh(geo.body, bodyMat); body.castShadow = true; body.receiveShadow = true;
    const lit = progress.lit(site.key);
    const lamp = new THREE.Mesh(geo.lamp, lit ? litMat : darkMat); lamp.castShadow = true;
    const beam = new THREE.Mesh(geo.beam, beamMat); beam.frustumCulled = false; beam.renderOrder = 2;
    hinge.add(body, lamp, beam);
    hinge.rotation.x = -Math.PI / 2;
    hinge.scale.setScalar(C.scale);
    group.add(root);
    return { site, root, hinge, lamp, beam, rise: 0, lit, flash: 0 };
  }

  let nightK = daynight && daynight.night ? 1 : 0;
  let clock = 0;
  let scanX = NaN; let scanZ = NaN;
  const wanted = new Set();

  function rescan(p) {
    scanX = p.x; scanZ = p.z;
    wanted.clear();
    const r = C.showRadius;
    for (let rz = Math.floor((p.z - r) / RS); rz <= Math.floor((p.z + r) / RS); rz++) {
      for (let rx = Math.floor((p.x - r) / RS); rx <= Math.floor((p.x + r) / RS); rx++) {
        const s = siteAt(rx, rz);
        if (!s || Math.hypot(s.x - p.x, s.z - p.z) > r) continue;
        wanted.add(s.key);
        if (!live.has(s.key)) live.set(s.key, build(s));
      }
    }
  }

  return {
    group,
    /** Lighthouses lit so far in this sea (saved). */
    get litNearby() { let n = 0; for (const v of live.values()) if (v.lit) n++; return n; },
    /** Debug: sites within r of (x, z). */
    sites(x = 0, z = 0, r = 30) { const out = []; for (let rz = Math.floor((z - r) / RS); rz <= Math.floor((z + r) / RS); rz++) for (let rx = Math.floor((x - r) / RS); rx <= Math.floor((x + r) / RS); rx++) { const s = siteAt(rx, rz); if (s) out.push(s); } return out; },
    update(dt) {
      clock += dt;
      const p = boat.position;
      if (!(Math.abs(p.x - scanX) < 1 && Math.abs(p.z - scanZ) < 1)) rescan(p);
      nightK += ((daynight && daynight.night ? 1 : 0) - nightK) * Math.min(1, dt * 0.8);
      beamMat.opacity = C.beamOpacity * nightK;
      const modal = !!(ctx.game && ctx.game.modal && ctx.game.modal());
      for (const [key, h] of live) {
        const d = Math.hypot(h.site.x - p.x, h.site.z - p.z);
        const want = wanted.has(key) && d < C.riseRadius ? 1 : 0;
        h.rise += (want - h.rise) * (1 - Math.exp(-dt / (want ? C.riseTime : C.foldTime)));
        if (want === 0 && h.rise < 0.01 && !wanted.has(key)) { group.remove(h.root); live.delete(key); continue; }
        const k = Math.min(1, h.rise * 1.04);
        h.hinge.rotation.x = -(1 - k * k * (3 - 2 * k)) * Math.PI / 2;
        // catch the light: sail close past a standing tower
        if (!h.lit && !modal && h.rise > 0.85 && d < C.catchRadius) {
          h.lit = true; h.flash = 1;
          h.lamp.material = litMat;
          progress.light(h.site.key, h.site.x, h.site.z);
          if (music && music.chime) music.chime('lantern');
        }
        if (h.flash > 0) { h.flash = Math.max(0, h.flash - dt / C.flashTime); const s = 1 + 0.45 * Math.sin(h.flash * Math.PI); h.lamp.scale.set(s, s, s); }
        h.beam.visible = h.lit && nightK > 0.02 && k > 0.95;
        if (h.beam.visible) h.beam.rotation.y = clock * C.beamSpeed + hash(h.site.x * 10, h.site.z * 10, 3) * TAU;
      }
    },
    dispose() { scene.remove(group); },
  };
}

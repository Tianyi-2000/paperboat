// paperboat: the sea world. Replaces world/wfc.js with the SAME public API (seed, get, peek, ensureRegion, size, stats,
// chunkSize, chunkInfo) so world.js, book.js, life, lanterns and the atlas map keep working unchanged, plus:
//   field(x, z)  signed distance-like island field in world units: < 0 sea, > 0 land, 0 = the water line
//   isSea(x, z)  the boat may float here (field below -hullClear)
// Cells: a cell that is land all the way through (field > landMin everywhere) gets an upstream island tile that folds up
// as usual; every other cell is the 'sea' tile (no props) and the page shader paints water / beach / grass on it from
// the same field (book.js uploads it as a texture), so what you see and what the boat bumps into agree.
import { CONFIG, TILE_SIZE } from '../core/config.js';
import { MODELS, DIRS, DIR_OFFSET, rotateSockets } from '../core/models.js';
import { biomeAt } from '../core/biomes.js';

export const SEA_MODEL = 'sea';

/** Register the 'sea' tile model (no props: the meadow's printed base). Call once, after the assets are loaded. */
export function registerSeaModel(assets) {
  if (!MODELS[SEA_MODEL]) MODELS[SEA_MODEL] = { sockets: { n: 'grass', e: 'grass', s: 'grass', w: 'grass' }, tags: ['open', 'water', 'sea'], biomes: {} };
  if (!assets || assets.modelIds.includes(SEA_MODEL)) return;
  const meadow = assets.getTilePrototype('meadow');
  const proto = meadow.clone(true);
  for (const c of [...proto.children]) if (c.name !== 'base') proto.remove(c);
  proto.name = SEA_MODEL;
  proto.userData = { ...proto.userData, model: SEA_MODEL };
  proto.updateMatrixWorld(true);
  const get = assets.getTilePrototype.bind(assets);
  assets.getTilePrototype = (id) => (id === SEA_MODEL ? proto : get(id));
  assets.modelIds.push(SEA_MODEL);
}

// ---- deterministic noise (integer hash lattice, smooth value noise) ----------------------------------------------
function h2(seed, x, y, k) {
  let h = (Math.imul(x | 0, 0x9e3779b1) ^ Math.imul(y | 0, 0x85ebca6b) ^ Math.imul((seed | 0) + k * 0x632be5ab, 0xc2b2ae35)) >>> 0;
  h ^= h >>> 15; h = Math.imul(h, 0x2c1b3c6d) >>> 0; h ^= h >>> 12; h = Math.imul(h, 0x297a2d39) >>> 0; h ^= h >>> 15;
  return (h >>> 0) / 4294967296;
}
function vnoise(seed, x, y, k) {
  const xi = Math.floor(x); const yi = Math.floor(y);
  const fx = x - xi; const fy = y - yi;
  const ux = fx * fx * (3 - 2 * fx); const uy = fy * fy * (3 - 2 * fy);
  const a = h2(seed, xi, yi, k); const b = h2(seed, xi + 1, yi, k);
  const c = h2(seed, xi, yi + 1, k); const d = h2(seed, xi + 1, yi + 1, k);
  return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
}

export function createSeaGen({ seed = CONFIG.DEFAULT_SEED } = {}) {
  const C = CONFIG.sea.world;
  const S = C.islandScale;
  const OCT = C.octaves;
  const [fiX, fiZ, fiR, fiA] = C.firstIsland;
  const clearR2 = C.startClear * C.startClear;

  /** Raw island noise minus the threshold (> 0 land), with the start shaped: open water around 0,0 and one island near it. */
  function raw(x, z) {
    let n = 0;
    for (let i = 0; i < OCT.length; i++) n += OCT[i][1] * vnoise(seed, x / (S * OCT[i][0]) + i * 17.3, z / (S * OCT[i][0]) - i * 9.1, 40 + i);
    let v = n - C.threshold;
    v -= 0.6 * Math.exp(-(x * x + z * z) / clearR2);
    const dx = x - fiX; const dz = z - fiZ;
    v += fiA * Math.exp(-(dx * dx + dz * dz) / (fiR * fiR));
    return v;
  }
  /** Signed distance-like field (world units): raw / |grad raw|, clamped. */
  const E = 0.12;
  function field(x, z) {
    const v = raw(x, z);
    const gx = (raw(x + E, z) - raw(x - E, z)) / (2 * E);
    const gz = (raw(x, z + E) - raw(x, z - E)) / (2 * E);
    const g = Math.max(Math.sqrt(gx * gx + gz * gz), 0.012);
    const d = v / g;
    return d > 4 ? 4 : d < -4 ? -4 : d;
  }
  const isSea = (x, z) => field(x, z) < -C.hullClear;

  /** Land all the way through (with a small margin): an upstream island tile goes here. */
  const landCache = new Map();
  const kkey = (x, z) => (x + 4194304) * 8388608 + (z + 4194304); // same packing as wfc.js
  function isLandCell(cx, cz) {
    const k = kkey(cx, cz);
    let v = landCache.get(k);
    if (v === undefined) {
      v = true;
      const H = TILE_SIZE / 2 + 0.15;
      for (let j = 0; j <= 4 && v; j++) for (let i = 0; i <= 4 && v; i++) {
        if (field(cx * TILE_SIZE - H + (i / 4) * 2 * H, cz * TILE_SIZE - H + (j / 4) * 2 * H) <= C.landMin) v = false;
      }
      if (landCache.size > 40000) landCache.clear();
      landCache.set(k, v);
    }
    return v;
  }

  // ---- island tile pool -----------------------------------------------------------------------------------------
  const exclude = new Set(C.excludeTiles || []);
  const pools = new Map(); // biome -> [{ id, w, single }]
  function poolFor(biome) {
    let pool = pools.get(biome);
    if (pool) return pool;
    pool = [];
    for (const id of Object.keys(MODELS)) {
      const m = MODELS[id];
      if (id === SEA_MODEL || exclude.has(id) || !m.sockets) continue;
      const kinds = DIRS.map((d) => m.sockets[d]);
      if (kinds.includes('river')) continue;
      const paths = kinds.filter((k) => k === 'path').length;
      if (paths > 1) continue; // streets / crossings need neighbours that continue them
      const mul = m.biomes ? (m.biomes[biome] ?? 0) : 1;
      const w = ((CONFIG.wfc.weights && CONFIG.wfc.weights[id]) ?? 1) * mul * ((C.tileWeights && C.tileWeights[id]) ?? 1);
      if (w > 0) pool.push({ id, w, single: paths === 1 ? DIRS[kinds.indexOf('path')] : null });
    }
    pools.set(biome, pool);
    return pool;
  }

  /** First choice for a land cell (no neighbour rule): used for the cell itself and to avoid repeating a neighbour. */
  function pick(cx, cz, biome, salt, avoid) {
    // a tile with a lane may only stand where the lane can run down to the beach
    const shore = [];
    for (const d of ['s', 'e', 'w', 'n']) { const o = DIR_OFFSET[d]; if (!isLandCell(cx + o[0], cz + o[1])) shore.push(d); }
    const pool = poolFor(biome);
    let total = 0;
    for (const t of pool) if (t.id !== avoid && (!t.single || shore.length)) total += t.w;
    if (total <= 0) return { id: 'meadow', lane: null };
    let r = h2(seed, cx, cz, 70 + salt) * total;
    for (const t of pool) {
      if (t.id === avoid || (t.single && !shore.length)) continue;
      r -= t.w;
      if (r <= 0) return { id: t.id, lane: t.single ? shore[0] : null, single: t.single };
    }
    return { id: 'meadow', lane: null };
  }

  const cells = new Map();
  const stats = { chunks: 0, cells: 0, land: 0, attempts: 0, restarts: 0, fallbackChunks: 0 };
  function make(x, z) {
    const biome = biomeAt(seed, x, z);
    if (!isLandCell(x, z)) {
      return Object.freeze({ x, z, tileId: SEA_MODEL, model: SEA_MODEL, rot: 0, sockets: MODELS[SEA_MODEL].sockets, tags: MODELS[SEA_MODEL].tags, biome });
    }
    stats.land++;
    let p = pick(x, z, biome, 0, null);
    // no two identical tiles side by side (west / north neighbours' first choices)
    const w = isLandCell(x - 1, z) ? pick(x - 1, z, biomeAt(seed, x - 1, z), 0, null).id : null;
    const n = isLandCell(x, z - 1) ? pick(x, z - 1, biomeAt(seed, x, z - 1), 0, null).id : null;
    if (p.id === w || p.id === n) p = pick(x, z, biome, 1, p.id);
    let rot;
    if (p.lane) rot = (DIRS.indexOf(p.lane) - DIRS.indexOf(p.single) + 4) % 4; // turn the lane toward the shore
    else {
      const rots = (CONFIG.wfc.rotations && CONFIG.wfc.rotations[p.id]) || [0, 1, 2, 3];
      rot = rots[Math.floor(h2(seed, x, z, 77) * rots.length) % rots.length];
    }
    const m = MODELS[p.id];
    return Object.freeze({ x, z, tileId: p.id, model: p.id, rot, sockets: rotateSockets(m.sockets, rot), tags: m.tags, biome });
  }

  const LIMIT = 4194000;
  const sane = (v) => { v = Math.round(+v || 0); return v > LIMIT ? LIMIT : v < -LIMIT ? -LIMIT : v; };
  function get(x, z) {
    x = sane(x); z = sane(z);
    const k = kkey(x, z);
    let c = cells.get(k);
    if (!c) {
      c = make(x, z);
      if (cells.size > 60000) cells.clear();
      cells.set(k, c);
      stats.cells++;
    }
    return c;
  }

  return {
    seed,
    get,
    peek(x, z) { return get(x, z); },
    ensureRegion(cx, cz, r) {
      const R = Math.min(64, Math.max(0, Math.ceil(+r || 0)));
      for (let z = cz - R; z <= cz + R; z++) for (let x = cx - R; x <= cx + R; x++) get(x, z);
    },
    get size() { return cells.size; },
    stats,
    chunkSize: 8,
    chunkInfo(x, z) { return { cx: x >> 3, cz: z >> 3, attempts: 0, fallback: false, crossings: null }; },
    // ---- sea extras ----
    field,
    isSea,
    isLandCell,
  };
}

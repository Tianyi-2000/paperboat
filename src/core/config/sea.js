// paperboat: every tunable of the sea fork (boat, sailing, wind, boat motion). Read via CONFIG.sea.
// Units: world units (a tile is 2), seconds, degrees where the key says Deg.
export const sea = {
  /** true = sail the paper boat; ?walk=1 in the URL brings back the upstream walking traveller. */
  enabled: true,

  // ---- the boat model (built in code from paper, src/player/boat.js) ----
  boat: {
    length: 0.96, // tip to tip
    beam: 0.38, // widest, at the rim
    depth: 0.16, // keel to rim
    tipRise: 0.1, // the folded bow / stern tips stand this far above the rim
    float: 0.02, // keel height above the printed water (the page is opaque: a keel below it would show water INSIDE the boat)
    hull: '#f2e6c9', // outside of the paper hull
    inside: '#e4d2ac', // inside (a touch darker: in the boat's own shade)
    stripe: '#c4553a', // printed band under the rim
    mast: 0.66, // mast height above the keel
    mastZ: 0.16, // mast foot, forward of the middle (the boom must clear the sitter at the stern)
    mastColor: '#6e3a26',
    sail: '#fbf4e2',
    sailSeam: '#d9c9a6',
    boom: 0.3, // sail foot length (aft from the mast)
    boomY: 0.2, // sail foot height above the keel
    pennant: '#c4553a',
    sitterZ: -0.25, // where the traveller sits (aft of the middle)
    sitterLift: 0.012, // he sits on the hull floor (hips found from the model's legs), legs folded forward
    sitterScale: 0.82,
    // hull points that must all stay on water (boat-local x, z): bow, stern, both sides at three stations
    probe: [[0, 0.42], [0, -0.4], [0.15, 0], [-0.15, 0], [0.11, 0.24], [-0.11, 0.24], [0.11, -0.24], [-0.11, -0.24]],
    bumpKeep: 0.25, // share of the speed kept after nosing into a shore
  },

  // ---- sailing (src/player/sailing.js, pure maths) ----
  sail: {
    maxSpeed: 1.7, // world units / s on the best heading, full sail, steady wind (walking is 1.15)
    steps: [0, 0.55, 1], // sail settings W/S step through: furled, half, full
    startStep: 1,
    accelTau: 1.4, // s: time constant to pick up speed
    dragTau: 2.6, // s: time constant to coast down (furled sail / heading into the wind)
    trimTau: 0.7, // s: how fast the sail opens / furls when the step changes
    // point-of-sail curve f(rel): rel = angle between the bow and the direction the wind blows TO
    // (0 = running straight downwind, 90 = beam reach, 180 = dead into the wind)
    run: 0.75, // f(0)
    beamReach: 1.0, // f(90)
    upwind: 0.35, // f(180). D6: cozy - you can always crawl into the wind
    noGo: false, // true = realistic: inside noGoDeg of dead upwind the sail only luffs (speed 0, you must tack)
    noGoDeg: 40,
    rudderRate: 4, // 1/s: rudder follows the key
    rudderReturn: 3, // 1/s: rudder centres when no key is held
    turnRate: 1.35, // rad / s at full rudder and turnRefSpeed or faster
    turnRefSpeed: 0.9,
    turnFloor: 0.3, // rad / s even when stopped (sculling) so a boat nosed into a shore can always turn away
  },

  // ---- wind (pure function of time + seed) ----
  wind: {
    swingDeg: 110, // slow swing of the wind direction (amplitude) ...
    swingPeriod: 300, // ... over this many seconds
    wobbleDeg: 35, // faster wobble on top
    wobblePeriod: 83,
    gust: 0.18, // strength swing (1 +- gust)
    gustPeriod: 19,
  },

  // ---- the sea world (src/world/seagen.js replaces the WFC; islands are upstream tiles) ----
  world: {
    islandScale: 15, // world units: feature size of the island noise (a tile is 2)
    // value-noise octaves [size factor, weight]; weights sum to 1 so the noise lives in 0..1
    octaves: [[1, 0.58], [0.43, 0.29], [0.16, 0.13]],
    threshold: 0.6, // noise above this is land (raise = less land)
    startClear: 5, // radius (world units) of open water guaranteed around the start
    firstIsland: [6, -8, 4.4, 0.65], // x, z, radius, strength: one island just up-screen of the start
    landMin: 0.42, // a cell is an island TILE only if the field is above this everywhere in it (the rest is printed beach)
    hullClear: 0.04, // the hull keeps this far off the water line
    beach: 1.4, // shader: beach width factor on the land side (higher = narrower sand)
    fieldSub: 16, // texels per tile edge of the island-field texture the page shader reads
    // tile pool for island cells: upstream weights (CONFIG.wfc.weights) x biome multipliers x these extra factors
    tileWeights: { meadow: 0.7, meadow_flowers: 1.1, house: 0.9, church: 0.8, manor: 0.7, windmill: 1.3, barn_farm: 1.2 },
    excludeTiles: ['pond', 'desert_oasis', 'frozen_pond'], // inland water on a small island reads odd
  },

  // ---- paper-theatre sea (src/render/waves.js, decision D3) ----
  waves: {
    body: '#8fd0d6', rim: '#fbf3df', humps: 3, // strip colours (albedo) and crests per strip
    maxStrips: 160,
    radius: 7.5, // strips stand within this distance of the boat (world units) ...
    spacingX: 2.0, spacingZ: 1.05, density: 0.55, // ... on a world lattice (rows staggered), this share of lattice points used
    width: 1.3, height: 0.22, // strip size (randomised +-)
    sway: 0.07, swayPeriod: 3.2, bob: 0.01, // stage wave machine: sideways slide (alternate rows opposite), period (s), bob
    riseTime: 0.5, foldTime: 0.35, // s to fold up / down
    shoreKeep: -0.45, // strips need the island field below this at both ends (stay off beaches)
    boatClear: 0.75, // strips fold down within this distance of the boat (never through the hull)
    wakeColor: '#f6efdc', wakeMax: 60, wakeEvery: 0.22, wakeBack: 0.42, wakeLife: 2.2,
    wakeSpread: 0.22, wakeAngle: 0.35, wakeWidth: 0.05, wakeLength: 0.32, wakeMinSpeed: 0.15,
    windColor: '#fbf6e8', windCount: 4, windLife: 5, windAhead: 4, windSpread: 3.5, windSpeed: 1.4, windLength: 0.75, windWidth: 0.045,
  },

  // ---- lighthouses (src/game/lighthouses.js): the sea's lanterns ----
  lighthouses: {
    region: 7, chance: 0.8, tries: 40, // at most one per region x region cells, placed in this share of regions
    landMin: 0.1, landMax: 0.5, // on the beach: island field between these (world units above the water line)
    reach: 1.3, // open water (field < -0.35) must lie within this distance
    showRadius: 13, riseRadius: 9, riseTime: 0.35, foldTime: 0.3, // pop-up like a tile
    catchRadius: 1.9, flashTime: 0.6, // sail this close past a standing tower to light it
    scale: 1.15, towerHeight: 0.62, lampHeight: 0.12, bands: 5,
    paint: '#f4ecd9', stripe: '#c4553a', trim: '#5a3a28', rock: '#8d8275', lampDark: '#6c5a44', lampGlow: '#ffc45a', glow: 3.2,
    beamColor: '#ffe2a0', beamOpacity: 0.32, beamLength: 3.4, beamWidth: 0.22, beamSpeed: 0.9,
  },

  // ---- what upstream's game pieces do at sea ----
  game: {
    scrapPickRadius: 0.6, // a boat is bigger than a pair of feet
    scrapDensity: 0.14, // at sea nearly every candidate cell finds open water: this matches upstream's ~1 piece per 7 cells (I20)
    scrapSeaClear: 0.3, // scraps float on open water: island field below minus this
    lanternCatchRadius: 1.6, // lamps on beaches can be lit from the water
  },

  // ---- automatic quality (src/render/governor.js, decision D17) ----
  perf: {
    // cheapest change first: pixel density (no shader recompile), then the upstream quality presets
    ladder: [
      { quality: 'high', dpr: 2 },
      { quality: 'high', dpr: 1.5 },
      { quality: 'med', dpr: 1.25 },
      { quality: 'med', dpr: 1 },
      { quality: 'low', dpr: 1 },
      { quality: 'low', dpr: 0.75 },
    ],
    targetMs: 19, // median frame above this (~52 fps) -> one rung down
    panicMs: 33, // above this (~30 fps) -> two rungs down
    windowS: 1.2, // seconds of frames per verdict
    settleS: 0.6, // ignore frames this long after a change (target rebuild / shader recompile)
    calibrateFirstS: 4.5, // first visit: keep the loading page up at most this long while it settles
    calibrateRepeatS: 1.6, // later visits (a saved rung exists)
  },

  // ---- boat motion (all on the rig: the gameplay position stays steady) ----
  motion: {
    bobAmp: 0.014, // up / down on the swell
    bobHz: 0.42,
    pitchDeg: 2.2,
    rollDeg: 2.6,
    heelDeg: 7, // lean away from the wind at full sail on a beam reach
    turnRollDeg: 4, // lean out of a turn
    sailFlutterDeg: 6, // luffing sail / pennant flap
    splashEvery: 0.8, // world units between bow-splash 'step' events (audio)
  },
};

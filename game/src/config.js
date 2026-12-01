// Crystal Comet — the numbers that tune the game, in one place.
// The stage is a fixed 1280x720 field; the renderer letterboxes it into
// any window, so the rules never depend on the player's screen size.

export const STAGE = { width: 1280, height: 720, floorY: 648 };

// One simulation step: sixty ticks a second, on every display.
export const STEP = 1 / 60;

export const SHIP = {
  width: 46,
  height: 38,
  speed: 520,
  shotGap: 0.16,
  shieldSeconds: 1.6,
};

export const BOLT = { width: 6, height: 18, speed: 780, maxAlive: 48 };

export const LIVES_AT_START = 3;

// The swarm, three kinds: slow drifting shards, lunging darts and
// armoured bulwarks that take several hits.
export const FOE = {
  shard: { size: 40, hp: 1, speed: 118, score: 20, coreOdds: 0.22 },
  dart: { size: 30, hp: 1, speed: 258, score: 35, coreOdds: 0.12 },
  bulwark: { size: 74, hp: 4, speed: 62, score: 90, coreOdds: 0.55 },
  maxAlive: 40,
};

export const CORE = { size: 22, fallSpeed: 150, score: 25, maxAlive: 24, lifeSeconds: 7 };

// Each wave asks for a kill quota; later waves come faster and thicker.
export const WAVE = {
  firstQuota: 10,
  quotaGrowth: 4,
  spawnStart: 0.88,
  spawnFastest: 0.34,
  spawnTighten: 0.92,
  speedGain: 13,
  clearBonus: 150,
};

// How long a green core's twin guns last.
export const TWIN_SECONDS = 12;

export const PALETTE = {
  void: '#070a18',
  deep: '#0d1230',
  nebulaA: '#1b2a6b',
  nebulaB: '#4b1d63',
  star: '#dfe8ff',
  ship: '#37f2d4',
  shipCore: '#eafffb',
  bolt: '#ffe45e',
  shard: '#ff5d7a',
  dart: '#ff9f43',
  bulwark: '#c86bff',
  core: '#5ee7ff',
  twin: '#8dff6e',
  panel: '#101736ee',
  panelEdge: '#37f2d4',
  ink: '#f2f6ff',
  dim: '#93a4c8',
  warn: '#ffb3c1',
  darkIcon: '#2a3358',
};

export const FONT = '"Trebuchet MS", "Segoe UI", system-ui, sans-serif';

export const BEST_SCORE_KEY = 'crystal-comet.best-score';

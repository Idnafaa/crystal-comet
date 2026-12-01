// Crystal Comet — staged scenes for the screenshots.
//
// The four screenshots are posed, not played live: each scene builds
// a run, drives it with a simple autopilot until the frame looks
// busy, then freezes it so the picture is the same every time the
// page is opened with the matching ?shot= query. The autopilot only
// steers toward the nearest foe and holds the trigger; everything it
// does goes through the same advance() the live game uses.

import { STEP } from './config.js';
import { startRun, advance, summonFoe, waveQuota } from './world.js';

const MAX_TICKS = 60 * 120;

function autopilot(run) {
  let target = null;
  let best = Infinity;
  for (const foe of run.foes) {
    const span = Math.abs(foe.x - run.ship.x) + Math.abs(foe.y - run.ship.y) * 0.4;
    if (span < best) {
      best = span;
      target = foe;
    }
  }
  const ax = target ? Math.max(-1, Math.min(1, (target.x - run.ship.x) / 70)) : 0;
  return { ax, ay: 0, fire: true, tx: null, ty: null };
}

function driveUntil(run, ready) {
  for (let tick = 0; tick < MAX_TICKS; tick += 1) {
    advance(run, autopilot(run), STEP);
    if (run.over) break;
    if (ready(run)) return true;
  }
  return false;
}

function topUpFoes(run, count) {
  let guard = 0;
  while (run.foes.length < count && guard < 40) {
    guard += 1;
    summonFoe(run);
    const foe = run.foes[run.foes.length - 1];
    foe.y = 60 + ((guard * 97) % 380);
    foe.x = 120 + ((guard * 211) % 1040);
  }
}

/** Drop one core into the frame so the core-diving hook reads at a glance. */
function placeCore(run, kind, x, y) {
  if (run.cores.length >= 24) return;
  run.cores.push({ kind, x, y, vx: 0, vy: 40, life: 7 });
}

function stageStart(seed) {
  const run = startRun(seed);
  const spots = [
    ['shard', 300, 150],
    ['dart', 620, 110],
    ['shard', 900, 190],
    ['bulwark', 1040, 300],
    ['shard', 180, 330],
    ['dart', 760, 320],
    ['shard', 480, 240],
  ];
  for (const [kind, x, y] of spots) summonFoe(run, kind, x, y);
  for (let i = 0; i < 24; i += 1) {
    advance(run, { ax: 0, ay: 0, fire: false, tx: null, ty: null }, STEP);
  }
  return { run, phase: 'title' };
}

function stagePlay(seed) {
  const run = startRun(seed);
  driveUntil(run, (r) => r.wave >= 3 && r.foes.length >= 5);
  run.score = 1265;
  run.chain = 4;
  run.kills = 6;
  run.twinLeft = 12;
  topUpFoes(run, 6);
  placeCore(run, 'chain', run.ship.x + 120, run.ship.y - 190);
  return { run, phase: 'playing' };
}

function stageWave(seed) {
  const run = startRun(seed);
  driveUntil(run, (r) => r.wave >= 4 && r.foes.length >= 5);
  run.score = 2730;
  run.chain = 5;
  run.kills = 10;
  run.twinLeft = 8;
  topUpFoes(run, 5);
  placeCore(run, 'twin', run.ship.x - 140, run.ship.y - 220);
  let bulwarks = run.foes.filter((foe) => foe.kind === 'bulwark').length;
  let guard = 0;
  while (bulwarks < 2 && guard < 6) {
    guard += 1;
    const foe = summonFoe(run, 'bulwark', 330 + guard * 320, 140 + guard * 70);
    foe.y = 140 + guard * 70;
    bulwarks += 1;
  }
  return { run, phase: 'playing' };
}

function stageEnd(seed) {
  const run = startRun(seed);
  driveUntil(run, (r) => r.wave >= 3 && r.foes.length >= 4);
  run.score = 1265;
  run.wave = 3;
  run.lives = 0;
  run.over = true;
  run.chain = 1;
  run.twinLeft = 0;
  topUpFoes(run, 4);
  return { run, phase: 'over' };
}

/**
 * Build one posed scene. kind is one of 'start', 'play', 'wave', 'end'.
 * Returns { run, phase } — the frozen run and the overlay to paint.
 */
export function stageScene(kind, seed) {
  switch (kind) {
    case 'play':
      return stagePlay(seed);
    case 'wave':
      return stageWave(seed);
    case 'end':
      return stageEnd(seed);
    case 'start':
    default:
      return stageStart(seed);
  }
}

/** The scene names shots.json may ask for. */
export const SCENE_NAMES = ['start', 'play', 'wave', 'end'];

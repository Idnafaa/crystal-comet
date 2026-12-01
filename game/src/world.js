// Crystal Comet — the match simulation.
//
// One run holds the ship, its bolts, the swarm, the falling cores and
// the sparks left behind when something breaks. Everything here is
// pure arithmetic on that state: no drawing, no sound, no DOM. The
// main loop feeds it a control pad sixty times a second and gets back
// a list of things that happened, so the loop can play the matching
// sound and update the status line.

import {
  STAGE,
  STEP,
  SHIP,
  BOLT,
  LIVES_AT_START,
  FOE,
  CORE,
  WAVE,
  TWIN_SECONDS,
} from './config.js';
import { makeRandom, pickInRange, chance } from './random.js';

const SHIP_RADIUS = 17;
const PICKUP_RADIUS = 27;

/** How many kills finish a wave. */
export function waveQuota(wave) {
  return WAVE.firstQuota + WAVE.quotaGrowth * (wave - 1);
}

/** Seconds between spawns on a wave; later waves spawn faster. */
export function spawnGap(wave) {
  const gap = WAVE.spawnStart * Math.pow(WAVE.spawnTighten, wave - 1);
  return Math.max(WAVE.spawnFastest, gap);
}

/** Kills so far against the current wave's quota, 0..1. */
export function waveProgress(run) {
  return Math.min(1, run.kills / waveQuota(run.wave));
}

/** A fresh run: ship parked low-centre, swarm about to arrive. */
export function startRun(seed) {
  return {
    seed,
    rng: makeRandom(seed),
    time: 0,
    score: 0,
    chain: 1,
    lives: LIVES_AT_START,
    wave: 1,
    kills: 0,
    twinLeft: 0,
    shieldLeft: 0,
    over: false,
    ship: { x: STAGE.width / 2, y: 560, cool: 0, tilt: 0 },
    bolts: [],
    foes: [],
    cores: [],
    sparks: [],
    spawnIn: 0.6,
  };
}

function pickKind(rng, wave) {
  const bag = [['shard', 10]];
  if (wave >= 2) bag.push(['dart', 3 + wave]);
  if (wave >= 3) bag.push(['bulwark', wave]);
  let total = 0;
  for (const [, weight] of bag) total += weight;
  let roll = rng() * total;
  for (const [kind, weight] of bag) {
    roll -= weight;
    if (roll <= 0) return kind;
  }
  return 'shard';
}

/** Bring one foe in at the top of the field. */
export function summonFoe(run, kind, x, y) {
  const kindName = kind ?? pickKind(run.rng, run.wave);
  const spec = FOE[kindName];
  const foe = {
    kind: kindName,
    x: x ?? pickInRange(run.rng, 50, STAGE.width - 50),
    y: y ?? -spec.size,
    hp: spec.hp,
    maxHp: spec.hp,
    r: spec.size / 2,
    speed: spec.speed + WAVE.speedGain * (run.wave - 1),
    score: spec.score,
    coreOdds: spec.coreOdds,
    wob: pickInRange(run.rng, 0, Math.PI * 2),
    dashIn: pickInRange(run.rng, 0.8, 1.8),
    dashLeft: 0,
    dvx: 0,
    dvy: 1,
    flash: 0,
  };
  run.foes.push(foe);
  return foe;
}

function scatterSparks(run, x, y, color, count, power) {
  for (let i = 0; i < count; i += 1) {
    const angle = run.rng() * Math.PI * 2;
    const push = pickInRange(run.rng, power * 0.3, power);
    run.sparks.push({
      x,
      y,
      vx: Math.cos(angle) * push,
      vy: Math.sin(angle) * push,
      life: pickInRange(run.rng, 0.35, 0.7),
      max: 0.7,
      color,
      size: pickInRange(run.rng, 2, 4.5),
    });
  }
}

function looseCore(run, foe) {
  if (run.cores.length >= CORE.maxAlive) return;
  const twin = chance(run.rng, 0.25);
  run.cores.push({
    kind: twin ? 'twin' : 'chain',
    x: foe.x,
    y: foe.y,
    vx: pickInRange(run.rng, -40, 40),
    vy: CORE.fallSpeed * 0.6,
    life: CORE.lifeSeconds,
  });
}

function downFoe(run, index, events) {
  const foe = run.foes[index];
  run.foes.splice(index, 1);
  run.score += foe.score * run.chain;
  run.kills += 1;
  const burstColor = foe.kind === 'shard' ? '#ff5d7a' : foe.kind === 'dart' ? '#ff9f43' : '#c86bff';
  scatterSparks(run, foe.x, foe.y, burstColor, foe.kind === 'bulwark' ? 22 : 13, 260);
  if (chance(run.rng, foe.coreOdds)) looseCore(run, foe);
  events.push({ type: 'foeDown', kind: foe.kind, score: run.score });
  if (run.kills >= waveQuota(run.wave)) {
    run.score += WAVE.clearBonus;
    run.wave += 1;
    run.kills = 0;
    run.spawnIn = 1.1;
    events.push({ type: 'clear', wave: run.wave, bonus: WAVE.clearBonus, score: run.score });
  }
}

function hurtShip(run, events) {
  if (run.shieldLeft > 0 || run.over) return;
  run.lives -= 1;
  run.chain = 1;
  run.twinLeft = 0;
  run.shieldLeft = SHIP.shieldSeconds;
  scatterSparks(run, run.ship.x, run.ship.y, '#37f2d4', 22, 300);
  if (run.lives <= 0) {
    run.over = true;
    events.push({ type: 'over', score: run.score, wave: run.wave });
  } else {
    events.push({ type: 'hurt', lives: run.lives });
  }
}

function steerShip(run, pad, dt) {
  const ship = run.ship;
  let dx = 0;
  let dy = 0;
  if (pad.tx !== null && pad.tx !== undefined) {
    const reachX = pad.tx - ship.x;
    const reachY = pad.ty - ship.y;
    const span = Math.hypot(reachX, reachY);
    if (span > 4) {
      const step = Math.min(span, SHIP.speed * dt);
      dx = (reachX / span) * step;
      dy = (reachY / span) * step;
    }
  } else {
    dx = pad.ax * SHIP.speed * dt;
    dy = pad.ay * SHIP.speed * dt;
  }
  ship.x = Math.max(24, Math.min(STAGE.width - 24, ship.x + dx));
  ship.y = Math.max(28, Math.min(STAGE.floorY, ship.y + dy));
  const lean = dx === 0 ? 0 : Math.max(-0.4, Math.min(0.4, (dx / (SHIP.speed * dt)) * 0.28));
  ship.tilt += (lean - ship.tilt) * Math.min(1, dt * 14);
}

function fireGuns(run, events) {
  const ship = run.ship;
  const twin = run.twinLeft > 0;
  const offsets = twin ? [-15, 15] : [0];
  for (const off of offsets) {
    if (run.bolts.length >= BOLT.maxAlive) break;
    run.bolts.push({ x: ship.x + off, y: ship.y - 24 });
  }
  events.push({ type: 'shoot', twin });
}

function moveFoes(run, dt) {
  for (const foe of run.foes) {
    if (foe.flash > 0) foe.flash -= dt;
    if (foe.kind === 'dart') {
      if (foe.dashLeft > 0) {
        foe.dashLeft -= dt;
        foe.x += foe.dvx * foe.speed * 2.6 * dt;
        foe.y += foe.dvy * foe.speed * 2.6 * dt;
      } else {
        foe.dashIn -= dt;
        foe.y += foe.speed * dt;
        foe.x += Math.sin(run.time * 2.2 + foe.wob) * 34 * dt;
        if (foe.dashIn <= 0) {
          const dx = run.ship.x - foe.x;
          const dy = run.ship.y - foe.y;
          const span = Math.hypot(dx, dy) || 1;
          foe.dvx = dx / span;
          foe.dvy = dy / span;
          foe.dashLeft = 0.45;
          foe.dashIn = pickInRange(run.rng, 1.2, 2.4);
        }
      }
    } else if (foe.kind === 'shard') {
      foe.y += foe.speed * dt;
      foe.x += Math.sin(run.time * 1.7 + foe.wob) * 26 * dt;
    } else {
      foe.y += foe.speed * dt;
      foe.x += Math.sin(run.time * 0.9 + foe.wob) * 12 * dt;
    }
  }
  run.foes = run.foes.filter((foe) => foe.y < STAGE.height + 90 && foe.x > -120 && foe.x < STAGE.width + 120);
}

function moveCores(run, dt) {
  const ship = run.ship;
  const pull = Math.min(190, 130 + run.chain * 4);
  for (const core of run.cores) {
    core.life -= dt;
    const dx = ship.x - core.x;
    const dy = ship.y - core.y;
    const span = Math.hypot(dx, dy);
    if (span < pull) {
      core.vx += (dx / (span || 1)) * 900 * dt;
      core.vy += (dy / (span || 1)) * 900 * dt;
    } else {
      core.vx *= Math.max(0, 1 - 2.4 * dt);
      core.vy += (CORE.fallSpeed - core.vy) * Math.min(1, dt * 3);
    }
    core.x += core.vx * dt;
    core.y += core.vy * dt;
  }
  run.cores = run.cores.filter((core) => core.life > 0 && core.y < STAGE.height + 30);
}

function testHits(run, events) {
  for (let b = run.bolts.length - 1; b >= 0; b -= 1) {
    const bolt = run.bolts[b];
    for (let f = run.foes.length - 1; f >= 0; f -= 1) {
      const foe = run.foes[f];
      if (Math.abs(bolt.x - foe.x) < foe.r + 4 && Math.abs(bolt.y - foe.y) < foe.r + 10) {
        run.bolts.splice(b, 1);
        foe.hp -= 1;
        foe.flash = 0.09;
        if (foe.hp <= 0) downFoe(run, f, events);
        break;
      }
    }
  }

  if (run.shieldLeft <= 0) {
    for (let f = run.foes.length - 1; f >= 0; f -= 1) {
      const foe = run.foes[f];
      const dx = foe.x - run.ship.x;
      const dy = foe.y - run.ship.y;
      if (Math.hypot(dx, dy) < foe.r + SHIP_RADIUS) {
        scatterSparks(run, foe.x, foe.y, '#ffffff', 10, 200);
        run.foes.splice(f, 1);
        hurtShip(run, events);
        break;
      }
    }
  }

  for (let c = run.cores.length - 1; c >= 0; c -= 1) {
    const core = run.cores[c];
    const dx = core.x - run.ship.x;
    const dy = core.y - run.ship.y;
    if (Math.hypot(dx, dy) < PICKUP_RADIUS) {
      run.cores.splice(c, 1);
      run.chain += 1;
      run.score += CORE.score * run.chain;
      scatterSparks(run, core.x, core.y, core.kind === 'twin' ? '#8dff6e' : '#5ee7ff', 9, 180);
      if (core.kind === 'twin') {
        run.twinLeft = TWIN_SECONDS;
        events.push({ type: 'twin', seconds: TWIN_SECONDS, chain: run.chain, score: run.score });
      } else {
        events.push({ type: 'core', chain: run.chain, score: run.score });
      }
    }
  }
}

/**
 * One fixed step of the match.
 * pad: { ax, ay, fire, tx, ty } — axes -1..1, fire held, pointer target or null.
 * Returns the events of this step, in order.
 */
export function advance(run, pad, dt = STEP) {
  const events = [];
  if (run.over) return events;
  run.time += dt;
  if (run.twinLeft > 0) run.twinLeft -= dt;
  if (run.shieldLeft > 0) run.shieldLeft -= dt;

  steerShip(run, pad, dt);

  run.ship.cool -= dt;
  if (pad.fire && run.ship.cool <= 0) {
    run.ship.cool = SHIP.shotGap;
    fireGuns(run, events);
  }

  for (const bolt of run.bolts) bolt.y -= BOLT.speed * dt;
  run.bolts = run.bolts.filter((bolt) => bolt.y > -26);

  run.spawnIn -= dt;
  if (run.spawnIn <= 0 && run.foes.length < FOE.maxAlive) {
    summonFoe(run);
    run.spawnIn = spawnGap(run.wave) * pickInRange(run.rng, 0.75, 1.25);
  }

  moveFoes(run, dt);
  moveCores(run, dt);
  testHits(run, events);

  for (const spark of run.sparks) {
    spark.life -= dt;
    spark.x += spark.vx * dt;
    spark.y += spark.vy * dt;
    spark.vx *= Math.max(0, 1 - 2.2 * dt);
    spark.vy *= Math.max(0, 1 - 2.2 * dt);
  }
  run.sparks = run.sparks.filter((spark) => spark.life > 0);

  return events;
}

// Crystal Comet's rules and state — no drawing, no DOM here. The ship
// sweeps the lower sky, bolts fly upward, foes drift down in waves.
// Shattered foes drop crystal cores: dive for them and the score
// multiplier climbs, but one hit banks nothing and resets the chain —
// risk is what pays. step() advances one fixed tick and reports what
// happened as a bitmask of events.

import { BOLT, CORE, FOE, LIVES_AT_START, SHIP, STAGE, TWIN_SECONDS, WAVE } from './config.js';
import { chance, pickInRange } from './random.js';

export const KIND_SHARD = 'shard';
export const KIND_DART = 'dart';
export const KIND_BULWARK = 'bulwark';

export const EV = {
  SHOT: 1,
  POP: 2,
  CORE: 4,
  HURT: 8,
  OVER: 16,
  WAVE_CLEAR: 32,
  TWIN: 64,
};

function rectsOverlap(a, b) {
  return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
}

function makePool(count, makeOne) {
  const items = [];
  for (let i = 0; i < count; i += 1) items.push(makeOne());
  return items;
}

export function createWorld(random) {
  const ship = {
    x: 0, y: 0, w: SHIP.width, h: SHIP.height,
    shield: 0, shotTimer: 0, twinLeft: 0, lean: 0,
  };
  const bolts = makePool(BOLT.maxAlive, () => ({ active: false, x: 0, y: 0, w: BOLT.width, h: BOLT.height }));
  const foes = makePool(FOE.maxAlive, () => ({
    active: false, kind: KIND_SHARD, x: 0, y: 0, w: 0, h: 0,
    hp: 1, maxHp: 1, speed: 0, sway: 0, phase: 0, age: 0,
  }));
  const cores = makePool(CORE.maxAlive, () => ({ active: false, x: 0, y: 0, w: CORE.size, h: CORE.size, age: 0, twin: false }));
  const sparks = makePool(160, () => ({ active: false, x: 0, y: 0, vx: 0, vy: 0, age: 0, life: 0, size: 0, color: '' }));

  const state = {
    ship, bolts, foes, cores, sparks,
    score: 0, lives: LIVES_AT_START, wave: 1,
    chain: 0, multiplier: 1,
    killsThisWave: 0, killsNeeded: WAVE.firstQuota,
    spawnIn: 0, elapsed: 0, bannerLeft: 0, shakeLeft: 0,
  };

  function reset() {
    ship.x = (STAGE.width - ship.w) / 2;
    ship.y = STAGE.floorY - ship.h - 26;
    ship.shield = 0;
    ship.shotTimer = 0;
    ship.twinLeft = 0;
    ship.lean = 0;
    for (const list of [bolts, foes, cores, sparks]) {
      for (const item of list) item.active = false;
    }
    state.score = 0;
    state.lives = LIVES_AT_START;
    state.wave = 1;
    state.chain = 0;
    state.multiplier = 1;
    state.killsThisWave = 0;
    state.killsNeeded = WAVE.firstQuota;
    state.spawnIn = 0.6;
    state.elapsed = 0;
    state.bannerLeft = 2;
    state.shakeLeft = 0;
  }

  function freeSlot(list) {
    for (const item of list) if (!item.active) return item;
    return null;
  }

  function burst(x, y, color, count, speed) {
    for (let i = 0; i < count; i += 1) {
      const spark = freeSlot(sparks);
      if (spark === null) return;
      const angle = random() * Math.PI * 2;
      const pace = pickInRange(random, speed * 0.3, speed);
      spark.active = true;
      spark.x = x;
      spark.y = y;
      spark.vx = Math.cos(angle) * pace;
      spark.vy = Math.sin(angle) * pace - 40;
      spark.age = 0;
      spark.life = pickInRange(random, 0.3, 0.8);
      spark.size = pickInRange(random, 2, 5);
      spark.color = color;
    }
  }

  function chooseKind() {
    const roll = random();
    const bulwarkOdds = Math.min(0.06 + state.wave * 0.02, 0.24);
    const dartOdds = Math.min(0.18 + state.wave * 0.03, 0.42);
    if (roll < bulwarkOdds) return KIND_BULWARK;
    if (roll < bulwarkOdds + dartOdds) return KIND_DART;
    return KIND_SHARD;
  }

  function spawnFoe() {
    const foe = freeSlot(foes);
    if (foe === null) return;
    const kind = chooseKind();
    const spec = FOE[kind];
    foe.active = true;
    foe.kind = kind;
    foe.w = spec.size;
    foe.h = spec.size;
    foe.hp = spec.hp;
    foe.maxHp = spec.hp;
    foe.x = pickInRange(random, 30, STAGE.width - 30 - foe.w);
    foe.y = -foe.h - 6;
    foe.speed = spec.speed + WAVE.speedGain * (state.wave - 1) + pickInRange(random, -14, 22);
    foe.sway = pickInRange(random, 14, 52);
    foe.phase = pickInRange(random, 0, Math.PI * 2);
    foe.age = 0;
  }

  function nextSpawnDelay() {
    return Math.max(WAVE.spawnFastest, WAVE.spawnStart * WAVE.spawnTighten ** (state.wave - 1));
  }

  function dropCore(x, y, twin) {
    const core = freeSlot(cores);
    if (core === null) return;
    core.active = true;
    core.x = x - CORE.size / 2;
    core.y = y - CORE.size / 2;
    core.age = 0;
    core.twin = twin;
  }

  function looseBolt(offsetX) {
    const bolt = freeSlot(bolts);
    if (bolt === null) return;
    bolt.active = true;
    bolt.x = ship.x + ship.w / 2 + offsetX - bolt.w / 2;
    bolt.y = ship.y - bolt.h + 4;
  }

  function damageShip(events) {
    state.lives -= 1;
    state.chain = 0;
    state.multiplier = 1;
    ship.shield = SHIP.shieldSeconds;
    ship.twinLeft = 0;
    state.shakeLeft = 0.35;
    burst(ship.x + ship.w / 2, ship.y + ship.h / 2, '#ff5d7a', 26, 320);
    events |= EV.HURT;
    if (state.lives <= 0) events |= EV.OVER;
    return events;
  }

  function steerShip(dt, move, target) {
    let vx = move.x * SHIP.speed;
    let vy = move.y * SHIP.speed * 0.72;
    if (target !== null) {
      const dx = target.x - (ship.x + ship.w / 2);
      const dy = target.y - (ship.y + ship.h / 2);
      vx = Math.max(-SHIP.speed * 1.5, Math.min(SHIP.speed * 1.5, dx * 9));
      vy = Math.max(-SHIP.speed, Math.min(SHIP.speed, dy * 9));
      if (Math.abs(dx) < 4) vx = 0;
      if (Math.abs(dy) < 4) vy = 0;
    }
    ship.x = Math.max(8, Math.min(STAGE.width - ship.w - 8, ship.x + vx * dt));
    ship.y = Math.max(STAGE.height * 0.45, Math.min(STAGE.floorY - ship.h - 6, ship.y + vy * dt));
    ship.lean = Math.max(-1, Math.min(1, vx / SHIP.speed));
  }

  function updateBolts(dt) {
    for (const bolt of bolts) {
      if (!bolt.active) continue;
      bolt.y -= BOLT.speed * dt;
      if (bolt.y + bolt.h < 0) bolt.active = false;
    }
  }

  function updateFoes(dt, harmless) {
    let events = 0;
    for (const foe of foes) {
      if (!foe.active) continue;
      foe.age += dt;
      const surge = foe.kind === KIND_DART ? Math.max(0, Math.sin(foe.age * 2.2)) * 60 : 0;
      foe.y += (foe.speed + surge) * dt;
      foe.x += Math.sin(foe.age * 1.7 + foe.phase) * foe.sway * dt;
      foe.x = Math.max(4, Math.min(STAGE.width - foe.w - 4, foe.x));
      if (foe.y > STAGE.height + 10) {
        foe.active = false;
        // A foe that slips past costs the chain, never a life.
        if (!harmless && state.chain > 0) {
          state.chain = 0;
          state.multiplier = 1;
        }
        continue;
      }
      if (harmless) continue;
      for (const bolt of bolts) {
        if (!bolt.active || !rectsOverlap(bolt, foe)) continue;
        bolt.active = false;
        foe.hp -= 1;
        burst(bolt.x, bolt.y, '#ffe45e', 4, 160);
        if (foe.hp <= 0) {
          foe.active = false;
          const spec = FOE[foe.kind];
          state.score += spec.score * state.multiplier;
          state.killsThisWave += 1;
          burst(
            foe.x + foe.w / 2, foe.y + foe.h / 2,
            foe.kind === KIND_BULWARK ? '#c86bff' : '#ff5d7a',
            foe.kind === KIND_BULWARK ? 24 : 12, 240,
          );
          events |= EV.POP;
          if (chance(random, spec.coreOdds)) dropCore(foe.x + foe.w / 2, foe.y + foe.h / 2, false);
          else if (chance(random, 0.045)) dropCore(foe.x + foe.w / 2, foe.y + foe.h / 2, true);
        }
        break;
      }
      if (!foe.active) continue;
      if (ship.shield <= 0 && rectsOverlap(foe, ship)) {
        foe.active = false;
        events = damageShip(events);
        if (events & EV.OVER) return events;
      }
    }
    return events;
  }

  function updateCores(dt, harmless) {
    let events = 0;
    for (const core of cores) {
      if (!core.active) continue;
      core.age += dt;
      core.y += CORE.fallSpeed * dt;
      if (!harmless) {
        // A core passing near the ship is drawn toward it — diving close
        // is rewarded, which keeps the risk dive tempting, not fiddly.
        // A longer chain pulls from further away: skill earns reach.
        const magnet = Math.min(130 + state.chain * 4, 190);
        const dx = ship.x + ship.w / 2 - (core.x + core.w / 2);
        const dy = ship.y + ship.h / 2 - (core.y + core.h / 2);
        const distSq = dx * dx + dy * dy;
        if (distSq < magnet * magnet && distSq > 1) {
          const pull = 260 * dt;
          const dist = Math.sqrt(distSq);
          core.x += (dx / dist) * pull;
          core.y += (dy / dist) * pull;
        }
      }
      if (core.age > CORE.lifeSeconds || core.y > STAGE.height) {
        core.active = false;
        continue;
      }
      if (!harmless && rectsOverlap(core, ship)) {
        core.active = false;
        if (core.twin) {
          ship.twinLeft = TWIN_SECONDS;
          events |= EV.TWIN;
        } else {
          state.chain += 1;
          state.multiplier = 1 + Math.floor(state.chain / 4);
          state.score += CORE.score * state.multiplier;
          events |= EV.CORE;
        }
      }
    }
    return events;
  }

  function updateSparks(dt) {
    for (const spark of sparks) {
      if (!spark.active) continue;
      spark.age += dt;
      if (spark.age >= spark.life) {
        spark.active = false;
        continue;
      }
      spark.x += spark.vx * dt;
      spark.y += spark.vy * dt;
      spark.vy += 300 * dt;
    }
  }

  function countActiveFoes() {
    let count = 0;
    for (const foe of foes) if (foe.active) count += 1;
    return count;
  }

  /**
   * Advance one tick. `move` is {x, y} in -1..1, `target` an optional
   * stage-space pointer the ship glides toward, `firing` the trigger,
   * `harmless` runs the sky as a title-screen backdrop (no collisions).
   */
  function step(dt, move, target, firing, harmless) {
    let events = 0;
    state.elapsed += dt;
    if (state.bannerLeft > 0) state.bannerLeft -= dt;
    if (state.shakeLeft > 0) state.shakeLeft -= dt;
    if (ship.shield > 0) ship.shield -= dt;
    if (ship.twinLeft > 0) ship.twinLeft -= dt;

    steerShip(dt, move, target);

    ship.shotTimer -= dt;
    if (firing && ship.shotTimer <= 0 && !harmless) {
      ship.shotTimer = SHIP.shotGap;
      if (ship.twinLeft > 0) {
        looseBolt(-13);
        looseBolt(13);
      } else {
        looseBolt(0);
      }
      events |= EV.SHOT;
    }
    updateBolts(dt);

    state.spawnIn -= dt;
    if (state.spawnIn <= 0 && state.killsThisWave + countActiveFoes() < state.killsNeeded) {
      spawnFoe();
      state.spawnIn = nextSpawnDelay() * pickInRange(random, 0.7, 1.25);
    }

    events |= updateFoes(dt, harmless);
    if (events & EV.OVER) return events;
    events |= updateCores(dt, harmless);
    updateSparks(dt);

    if (!harmless && state.killsThisWave >= state.killsNeeded && countActiveFoes() === 0) {
      state.score += WAVE.clearBonus * state.wave;
      state.wave += 1;
      state.killsThisWave = 0;
      state.killsNeeded = WAVE.firstQuota + WAVE.quotaGrowth * (state.wave - 1);
      state.bannerLeft = 2;
      state.spawnIn = 1.1;
      events |= EV.WAVE_CLEAR;
    }
    return events;
  }

  reset();
  return { state, reset, step };
}

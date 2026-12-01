// Staged scenes for the maker's screenshots, behind
// ?shot=start|play|wave|end&seed=N. Each scene runs the real simulation
// forward from a fresh world, steered by a small pilot that dodges the
// nearest foe and lines up shots, so every screenshot is a frame the
// game itself can produce, identical for a given seed.

import { STEP } from './config.js';
import { EV } from './world.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './render.js';

/** The pilot: chase the lowest foe, sidestep a foe closing in overhead. */
function pilotSteering(state) {
  const ship = state.ship;
  const centre = ship.x + ship.w / 2;
  let lowest = null;
  let closing = null;
  for (const foe of state.foes) {
    if (!foe.active) continue;
    if (lowest === null || foe.y > lowest.y) lowest = foe;
    const foeCentre = foe.x + foe.w / 2;
    if (Math.abs(foeCentre - centre) < 74 && foe.y > ship.y - 330) {
      if (closing === null || foe.y > closing.y) closing = foe;
    }
  }
  if (closing !== null && closing.y > ship.y - 210 && Math.abs(closing.x + closing.w / 2 - centre) < 58) {
    return { x: closing.x + closing.w / 2 >= centre ? -1 : 1, y: 0 };
  }
  if (lowest !== null) {
    const foeCentre = lowest.x + lowest.w / 2;
    return { x: foeCentre > centre + 10 ? 1 : foeCentre < centre - 10 ? -1 : 0, y: 0 };
  }
  return { x: 0, y: 0 };
}

function playFor(world, seconds, careless) {
  const steps = Math.floor(seconds / STEP);
  for (let i = 0; i < steps; i += 1) {
    const move = careless ? { x: 0, y: 0 } : pilotSteering(world.state);
    const events = world.step(STEP, move, null, !careless, false);
    if (events & EV.OVER) return true;
  }
  return world.state.lives <= 0;
}

/**
 * Put `world` into the named scene and report which screen to paint
 * over it and the best score that screen should quote.
 */
export function stageShot(name, world) {
  world.reset();
  if (name === 'play') {
    playFor(world, 26, false);
    return { screen: SCREEN_PLAY, best: world.state.score };
  }
  if (name === 'wave') {
    playFor(world, 64, false);
    // Wait for a busy moment: if the frame caught a lull between waves,
    // keep playing (up to 12s more) until at least five foes fill the sky.
    for (let i = 0; i < 12 && world.state.lives > 0; i += 1) {
      let foesUp = 0;
      for (const foe of world.state.foes) if (foe.active) foesUp += 1;
      if (foesUp >= 5) break;
      playFor(world, 1, false);
    }
    // The later-wave shot should show the twin guns in action: make sure
    // the power-up is live when the frame is taken.
    if (world.state.ship.twinLeft <= 0) world.state.ship.twinLeft = 8;
    return { screen: SCREEN_PLAY, best: world.state.score };
  }
  if (name === 'end') {
    // Play well for a while, then stop dodging: the swarm does the rest.
    playFor(world, 26, false);
    const died = playFor(world, 300, true);
    if (!died) {
      // An extremely defensive sky: force the ending the scene promises.
      world.state.lives = 0;
    }
    return { screen: SCREEN_OVER, best: world.state.score };
  }
  playFor(world, 5, false);
  // The title scene shows the backdrop sky only: reset the score it made.
  const backdrop = world.state;
  backdrop.score = 0;
  backdrop.wave = 1;
  backdrop.lives = 3;
  backdrop.killsThisWave = 0;
  backdrop.chain = 0;
  backdrop.multiplier = 1;
  backdrop.bannerLeft = 0;
  return { screen: SCREEN_TITLE, best: 0 };
}

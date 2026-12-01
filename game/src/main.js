// Boot, screens and the main loop. Input is sampled every frame, the
// world advances in fixed ticks, sound answers the world's events, and
// the renderer paints the result. Screens: title, play, paused, game
// over. ?shot=start|play|wave|end&seed=N stages a screenshot scene
// instead of the interactive game.

import { BEST_SCORE_KEY, STEP } from './config.js';
import { makeRandom } from './random.js';
import { createWorld, EV } from './world.js';
import { createInput, PRESS_MUTE, PRESS_PAUSE, PRESS_START } from './input.js';
import { createRenderer, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { createSoundBank } from './audio.js';
import { stageShot } from './shots.js';

// Cap how much real time one frame may swallow, so a tab that was
// hidden does not fast-forward the whole run when it returns.
const MAX_FRAME_SECONDS = 0.25;

const params = new URLSearchParams(window.location.search);
const shotName = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const renderer = createRenderer(canvas);
const world = createWorld(makeRandom(seed));
const sound = createSoundBank();

function loadBest() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_SCORE_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function storeBest(value) {
  try {
    window.localStorage.setItem(BEST_SCORE_KEY, String(value));
  } catch {
    // Private mode: the best score simply lasts for this visit.
  }
}

if (shotName) {
  const scene = stageShot(shotName, world);
  let painted = 0;
  const paint = () => {
    renderer.draw(world.state, scene.screen, scene.best);
    painted += 1;
    if (painted < 3) requestAnimationFrame(paint);
    else window.__shotReady = true;
  };
  requestAnimationFrame(paint);
} else {
  const input = createInput(canvas, (x) => renderer.toStageX(x), (y) => renderer.toStageY(y));
  let screen = SCREEN_TITLE;
  let best = loadBest();
  let accumulator = 0;
  let last = performance.now();

  const announce = (message) => {
    status.textContent = message;
  };

  function beginRun() {
    sound.unlock();
    world.reset();
    accumulator = 0;
    screen = SCREEN_PLAY;
    announce(`Crystal Comet launched. Wave 1, ${world.state.lives} lives.`);
  }

  function endRun() {
    screen = SCREEN_OVER;
    if (world.state.score > best) {
      best = world.state.score;
      storeBest(best);
    }
    sound.gameOver();
    announce(`Game over. Final score ${world.state.score}. Best ${best}.`);
  }

  function answerEvents(events) {
    if (events & EV.SHOT) sound.shoot();
    if (events & EV.POP) sound.pop(false);
    if (events & EV.CORE) sound.core(world.state.chain);
    if (events & EV.TWIN) sound.twin();
    if (events & EV.WAVE_CLEAR) {
      sound.waveClear();
      announce(`Wave ${world.state.wave - 1} cleared. Bonus banked.`);
    }
    if (events & EV.HURT) {
      sound.hurt();
      announce(world.state.lives === 1 ? 'Hull hit. One life left.' : `Hull hit. ${world.state.lives} lives left.`);
    }
    if (events & EV.OVER) endRun();
  }

  function consumePresses() {
    const presses = input.takePresses();
    if (presses & PRESS_MUTE) sound.toggleMute();
    if (presses & PRESS_START) {
      if (screen === SCREEN_TITLE || screen === SCREEN_OVER) beginRun();
      else if (screen === SCREEN_PAUSED) screen = SCREEN_PLAY;
    }
    if (presses & PRESS_PAUSE) {
      if (screen === SCREEN_PLAY) {
        screen = SCREEN_PAUSED;
        announce('Paused.');
      } else if (screen === SCREEN_PAUSED) {
        screen = SCREEN_PLAY;
        announce('Playing.');
      }
    }
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME_SECONDS);
    last = now;
    consumePresses();
    if (screen === SCREEN_PLAY || screen === SCREEN_TITLE) {
      const backdrop = screen === SCREEN_TITLE;
      while (accumulator >= STEP && (screen === SCREEN_PLAY || screen === SCREEN_TITLE)) {
        const move = backdrop ? { x: 0, y: 0 } : input.axes();
        const target = backdrop ? null : input.pointerTarget();
        const firing = !backdrop && input.firing();
        const events = world.step(STEP, move, target, firing, backdrop);
        if (!backdrop) answerEvents(events);
        accumulator -= STEP;
        if (screen !== SCREEN_PLAY && screen !== SCREEN_TITLE) break;
      }
    } else {
      accumulator = 0;
    }
    renderer.draw(world.state, screen, best);
  }

  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });

  announce('Crystal Comet. Press Space or click to launch.');
  requestAnimationFrame(frame);
}

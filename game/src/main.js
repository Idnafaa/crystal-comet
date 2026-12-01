// Crystal Comet — wiring: canvas, loop, phases, sound, status line.
//
// The loop runs on a fixed 1/60 step so the match plays the same on
// any display. Phases are title -> playing -> paused -> over, with
// Space restarting instantly from the title and the game-over panel.
// With ?shot=start|play|wave|end in the URL the page instead poses
// one frozen scene for the screenshots and never starts the loop.

import { STAGE, STEP, BEST_SCORE_KEY } from './config.js';
import { createInput, PRESS_START, PRESS_PAUSE, PRESS_MUTE } from './input.js';
import { buildSoundboard } from './audio.js';
import { startRun, advance } from './world.js';
import { drawScene } from './render.js';
import { stageScene } from './shots.js';

const canvas = document.getElementById('game');
const statusEl = document.getElementById('status');
const ctx = canvas.getContext('2d');
const params = new URLSearchParams(window.location.search);

const seedParam = Number(params.get('seed'));
const seed = Number.isFinite(seedParam) && seedParam > 0 ? seedParam : (Math.random() * 0x7fffffff) | 0;
const shotKind = params.get('shot');

const sounds = buildSoundboard();
let best = 0;
try {
  best = Number(window.localStorage.getItem(BEST_SCORE_KEY) ?? 0) || 0;
} catch {
  best = 0;
}
function saveBest(value) {
  best = value;
  try {
    window.localStorage.setItem(BEST_SCORE_KEY, String(value));
  } catch {
    // A best score the browser will not keep is not worth an error.
  }
}

const view = { scale: 1, ox: 0, oy: 0, dpr: 1 };

function fitCanvas() {
  view.dpr = Math.min(2, window.devicePixelRatio || 1);
  const w = window.innerWidth;
  const h = window.innerHeight;
  canvas.width = Math.round(w * view.dpr);
  canvas.height = Math.round(h * view.dpr);
  view.scale = Math.min(w / STAGE.width, h / STAGE.height);
  view.ox = (w - STAGE.width * view.scale) / 2;
  view.oy = (h - STAGE.height * view.scale) / 2;
}

const pad = createInput(
  canvas,
  (clientX) => (clientX - canvas.getBoundingClientRect().left - view.ox) / view.scale,
  (clientY) => (clientY - canvas.getBoundingClientRect().top - view.oy) / view.scale,
);

let lastStatus = '';
function setStatus(text) {
  if (text === lastStatus) return;
  lastStatus = text;
  statusEl.textContent = text;
}

function paint(run, phase, banner) {
  const dpr = view.dpr;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.fillStyle = '#070a18';
  ctx.fillRect(0, 0, window.innerWidth, window.innerHeight);
  ctx.setTransform(dpr * view.scale, 0, 0, dpr * view.scale, dpr * view.ox, dpr * view.oy);
  drawScene(ctx, run, { phase, banner, best, muted: sounds.isMuted() });
}

function reactTo(events) {
  for (const event of events) {
    if (event.type === 'shoot') {
      if (event.twin) sounds.twinShot();
      else sounds.shoot();
    } else if (event.type === 'foeDown') {
      sounds.foeDown();
    } else if (event.type === 'core') {
      sounds.corePickup();
    } else if (event.type === 'twin') {
      sounds.twinFanfare();
      setStatus(`Twin guns! Chain x${event.chain}.`);
    } else if (event.type === 'hurt') {
      sounds.hurt();
      setStatus(`Hit! ${event.lives} ${event.lives === 1 ? 'life' : 'lives'} left. Chain reset.`);
    } else if (event.type === 'clear') {
      sounds.waveClear();
      setStatus(`Wave ${event.wave - 1} clear! Bonus ${event.bonus}.`);
      return event;
    } else if (event.type === 'over') {
      sounds.gameOver();
      if (event.score > best) saveBest(event.score);
      setStatus(`Game over. Final score ${event.score}.`);
    }
  }
  return null;
}

if (shotKind) {
  // Posed scene: draw the frozen frame, repaint on resize, never play.
  const staged = stageScene(shotKind, seed);
  fitCanvas();
  window.addEventListener('resize', () => {
    fitCanvas();
    paint(staged.run, staged.phase, null);
  });
  paint(staged.run, staged.phase, null);
  setStatus(
    staged.phase === 'title'
      ? 'Crystal Comet. Title screen.'
      : staged.phase === 'over'
        ? `Game over. Final score ${staged.run.score}.`
        : `Crystal Comet, wave ${staged.run.wave}, score ${staged.run.score}.`,
  );
} else {
  let run = startRun(seed);
  let phase = 'title';
  let banner = null;
  let bannerUntil = 0;
  let lastTick = performance.now();
  let debt = 0;

  function beginRun() {
    run = startRun((Math.random() * 0x7fffffff) | 0);
    phase = 'playing';
    banner = null;
    sounds.launch();
    setStatus('Wave 1. Good luck.');
  }

  window.addEventListener('keydown', () => sounds.unlock(), { once: true });
  window.addEventListener('pointerdown', () => sounds.unlock(), { once: true });
  window.addEventListener('blur', () => {
    if (phase === 'playing') {
      phase = 'paused';
      setStatus('Paused.');
    }
  });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && phase === 'playing') {
      phase = 'paused';
      setStatus('Paused.');
    }
  });
  window.addEventListener('resize', fitCanvas);
  fitCanvas();

  function frame(now) {
    const elapsed = Math.min(0.1, (now - lastTick) / 1000);
    lastTick = now;

    const presses = pad.takePresses();
    if (presses & PRESS_MUTE) {
      const muted = sounds.toggleMuted();
      setStatus(muted ? 'Muted.' : 'Sound on.');
    }
    if (presses & PRESS_START) {
      sounds.unlock();
      if (phase === 'title' || phase === 'over') beginRun();
    }
    if (presses & PRESS_PAUSE) {
      if (phase === 'playing') {
        phase = 'paused';
        setStatus('Paused.');
      } else if (phase === 'paused') {
        phase = 'playing';
        setStatus(`Wave ${run.wave}. Score ${run.score}.`);
      }
    }

    if (phase === 'playing') {
      debt += elapsed;
      let guard = 0;
      while (debt >= STEP && guard < 5) {
        debt -= STEP;
        guard += 1;
        const axes = pad.axes();
        const pointer = pad.pointerTarget();
        const events = advance(
          run,
          { ax: axes.x, ay: axes.y, fire: pad.firing(), tx: pointer ? pointer.x : null, ty: pointer ? pointer.y : null },
          STEP,
        );
        const cleared = reactTo(events);
        if (cleared) {
          banner = { text: `WAVE ${cleared.wave - 1} CLEAR!  +${cleared.bonus}`, left: 1.8 };
          bannerUntil = performance.now() + 1800;
        }
        if (run.over) phase = 'over';
      }
      if (guard === 5) debt = 0;
    } else {
      run.time += elapsed;
      debt = 0;
    }

    if (banner && performance.now() > bannerUntil) banner = null;
    if (banner) banner.left = Math.max(0, (bannerUntil - performance.now()) / 1000);
    paint(run, phase, banner);
    requestAnimationFrame(frame);
  }

  setStatus('Crystal Comet. Press Space to fly.');
  requestAnimationFrame(frame);
}

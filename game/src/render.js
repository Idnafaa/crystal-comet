// Drawing only: world state plus a screen name in, pixels out. A fixed
// 1280x720 stage is letterboxed into the window. Everything is drawn
// with canvas paths — a sleek comet-chaser ship, faceted crystal foes,
// glowing cores — over a two-band nebula with a slow parallax starfield.

import { FONT, LIVES_AT_START, PALETTE, STAGE } from './config.js';
import { KIND_BULWARK, KIND_DART } from './world.js';
import { makeRandom } from './random.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';

// The starfield is fixed at load: the same sky every visit.
const STARS = [];
{
  const random = makeRandom(20261201);
  for (let i = 0; i < 150; i += 1) {
    STARS.push({
      x: random() * STAGE.width,
      y: random() * STAGE.height,
      size: 1 + random() * 2.2,
      depth: 0.25 + random() * 0.75,
      twinkle: random() * Math.PI * 2,
    });
  }
}

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  const view = { scale: 1, x: 0, y: 0 };

  function fitCanvas() {
    const ratio = window.devicePixelRatio || 1;
    canvas.width = Math.round(window.innerWidth * ratio);
    canvas.height = Math.round(window.innerHeight * ratio);
    view.scale = Math.min(canvas.width / STAGE.width, canvas.height / STAGE.height);
    view.x = (canvas.width - STAGE.width * view.scale) / 2;
    view.y = (canvas.height - STAGE.height * view.scale) / 2;
  }
  window.addEventListener('resize', fitCanvas);
  fitCanvas();

  function label(value, x, y, size, color, align = 'center', weight = 700) {
    ctx.font = `${weight} ${size}px ${FONT}`;
    ctx.fillStyle = color;
    ctx.textAlign = align;
    ctx.textBaseline = 'alphabetic';
    ctx.fillText(value, x, y);
  }

  function paintSky(state) {
    const gradient = ctx.createLinearGradient(0, 0, 0, STAGE.height);
    gradient.addColorStop(0, PALETTE.deep);
    gradient.addColorStop(0.55, PALETTE.void);
    gradient.addColorStop(1, '#160b2e');
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, STAGE.width, STAGE.height);

    // Two soft nebula washes.
    for (const [x, y, r, color] of [[300, 170, 340, PALETTE.nebulaA], [1010, 480, 380, PALETTE.nebulaB]]) {
      const wash = ctx.createRadialGradient(x, y, 0, x, y, r);
      wash.addColorStop(0, `${color}55`);
      wash.addColorStop(1, `${color}00`);
      ctx.fillStyle = wash;
      ctx.fillRect(x - r, y - r, r * 2, r * 2);
    }

    for (const star of STARS) {
      const drift = (state.elapsed * 26 * star.depth) % (STAGE.height + 8);
      const y = (star.y + drift) % (STAGE.height + 8) - 4;
      const glow = 0.55 + 0.45 * Math.sin(state.elapsed * 2 + star.twinkle);
      ctx.globalAlpha = glow;
      ctx.fillStyle = PALETTE.star;
      ctx.fillRect(star.x, y, star.size, star.size);
    }
    ctx.globalAlpha = 1;

    // The comet lane's floor line.
    ctx.fillStyle = '#37f2d433';
    ctx.fillRect(0, STAGE.floorY, STAGE.width, 2);
    ctx.fillStyle = '#37f2d40f';
    ctx.fillRect(0, STAGE.floorY + 2, STAGE.width, STAGE.height - STAGE.floorY);
  }

  function paintShip(state) {
    const ship = state.ship;
    if (state.lives <= 0) return;
    // Blink while the shield recharges after a hit.
    if (ship.shield > 0 && Math.floor(ship.shield * 12) % 2 === 0) return;
    const cx = ship.x + ship.w / 2;
    const cy = ship.y + ship.h / 2;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(ship.lean * 0.28);
    // Engine flame.
    const flicker = 8 + Math.sin(state.elapsed * 40) * 3;
    ctx.fillStyle = '#ffb347';
    ctx.beginPath();
    ctx.moveTo(-7, ship.h / 2 - 2);
    ctx.lineTo(0, ship.h / 2 + flicker);
    ctx.lineTo(7, ship.h / 2 - 2);
    ctx.closePath();
    ctx.fill();
    // Wings and hull.
    ctx.fillStyle = PALETTE.ship;
    ctx.beginPath();
    ctx.moveTo(0, -ship.h / 2);
    ctx.lineTo(ship.w / 2, ship.h / 2 - 4);
    ctx.lineTo(ship.w / 4, ship.h / 2 - 12);
    ctx.lineTo(-ship.w / 4, ship.h / 2 - 12);
    ctx.lineTo(-ship.w / 2, ship.h / 2 - 4);
    ctx.closePath();
    ctx.fill();
    // Twin gun barrels, so the power-up is visible on the ship itself.
    if (ship.twinLeft > 0) {
      ctx.fillStyle = PALETTE.twin;
      ctx.fillRect(-14, -ship.h / 2 - 2, 4, 12);
      ctx.fillRect(10, -ship.h / 2 - 2, 4, 12);
    }
    ctx.fillStyle = PALETTE.shipCore;
    ctx.beginPath();
    ctx.arc(0, -2, 5.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    if (ship.shield > 0) {
      ctx.strokeStyle = '#5ee7ff88';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(cx, cy, 34, 0, Math.PI * 2);
      ctx.stroke();
    }
  }

  function paintFoe(foe) {
    const cx = foe.x + foe.w / 2;
    const cy = foe.y + foe.h / 2;
    const spin = foe.age * (foe.kind === KIND_DART ? 2.4 : 0.7) + foe.phase;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(spin);
    if (foe.kind === KIND_BULWARK) {
      ctx.fillStyle = PALETTE.bulwark;
      ctx.beginPath();
      for (let i = 0; i < 6; i += 1) {
        const a = (i / 6) * Math.PI * 2;
        const r = foe.w / 2;
        if (i === 0) ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r);
        else ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
      }
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#e9c6ff';
      ctx.beginPath();
      ctx.arc(0, 0, foe.w / 5, 0, Math.PI * 2);
      ctx.fill();
    } else if (foe.kind === KIND_DART) {
      ctx.fillStyle = PALETTE.dart;
      ctx.beginPath();
      ctx.moveTo(0, foe.h / 2);
      ctx.lineTo(foe.w / 2, -foe.h / 3);
      ctx.lineTo(0, -foe.h / 6);
      ctx.lineTo(-foe.w / 2, -foe.h / 3);
      ctx.closePath();
      ctx.fill();
    } else {
      ctx.fillStyle = PALETTE.shard;
      ctx.beginPath();
      ctx.moveTo(0, -foe.h / 2);
      ctx.lineTo(foe.w / 2, -foe.h / 8);
      ctx.lineTo(foe.w / 4, foe.h / 2);
      ctx.lineTo(-foe.w / 3, foe.h / 3);
      ctx.lineTo(-foe.w / 2, -foe.h / 4);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#ffd3dc';
      ctx.beginPath();
      ctx.moveTo(0, -foe.h / 4);
      ctx.lineTo(foe.w / 5, 0);
      ctx.lineTo(-foe.w / 6, foe.h / 5);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
    if (foe.kind === KIND_BULWARK && foe.hp < foe.maxHp) {
      ctx.fillStyle = '#00000066';
      ctx.fillRect(foe.x, foe.y - 12, foe.w, 6);
      ctx.fillStyle = PALETTE.twin;
      ctx.fillRect(foe.x, foe.y - 12, foe.w * (foe.hp / foe.maxHp), 6);
    }
  }

  function paintCore(core, elapsed) {
    const cx = core.x + core.w / 2;
    const cy = core.y + core.h / 2;
    // Blink as the core ages out.
    if (core.age > 5 && Math.floor(core.age * 6) % 2 === 0) return;
    const pulse = 1 + Math.sin(elapsed * 6 + core.x) * 0.12;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(pulse, pulse);
    ctx.rotate(elapsed * 1.8 + core.x);
    ctx.fillStyle = core.twin ? PALETTE.twin : PALETTE.core;
    ctx.beginPath();
    ctx.moveTo(0, -core.h / 2);
    ctx.lineTo(core.w / 3, -core.h / 6);
    ctx.lineTo(core.w / 2, 0);
    ctx.lineTo(core.w / 3, core.h / 6);
    ctx.lineTo(0, core.h / 2);
    ctx.lineTo(-core.w / 3, core.h / 6);
    ctx.lineTo(-core.w / 2, 0);
    ctx.lineTo(-core.w / 3, -core.h / 6);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(0, 0, 3.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function paintHud(state) {
    // Score, top centre, big.
    label('SCORE', STAGE.width / 2, 34, 17, PALETTE.dim);
    label(String(state.score), STAGE.width / 2, 74, 40, PALETTE.ink);
    if (state.multiplier > 1) {
      label(`x${state.multiplier} CHAIN ${state.chain}`, STAGE.width / 2, 102, 19, PALETTE.core);
    }
    // Lives, top-left corner, as little ships.
    label('LIVES', 26, 36, 17, PALETTE.dim, 'left');
    for (let i = 0; i < LIVES_AT_START; i += 1) {
      const x = 34 + i * 34;
      const y = 62;
      ctx.fillStyle = i < state.lives ? PALETTE.ship : PALETTE.darkIcon;
      ctx.beginPath();
      ctx.moveTo(x, y - 13);
      ctx.lineTo(x + 11, y + 10);
      ctx.lineTo(x, y + 4);
      ctx.lineTo(x - 11, y + 10);
      ctx.closePath();
      ctx.fill();
    }
    // Wave, top-right corner, with progress pips.
    label(`WAVE ${state.wave}`, STAGE.width - 26, 40, 26, PALETTE.ink, 'right');
    const pipTotal = Math.min(state.killsNeeded, 24);
    for (let i = 0; i < pipTotal; i += 1) {
      ctx.fillStyle = i < state.killsThisWave ? PALETTE.bolt : PALETTE.darkIcon;
      ctx.fillRect(STAGE.width - 26 - pipTotal * 12 + i * 12, 52, 8, 8);
    }
    if (state.ship.twinLeft > 0) {
      label(`TWIN GUNS ${Math.ceil(state.ship.twinLeft)}s`, STAGE.width - 26, 92, 17, PALETTE.twin, 'right');
    }
    if (state.bannerLeft > 0 && state.wave > 0) {
      label(`— WAVE ${state.wave} —`, STAGE.width / 2, 210, 44, PALETTE.bolt);
    }
  }

  function paintPanel(title, titleColor, lines, prompt) {
    const width = 680;
    const height = 150 + lines.length * 38 + 84;
    const x = (STAGE.width - width) / 2;
    const y = (STAGE.height - height) / 2;
    ctx.fillStyle = PALETTE.panel;
    ctx.fillRect(x, y, width, height);
    ctx.strokeStyle = PALETTE.panelEdge;
    ctx.lineWidth = 3;
    ctx.strokeRect(x, y, width, height);
    label(title, STAGE.width / 2, y + 88, 56, titleColor);
    lines.forEach((line, i) => {
      label(line.text, STAGE.width / 2, y + 150 + i * 38, line.size || 23, line.color || PALETTE.dim);
    });
    label(prompt, STAGE.width / 2, y + height - 34, 24, PALETTE.bolt);
  }

  function draw(state, screen, best) {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = PALETTE.void;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    const shakeX = state.shakeLeft > 0 ? Math.sin(state.elapsed * 90) * state.shakeLeft * 16 : 0;
    const shakeY = state.shakeLeft > 0 ? Math.cos(state.elapsed * 77) * state.shakeLeft * 12 : 0;
    ctx.setTransform(view.scale, 0, 0, view.scale, view.x + shakeX * view.scale, view.y + shakeY * view.scale);

    paintSky(state);
    for (const core of state.cores) if (core.active) paintCore(core, state.elapsed);
    for (const bolt of state.bolts) {
      if (!bolt.active) continue;
      ctx.fillStyle = PALETTE.bolt;
      ctx.fillRect(bolt.x, bolt.y, bolt.w, bolt.h);
      ctx.fillStyle = '#fff6bf';
      ctx.fillRect(bolt.x + 2, bolt.y + 3, 2, bolt.h - 6);
    }
    for (const foe of state.foes) if (foe.active) paintFoe(foe);
    for (const spark of state.sparks) {
      if (!spark.active) continue;
      ctx.globalAlpha = 1 - spark.age / spark.life;
      ctx.fillStyle = spark.color;
      ctx.fillRect(spark.x - spark.size / 2, spark.y - spark.size / 2, spark.size, spark.size);
    }
    ctx.globalAlpha = 1;
    paintShip(state);
    paintHud(state);

    if (screen === SCREEN_TITLE) {
      paintPanel('CRYSTAL COMET', PALETTE.ship, [
        { text: 'Blast the falling crystal swarm. Dive for the cores they drop', size: 22 },
        { text: 'to build your score chain — one hit and the chain is gone.', size: 22 },
        { text: 'Steer: arrow keys / WASD or mouse · Fire: hold Space or mouse', size: 21 },
        { text: 'Green cores grant TWIN GUNS. P pauses · M mutes.', size: 21 },
        { text: `Best score: ${best}`, color: PALETTE.core, size: 24 },
      ], 'Press Space or click to launch');
    } else if (screen === SCREEN_PAUSED) {
      paintPanel('PAUSED', PALETTE.ink, [
        { text: 'The swarm holds its breath.', size: 22 },
      ], 'Press P or Space to resume');
    } else if (screen === SCREEN_OVER) {
      paintPanel('GAME OVER', PALETTE.warn, [
        { text: `Final score: ${state.score}`, color: PALETTE.ink, size: 34 },
        { text: `You reached wave ${state.wave} · Best score: ${best}`, size: 23 },
      ], 'Press Space or click to fly again');
    }
  }

  return {
    draw,
    /** Convert a client-space point into stage coordinates. */
    toStageX(clientX) {
      return (clientX * (window.devicePixelRatio || 1) - view.x) / view.scale;
    },
    toStageY(clientY) {
      return (clientY * (window.devicePixelRatio || 1) - view.y) / view.scale;
    },
  };
}

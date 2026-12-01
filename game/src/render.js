// Crystal Comet — everything the player sees.
//
// One entry point, drawScene, paints a whole frame in stage space
// (1280x720): the neon backdrop, the ship and the swarm, the cores
// and bolts, the sparks, the HUD and, when the run is not in play,
// the title, pause or game-over panel. The letterbox transform is
// the main loop's job; this file only ever draws inside the stage.

import { STAGE, SHIP, PALETTE, FONT, TWIN_SECONDS } from './config.js';
import { makeRandom } from './random.js';
import { waveQuota, waveProgress } from './world.js';

const STAR_SEED = 20261201;
const stars = (() => {
  const rng = makeRandom(STAR_SEED);
  const list = [];
  for (let i = 0; i < 120; i += 1) {
    list.push({
      x: rng() * STAGE.width,
      y: rng() * STAGE.height,
      r: 0.6 + rng() * 1.7,
      tw: 0.6 + rng() * 2.4,
      ph: rng() * Math.PI * 2,
    });
  }
  return list;
})();

function hexGlow(ctx, x, y, radius, color, alpha) {
  const grad = ctx.createRadialGradient(x, y, 0, x, y, radius);
  grad.addColorStop(0, color);
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.globalAlpha = alpha;
  ctx.fillStyle = grad;
  ctx.fillRect(x - radius, y - radius, radius * 2, radius * 2);
  ctx.globalAlpha = 1;
}

function paintBackdrop(ctx, t) {
  const sky = ctx.createLinearGradient(0, 0, 0, STAGE.height);
  sky.addColorStop(0, PALETTE.void);
  sky.addColorStop(0.6, PALETTE.deep);
  sky.addColorStop(1, '#0a0f28');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, STAGE.width, STAGE.height);

  hexGlow(ctx, 240, 130, 420, PALETTE.nebulaA, 0.16);
  hexGlow(ctx, 1060, 560, 460, PALETTE.nebulaB, 0.14);
  hexGlow(ctx, 980, 110, 300, '#123a5c', 0.1);

  for (const star of stars) {
    const a = 0.35 + 0.45 * (0.5 + 0.5 * Math.sin(t * star.tw + star.ph));
    ctx.globalAlpha = a;
    ctx.fillStyle = PALETTE.star;
    ctx.beginPath();
    ctx.arc(star.x, star.y, star.r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  // Two slow comet streaks crossing the sky, purely decorative.
  for (let i = 0; i < 2; i += 1) {
    const span = (t * (26 + i * 14) + i * 640) % (STAGE.width + 480);
    const cx = STAGE.width + 120 - span;
    const cy = 90 + i * 210 + Math.sin(t * 0.4 + i * 2) * 24;
    const tail = ctx.createLinearGradient(cx, cy, cx + 130, cy - 42);
    tail.addColorStop(0, 'rgba(94,231,255,0.5)');
    tail.addColorStop(1, 'rgba(94,231,255,0)');
    ctx.strokeStyle = tail;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx + 130, cy - 42);
    ctx.stroke();
    ctx.fillStyle = '#eafffb';
    ctx.beginPath();
    ctx.arc(cx, cy, 2.6, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.strokeStyle = 'rgba(55,242,212,0.16)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(0, STAGE.floorY + 30);
  ctx.lineTo(STAGE.width, STAGE.floorY + 30);
  ctx.stroke();
  ctx.fillStyle = 'rgba(55,242,212,0.05)';
  ctx.fillRect(0, STAGE.floorY + 30, STAGE.width, STAGE.height - STAGE.floorY - 30);
}

function paintBolt(ctx, bolt) {
  ctx.save();
  ctx.shadowColor = PALETTE.bolt;
  ctx.shadowBlur = 12;
  ctx.fillStyle = PALETTE.bolt;
  ctx.beginPath();
  ctx.roundRect(bolt.x - 3, bolt.y - 10, 6, 20, 3);
  ctx.fill();
  ctx.restore();
  ctx.fillStyle = '#fffbe0';
  ctx.beginPath();
  ctx.roundRect(bolt.x - 1.5, bolt.y - 7, 3, 12, 1.5);
  ctx.fill();
}

function paintShipShape(ctx, x, y, scale, tilt, flame) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(tilt);
  ctx.scale(scale, scale);
  if (flame > 0) {
    ctx.fillStyle = '#ff9f43';
    ctx.beginPath();
    ctx.moveTo(-6, 16);
    ctx.lineTo(0, 16 + 14 + flame * 10);
    ctx.lineTo(6, 16);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#ffe45e';
    ctx.beginPath();
    ctx.moveTo(-3.5, 16);
    ctx.lineTo(0, 16 + 7 + flame * 6);
    ctx.lineTo(3.5, 16);
    ctx.closePath();
    ctx.fill();
  }
  ctx.fillStyle = PALETTE.ship;
  ctx.beginPath();
  ctx.moveTo(0, -20);
  ctx.lineTo(7, 6);
  ctx.lineTo(20, 16);
  ctx.lineTo(7, 12);
  ctx.lineTo(-7, 12);
  ctx.lineTo(-20, 16);
  ctx.lineTo(-7, 6);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = PALETTE.shipCore;
  ctx.beginPath();
  ctx.moveTo(0, -13);
  ctx.lineTo(4.5, 4);
  ctx.lineTo(-4.5, 4);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function paintShip(ctx, run) {
  const ship = run.ship;
  const flame = 0.6 + 0.4 * Math.sin(run.time * 31);
  ctx.save();
  ctx.shadowColor = PALETTE.ship;
  ctx.shadowBlur = 18;
  paintShipShape(ctx, ship.x, ship.y, 1, ship.tilt, flame);
  ctx.restore();

  if (run.twinLeft > 0) {
    ctx.save();
    ctx.strokeStyle = PALETTE.twin;
    ctx.lineWidth = 3;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(ship.x - 15, ship.y - 8);
    ctx.lineTo(ship.x - 15, ship.y - 30);
    ctx.moveTo(ship.x + 15, ship.y - 8);
    ctx.lineTo(ship.x + 15, ship.y - 30);
    ctx.stroke();
    ctx.restore();
  }

  if (run.shieldLeft > 0) {
    const pulse = 0.35 + 0.25 * Math.sin(run.time * 18);
    ctx.save();
    ctx.globalAlpha = pulse;
    ctx.strokeStyle = PALETTE.shipCore;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(ship.x, ship.y, 34, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }
}

function paintFoe(ctx, foe, t) {
  ctx.save();
  ctx.translate(foe.x, foe.y);
  if (foe.kind === 'shard') {
    ctx.rotate(Math.sin(t * 1.3 + foe.wob) * 0.35);
    ctx.shadowColor = PALETTE.shard;
    ctx.shadowBlur = 14;
    ctx.fillStyle = foe.flash > 0 ? '#ffffff' : PALETTE.shard;
    ctx.beginPath();
    ctx.moveTo(0, -foe.r);
    ctx.lineTo(foe.r * 0.8, 0);
    ctx.lineTo(0, foe.r);
    ctx.lineTo(-foe.r * 0.8, 0);
    ctx.closePath();
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.strokeStyle = 'rgba(255,255,255,0.55)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(0, -foe.r * 0.55);
    ctx.lineTo(0, foe.r * 0.55);
    ctx.moveTo(-foe.r * 0.45, 0);
    ctx.lineTo(foe.r * 0.45, 0);
    ctx.stroke();
  } else if (foe.kind === 'dart') {
    const heading = Math.atan2(foe.dvy, foe.dvx) + Math.PI / 2;
    ctx.rotate(foe.dashLeft > 0 ? heading : Math.sin(t * 2 + foe.wob) * 0.2);
    ctx.shadowColor = PALETTE.dart;
    ctx.shadowBlur = 12;
    ctx.fillStyle = foe.flash > 0 ? '#ffffff' : PALETTE.dart;
    ctx.beginPath();
    ctx.moveTo(0, foe.r);
    ctx.lineTo(foe.r * 0.55, -foe.r * 0.4);
    ctx.lineTo(0, -foe.r * 0.1);
    ctx.lineTo(-foe.r * 0.55, -foe.r * 0.4);
    ctx.closePath();
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.fillStyle = '#fff3d6';
    ctx.beginPath();
    ctx.arc(0, foe.r * 0.25, 3.5, 0, Math.PI * 2);
    ctx.fill();
  } else {
    ctx.rotate(Math.sin(t * 0.7 + foe.wob) * 0.12);
    ctx.shadowColor = PALETTE.bulwark;
    ctx.shadowBlur = 16;
    ctx.fillStyle = foe.flash > 0 ? '#ffffff' : PALETTE.bulwark;
    ctx.beginPath();
    for (let i = 0; i < 6; i += 1) {
      const a = (Math.PI / 3) * i - Math.PI / 2;
      const px = Math.cos(a) * foe.r;
      const py = Math.sin(a) * foe.r;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.fillStyle = 'rgba(20,8,40,0.65)';
    ctx.beginPath();
    ctx.arc(0, 0, foe.r * 0.52, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#efe2ff';
    for (let i = 0; i < foe.maxHp; i += 1) {
      ctx.globalAlpha = i < foe.hp ? 1 : 0.25;
      ctx.beginPath();
      ctx.arc((i - (foe.maxHp - 1) / 2) * 11, 0, 3.2, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }
  ctx.restore();
}

function paintCore(ctx, core, t) {
  const blink = core.life < 1.5 ? (Math.sin(t * 14) > 0 ? 1 : 0.25) : 1;
  const color = core.kind === 'twin' ? PALETTE.twin : PALETTE.core;
  const bob = Math.sin(t * 3 + core.x) * 2;
  ctx.save();
  ctx.globalAlpha = blink;
  ctx.translate(core.x, core.y + bob);
  ctx.rotate(Math.PI / 4 + Math.sin(t * 1.8 + core.y * 0.01) * 0.15);
  ctx.shadowColor = color;
  ctx.shadowBlur = 14;
  ctx.fillStyle = color;
  const s = 11;
  ctx.fillRect(-s / 2, -s / 2, s, s);
  ctx.shadowBlur = 0;
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ctx.fillRect(-2.5, -2.5, 5, 5);
  ctx.restore();
  if (core.kind === 'twin') {
    ctx.save();
    ctx.globalAlpha = 0.8 * blink;
    ctx.strokeStyle = PALETTE.twin;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(core.x, core.y + bob, 17 + Math.sin(t * 4) * 2, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }
}

function paintSparks(ctx, sparks) {
  for (const spark of sparks) {
    ctx.globalAlpha = Math.max(0, spark.life / spark.max);
    ctx.fillStyle = spark.color;
    ctx.beginPath();
    ctx.arc(spark.x, spark.y, spark.size, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function paintHud(ctx, run, ui) {
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';

  ctx.fillStyle = PALETTE.dim;
  ctx.font = `600 13px ${FONT}`;
  ctx.fillText('S C O R E', STAGE.width / 2, 30);
  ctx.fillStyle = PALETTE.ink;
  ctx.font = `700 30px ${FONT}`;
  ctx.fillText(String(run.score).padStart(6, '0'), STAGE.width / 2, 62);

  if (run.chain > 1) {
    ctx.fillStyle = PALETTE.core;
    ctx.font = `700 17px ${FONT}`;
    ctx.fillText(`CHAIN x${run.chain}`, STAGE.width / 2, 88);
  }
  if (run.twinLeft > 0) {
    ctx.fillStyle = PALETTE.twin;
    ctx.font = `700 15px ${FONT}`;
    ctx.fillText(`TWIN GUNS ${Math.ceil(run.twinLeft)}s`, STAGE.width / 2, run.chain > 1 ? 110 : 88);
    const frac = Math.max(0, run.twinLeft / TWIN_SECONDS);
    ctx.fillStyle = 'rgba(141,255,110,0.25)';
    ctx.fillRect(STAGE.width / 2 - 45, (run.chain > 1 ? 118 : 96), 90, 5);
    ctx.fillStyle = PALETTE.twin;
    ctx.fillRect(STAGE.width / 2 - 45, (run.chain > 1 ? 118 : 96), 90 * frac, 5);
  }

  ctx.textAlign = 'left';
  ctx.fillStyle = PALETTE.dim;
  ctx.font = `600 13px ${FONT}`;
  ctx.fillText('L I V E S', 28, 30);
  for (let i = 0; i < Math.max(0, run.lives); i += 1) {
    paintShipShape(ctx, 44 + i * 34, 52, 0.55, 0, 0);
  }
  if (ui.best > 0) {
    ctx.fillStyle = PALETTE.dim;
    ctx.font = `600 13px ${FONT}`;
    ctx.fillText(`BEST ${ui.best}`, 28, 84);
  }

  ctx.textAlign = 'right';
  ctx.fillStyle = PALETTE.dim;
  ctx.font = `600 13px ${FONT}`;
  ctx.fillText('W A V E', STAGE.width - 28, 30);
  ctx.fillStyle = PALETTE.ink;
  ctx.font = `700 30px ${FONT}`;
  ctx.fillText(String(run.wave), STAGE.width - 28, 62);

  const quota = waveQuota(run.wave);
  const done = Math.min(run.kills, quota);
  if (quota <= 24) {
    for (let i = 0; i < quota; i += 1) {
      ctx.fillStyle = i < done ? PALETTE.ship : 'rgba(147,164,200,0.35)';
      ctx.beginPath();
      ctx.arc(STAGE.width - 28 - i * 11, 80, 3.5, 0, Math.PI * 2);
      ctx.fill();
    }
  } else {
    ctx.fillStyle = 'rgba(147,164,200,0.35)';
    ctx.fillRect(STAGE.width - 28 - 132, 74, 132, 7);
    ctx.fillStyle = PALETTE.ship;
    ctx.fillRect(STAGE.width - 28 - 132, 74, 132 * waveProgress(run), 7);
    ctx.fillStyle = PALETTE.dim;
    ctx.font = `600 12px ${FONT}`;
    ctx.fillText(`${done}/${quota}`, STAGE.width - 28, 100);
  }

  if (ui.muted) {
    ctx.textAlign = 'right';
    ctx.fillStyle = PALETTE.dim;
    ctx.font = `600 12px ${FONT}`;
    ctx.fillText('MUTED  (M)', STAGE.width - 28, STAGE.height - 20);
  }
}

function panel(ctx) {
  ctx.fillStyle = 'rgba(4,6,16,0.62)';
  ctx.fillRect(0, 0, STAGE.width, STAGE.height);
}

function neonTitle(ctx, text, y, size, color) {
  ctx.save();
  ctx.textAlign = 'center';
  ctx.font = `800 ${size}px ${FONT}`;
  ctx.shadowColor = color;
  ctx.shadowBlur = 26;
  ctx.fillStyle = color;
  ctx.fillText(text, STAGE.width / 2, y);
  ctx.restore();
}

function paintTitle(ctx, run, ui) {
  panel(ctx);
  neonTitle(ctx, 'CRYSTAL COMET', 218, 64, PALETTE.ship);
  ctx.textAlign = 'center';
  ctx.fillStyle = PALETTE.ink;
  ctx.font = `400 21px ${FONT}`;
  ctx.fillText('a neon swarm shooter', STAGE.width / 2, 258);
  ctx.fillStyle = PALETTE.dim;
  ctx.font = `400 17px ${FONT}`;
  ctx.fillText('ARROWS / WASD — steer      SPACE / Z — fire      P — pause      M — mute', STAGE.width / 2, 316);
  ctx.fillText('Blast the swarm. Dive for cores: each core raises your chain — one hit resets it.', STAGE.width / 2, 348);
  ctx.fillText('Green cores arm twin guns for 12 seconds.', STAGE.width / 2, 376);
  if (ui.best > 0) {
    ctx.fillStyle = PALETTE.core;
    ctx.font = `700 17px ${FONT}`;
    ctx.fillText(`BEST SCORE  ${ui.best}`, STAGE.width / 2, 424);
  }
  const blink = 0.65 + 0.35 * Math.sin(run.time * 4);
  ctx.globalAlpha = blink;
  ctx.fillStyle = PALETTE.bolt;
  ctx.font = `700 24px ${FONT}`;
  ctx.fillText('PRESS SPACE TO FLY', STAGE.width / 2, 486);
  ctx.globalAlpha = 1;
}

function paintPaused(ctx) {
  panel(ctx);
  neonTitle(ctx, 'PAUSED', 330, 58, PALETTE.ink);
  ctx.textAlign = 'center';
  ctx.fillStyle = PALETTE.dim;
  ctx.font = `400 19px ${FONT}`;
  ctx.fillText('Press P to resume', STAGE.width / 2, 384);
}

function paintOver(ctx, run, ui) {
  panel(ctx);
  neonTitle(ctx, 'GAME OVER', 268, 60, PALETTE.warn);
  ctx.textAlign = 'center';
  ctx.fillStyle = PALETTE.ink;
  ctx.font = `400 20px ${FONT}`;
  ctx.fillText(`FINAL SCORE   ${run.score}`, STAGE.width / 2, 330);
  ctx.fillStyle = PALETTE.dim;
  ctx.font = `400 18px ${FONT}`;
  ctx.fillText(`reached wave ${run.wave}`, STAGE.width / 2, 364);
  if (run.score >= ui.best && run.score > 0) {
    ctx.fillStyle = PALETTE.bolt;
    ctx.font = `700 18px ${FONT}`;
    ctx.fillText('NEW BEST!', STAGE.width / 2, 398);
  }
  const blink = 0.65 + 0.35 * Math.sin(run.time * 4);
  ctx.globalAlpha = blink;
  ctx.fillStyle = PALETTE.bolt;
  ctx.font = `700 23px ${FONT}`;
  ctx.fillText('PRESS SPACE TO FLY AGAIN', STAGE.width / 2, 462);
  ctx.globalAlpha = 1;
}

function paintBanner(ctx, banner) {
  if (!banner) return;
  ctx.save();
  ctx.globalAlpha = Math.max(0, Math.min(1, banner.left * 1.4));
  ctx.textAlign = 'center';
  ctx.font = `800 34px ${FONT}`;
  ctx.shadowColor = PALETTE.bolt;
  ctx.shadowBlur = 18;
  ctx.fillStyle = PALETTE.bolt;
  ctx.fillText(banner.text, STAGE.width / 2, 150);
  ctx.restore();
}

/**
 * Paint one frame.
 * ui: { phase: 'title' | 'playing' | 'paused' | 'over',
 *       banner: { text, left } | null, best, muted }
 */
export function drawScene(ctx, run, ui) {
  paintBackdrop(ctx, run.time);
  for (const core of run.cores) paintCore(ctx, core, run.time);
  for (const foe of run.foes) paintFoe(ctx, foe, run.time);
  for (const bolt of run.bolts) paintBolt(ctx, bolt);
  paintSparks(ctx, run.sparks);
  if (ui.phase !== 'title') paintShip(ctx, run);
  paintHud(ctx, run, ui);
  paintBanner(ctx, ui.banner);
  if (ui.phase === 'title') paintTitle(ctx, run, ui);
  else if (ui.phase === 'paused') paintPaused(ctx);
  else if (ui.phase === 'over') paintOver(ctx, run, ui);
}

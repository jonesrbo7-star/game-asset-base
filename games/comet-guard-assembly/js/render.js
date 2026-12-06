/**
 * Canvas 2D painting. Coordinates stay in the 1280×720 logical field.
 * Shapes are built from gradients and curves. image smoothing stays on.
 */

import { deriveLavaCometCue } from '../../../modules/ai/index.js';
import { LOGICAL_HEIGHT, LOGICAL_WIDTH } from './sim.js';

/** @type {HTMLCanvasElement | null} */
let backdrop = null;

function paintBackdrop(ctx) {
  const sky = ctx.createLinearGradient(0, 0, 0, LOGICAL_HEIGHT);
  sky.addColorStop(0, '#1c2a4a');
  sky.addColorStop(0.42, '#3b3158');
  sky.addColorStop(0.72, '#6a3b32');
  sky.addColorStop(1, '#24140f');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, LOGICAL_WIDTH, LOGICAL_HEIGHT);

  const clouds = [
    { x: 240, y: 180, r: 280, color: 'rgba(90, 140, 180, 0.28)' },
    { x: 860, y: 140, r: 340, color: 'rgba(196, 92, 58, 0.22)' },
    { x: 1080, y: 420, r: 260, color: 'rgba(64, 120, 110, 0.18)' },
    { x: 480, y: 520, r: 300, color: 'rgba(40, 24, 32, 0.2)' },
  ];
  for (const cloud of clouds) {
    const glow = ctx.createRadialGradient(cloud.x, cloud.y, 20, cloud.x, cloud.y, cloud.r);
    glow.addColorStop(0, cloud.color);
    glow.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(cloud.x, cloud.y, cloud.r, 0, Math.PI * 2);
    ctx.fill();
  }

  for (let i = 0; i < 80; i += 1) {
    const x = (i * 157) % LOGICAL_WIDTH;
    const y = (i * 89) % 560;
    const radius = 0.6 + (i % 4) * 0.35;
    ctx.fillStyle = `rgba(244, 236, 220, ${0.25 + (i % 5) * 0.08})`;
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, Math.PI * 2);
    ctx.fill();
  }

  const horizon = ctx.createLinearGradient(0, 500, 0, 620);
  horizon.addColorStop(0, 'rgba(255, 176, 96, 0)');
  horizon.addColorStop(0.45, 'rgba(255, 150, 80, 0.28)');
  horizon.addColorStop(1, 'rgba(255, 120, 60, 0)');
  ctx.fillStyle = horizon;
  ctx.fillRect(0, 500, LOGICAL_WIDTH, 120);

  function ridge(baseline, amplitude, colorTop, colorBottom, step) {
    ctx.beginPath();
    ctx.moveTo(0, LOGICAL_HEIGHT);
    ctx.lineTo(0, baseline);
    for (let x = 0; x <= LOGICAL_WIDTH; x += step) {
      const y = baseline - Math.sin(x * 0.01) * amplitude - Math.sin(x * 0.027 + 1.2) * amplitude * 0.45;
      ctx.lineTo(x, y);
    }
    ctx.lineTo(LOGICAL_WIDTH, LOGICAL_HEIGHT);
    ctx.closePath();
    const fill = ctx.createLinearGradient(0, baseline - amplitude, 0, LOGICAL_HEIGHT);
    fill.addColorStop(0, colorTop);
    fill.addColorStop(1, colorBottom);
    ctx.fillStyle = fill;
    ctx.fill();
  }

  ridge(610, 28, '#5c4034', '#2a1814', 16);
  ridge(648, 18, '#3d2a24', '#1a100e', 12);

  ctx.beginPath();
  for (let x = 0; x <= LOGICAL_WIDTH; x += 8) {
    const y = 632 + Math.sin(x * 0.02) * 4;
    if (x === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.strokeStyle = 'rgba(255, 196, 140, 0.55)';
  ctx.lineWidth = 2;
  ctx.stroke();

  for (let x = 40; x < LOGICAL_WIDTH; x += 46) {
    const y = 636 + Math.sin(x * 0.02) * 4;
    ctx.fillStyle = 'rgba(255, 214, 170, 0.45)';
    ctx.beginPath();
    ctx.arc(x, y, 1.6, 0, Math.PI * 2);
    ctx.fill();
  }
}

function ensureBackdrop() {
  if (backdrop) return backdrop;
  backdrop = document.createElement('canvas');
  backdrop.width = LOGICAL_WIDTH;
  backdrop.height = LOGICAL_HEIGHT;
  paintBackdrop(backdrop.getContext('2d'));
  return backdrop;
}

function drawStation(ctx, station, shield, shieldMax, clock, flash) {
  const { x, y } = station;
  const r = station.bounds.r;
  ctx.save();
  ctx.translate(x, y);

  const halo = ctx.createRadialGradient(0, 0, r * 0.4, 0, 0, r * 2.4);
  halo.addColorStop(0, 'rgba(255, 186, 110, 0.35)');
  halo.addColorStop(1, 'rgba(255, 120, 40, 0)');
  ctx.fillStyle = halo;
  ctx.beginPath();
  ctx.arc(0, 0, r * 2.4, 0, Math.PI * 2);
  ctx.fill();

  ctx.rotate(clock * 0.15);
  ctx.strokeStyle = 'rgba(186, 214, 206, 0.7)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(0, 0, r + 10, 0.2, 1.4);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(0, 0, r + 10, 2.4, 3.6);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(0, 0, r + 10, 4.2, 5.4);
  ctx.stroke();
  ctx.rotate(-clock * 0.15);

  const hull = ctx.createRadialGradient(-8, -10, 4, 0, 0, r);
  hull.addColorStop(0, '#f4d7b0');
  hull.addColorStop(0.45, '#c46a45');
  hull.addColorStop(1, '#6e342c');
  ctx.fillStyle = hull;
  ctx.beginPath();
  ctx.moveTo(0, -r);
  for (let i = 1; i <= 8; i += 1) {
    const angle = -Math.PI / 2 + (i / 8) * Math.PI * 2;
    const radius = i % 2 === 0 ? r : r * 0.82;
    ctx.lineTo(Math.cos(angle) * radius, Math.sin(angle) * radius);
  }
  ctx.closePath();
  ctx.fill();

  ctx.strokeStyle = 'rgba(255, 228, 196, 0.8)';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  for (let i = 0; i < 4; i += 1) {
    ctx.rotate(Math.PI / 2);
    ctx.fillStyle = '#8fd0c4';
    ctx.fillRect(r * 0.2, -3, r * 0.7, 6);
    ctx.fillStyle = '#f2e2c8';
    ctx.fillRect(r * 0.72, -5, 8, 10);
  }

  const core = ctx.createRadialGradient(0, 0, 2, 0, 0, r * 0.38);
  core.addColorStop(0, '#fff6df');
  core.addColorStop(1, '#e07a3d');
  ctx.fillStyle = core;
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.34, 0, Math.PI * 2);
  ctx.fill();

  const missing = Math.max(0, shieldMax - shield);
  ctx.strokeStyle = 'rgba(40, 16, 12, 0.65)';
  ctx.lineWidth = 2;
  for (let i = 0; i < missing; i += 1) {
    const angle = -0.8 + i * 0.55;
    ctx.beginPath();
    ctx.moveTo(Math.cos(angle) * 6, Math.sin(angle) * 6);
    ctx.lineTo(Math.cos(angle + 0.4) * r * 0.9, Math.sin(angle + 0.4) * r * 0.9);
    ctx.stroke();
  }

  if (flash) {
    ctx.globalAlpha = Math.min(0.7, flash / 0.16);
    ctx.fillStyle = '#fff4e4';
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawShip(ctx, player, aim, invulnerable, clock, flash) {
  ctx.save();
  ctx.translate(player.x, player.y);
  ctx.rotate(aim);

  const flame = 10 + Math.sin(clock * 30) * 4;
  const exhaust = ctx.createLinearGradient(-28 - flame, 0, -8, 0);
  exhaust.addColorStop(0, 'rgba(255, 140, 60, 0)');
  exhaust.addColorStop(0.5, 'rgba(255, 186, 90, 0.85)');
  exhaust.addColorStop(1, 'rgba(255, 244, 220, 0.95)');
  ctx.fillStyle = exhaust;
  ctx.beginPath();
  ctx.moveTo(-12, 0);
  ctx.quadraticCurveTo(-22 - flame, 5, -30 - flame, 0);
  ctx.quadraticCurveTo(-22 - flame, -5, -12, 0);
  ctx.fill();

  const hull = ctx.createLinearGradient(0, -16, 0, 16);
  hull.addColorStop(0, '#f7f1e6');
  hull.addColorStop(0.35, '#d7e4ea');
  hull.addColorStop(0.7, '#6e8ea4');
  hull.addColorStop(1, '#2d3d52');
  ctx.fillStyle = hull;
  ctx.beginPath();
  ctx.moveTo(20, 0);
  ctx.quadraticCurveTo(6, -6, -4, -7);
  ctx.lineTo(-14, -16);
  ctx.quadraticCurveTo(-8, -6, -16, -3);
  ctx.lineTo(-10, 0);
  ctx.lineTo(-16, 3);
  ctx.quadraticCurveTo(-8, 6, -14, 16);
  ctx.lineTo(-4, 7);
  ctx.quadraticCurveTo(6, 6, 20, 0);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = 'rgba(255, 248, 236, 0.85)';
  ctx.lineWidth = 1.2;
  ctx.stroke();

  const canopy = ctx.createLinearGradient(-2, -4, 8, 4);
  canopy.addColorStop(0, '#b9fff2');
  canopy.addColorStop(1, '#2f6f78');
  ctx.fillStyle = canopy;
  ctx.beginPath();
  ctx.ellipse(4, 0, 7, 3.4, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#f3c27a';
  ctx.beginPath();
  ctx.moveTo(20, 0);
  ctx.lineTo(14, 2.2);
  ctx.lineTo(14, -2.2);
  ctx.closePath();
  ctx.fill();

  if (invulnerable) {
    const blink = Math.sin(clock * 28) > 0;
    ctx.strokeStyle = blink ? 'rgba(255, 236, 190, 0.95)' : 'rgba(120, 210, 200, 0.4)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, 0, player.r + 6, 0, Math.PI * 2);
    ctx.stroke();
  }

  if (flash) {
    ctx.globalAlpha = Math.min(0.75, flash / 0.16);
    ctx.fillStyle = '#fff8ee';
    ctx.beginPath();
    ctx.arc(0, 0, player.r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function cometPath(ctx, radius, seed) {
  ctx.beginPath();
  const steps = 28;
  for (let i = 0; i <= steps; i += 1) {
    const angle = (i / steps) * Math.PI * 2;
    const wobble = 1
      + 0.14 * Math.sin(angle * 3 + seed)
      + 0.07 * Math.sin(angle * 7 + seed * 1.7);
    const px = Math.cos(angle) * radius * wobble;
    const py = Math.sin(angle) * radius * wobble * 0.9;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
}

function drawComet(ctx, target, cue, flash) {
  const seed = target.spawnIndex ?? hashId(target.id);
  ctx.save();
  ctx.translate(target.x, target.y);
  const heading = Math.atan2(target.vy, target.vx);
  ctx.rotate(heading);

  const tail = ctx.createLinearGradient(-target.radius * 3.2, 0, -target.radius, 0);
  tail.addColorStop(0, 'rgba(255, 80, 20, 0)');
  tail.addColorStop(0.6, 'rgba(255, 120, 40, 0.35)');
  tail.addColorStop(1, 'rgba(255, 210, 120, 0.75)');
  ctx.fillStyle = tail;
  ctx.beginPath();
  ctx.moveTo(-target.radius * 0.4, 0);
  ctx.quadraticCurveTo(-target.radius * 2.2, target.radius * 0.45, -target.radius * 3.1, 0);
  ctx.quadraticCurveTo(-target.radius * 2.2, -target.radius * 0.45, -target.radius * 0.4, 0);
  ctx.fill();

  const body = ctx.createRadialGradient(-6, -8, 4, 0, 0, target.radius);
  body.addColorStop(0, '#ffe1a8');
  body.addColorStop(0.4, '#ff7a32');
  body.addColorStop(1, '#6a2418');
  ctx.fillStyle = body;
  cometPath(ctx, target.radius, seed);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255, 224, 180, 0.7)';
  ctx.lineWidth = 1.4;
  ctx.stroke();

  ctx.strokeStyle = 'rgba(90, 18, 8, 0.75)';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(-target.radius * 0.4, -4);
  ctx.quadraticCurveTo(2, 0, target.radius * 0.35, 6);
  ctx.moveTo(-2, -target.radius * 0.4);
  ctx.quadraticCurveTo(6, 2, 4, target.radius * 0.45);
  ctx.stroke();

  if (cue?.active) {
    ctx.globalAlpha = 0.25 + cue.phase * 0.55;
    ctx.strokeStyle = '#fff1cf';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(0, 0, target.radius + 6 + cue.phase * 8, -0.8, 0.8);
    ctx.stroke();
    ctx.globalAlpha = 1;
  }

  if (flash) {
    ctx.globalAlpha = Math.min(0.8, flash / 0.14);
    ctx.fillStyle = '#fffaf2';
    cometPath(ctx, target.radius, seed);
    ctx.fill();
  }
  ctx.restore();

  if (target.alive && target.hp > 0) {
    ctx.save();
    ctx.translate(target.x, target.y - target.radius - 10);
    for (let i = 0; i < target.hp; i += 1) {
      ctx.fillStyle = i === target.hp - 1 && flash ? '#fff' : '#ffb15a';
      ctx.beginPath();
      ctx.arc(-((target.hp - 1) * 4) + i * 8, 0, 2.3, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }
}

function hashId(id) {
  let value = 0;
  for (let i = 0; i < id.length; i += 1) value = (value * 33 + id.charCodeAt(i)) % 1000;
  return value / 100;
}

function drawProjectile(ctx, projectile) {
  const heading = Math.atan2(projectile.vy, projectile.vx);
  const secondary = projectile.weaponId === 'secondary';
  ctx.save();
  ctx.translate(projectile.bounds.x, projectile.bounds.y);
  ctx.rotate(heading);
  const length = secondary ? 16 : 22;
  const gradient = ctx.createLinearGradient(-length, 0, 8, 0);
  if (secondary) {
    gradient.addColorStop(0, 'rgba(150, 255, 236, 0)');
    gradient.addColorStop(0.45, 'rgba(210, 255, 246, 0.95)');
    gradient.addColorStop(1, 'rgba(80, 210, 190, 0.15)');
  } else {
    gradient.addColorStop(0, 'rgba(255, 196, 120, 0)');
    gradient.addColorStop(0.4, 'rgba(255, 244, 214, 0.95)');
    gradient.addColorStop(1, 'rgba(255, 120, 48, 0.2)');
  }
  ctx.strokeStyle = gradient;
  ctx.lineWidth = secondary ? 2.2 : 3.1;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-length, 0);
  ctx.lineTo(6, 0);
  ctx.stroke();
  ctx.fillStyle = secondary ? '#dffef6' : '#fff6df';
  ctx.beginPath();
  ctx.moveTo(11, 0);
  ctx.lineTo(3, 2.4);
  ctx.lineTo(-2, 0);
  ctx.lineTo(3, -2.4);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawBurst(ctx, burst) {
  const t = burst.age / burst.life;
  const radius = 8 + t * 36;
  ctx.save();
  ctx.globalAlpha = 1 - t;
  const gradient = ctx.createRadialGradient(burst.x, burst.y, 2, burst.x, burst.y, radius);
  gradient.addColorStop(0, 'rgba(255, 236, 200, 0.9)');
  gradient.addColorStop(0.5, 'rgba(255, 120, 40, 0.45)');
  gradient.addColorStop(1, 'rgba(255, 80, 20, 0)');
  ctx.fillStyle = gradient;
  ctx.beginPath();
  ctx.arc(burst.x, burst.y, radius, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawHud(ctx, hud) {
  ctx.save();
  ctx.font = '600 22px "Avenir Next", "Segoe UI", "PingFang SC", sans-serif';
  ctx.fillStyle = '#f7f1e6';
  ctx.textBaseline = 'top';
  ctx.fillText(`分数 ${hud.score}`, 28, 18);
  ctx.textAlign = 'center';
  ctx.fillText(`第 ${hud.wave} 波`, LOGICAL_WIDTH / 2, 18);
  ctx.textAlign = 'left';
  const weapon = hud.weaponId === 'secondary' ? '副武器 · 散射' : '主炮 · 直线';
  ctx.font = '500 15px "Avenir Next", "Segoe UI", "PingFang SC", sans-serif';
  ctx.fillStyle = 'rgba(247, 241, 230, 0.86)';
  ctx.fillText(weapon, 28, 46);

  const pipW = 22;
  const gap = 8;
  const total = hud.shieldMax * pipW + (hud.shieldMax - 1) * gap;
  let x = LOGICAL_WIDTH - 28 - total;
  for (let i = 0; i < hud.shieldMax; i += 1) {
    const filled = i < hud.shield;
    const gradient = ctx.createLinearGradient(x, 20, x, 20 + 14);
    gradient.addColorStop(0, filled ? '#ffe0a8' : '#4a3b36');
    gradient.addColorStop(1, filled ? '#e07a32' : '#2a211e');
    ctx.fillStyle = gradient;
    roundRect(ctx, x, 22, pipW, 14, 7);
    ctx.fill();
    if (!filled) {
      ctx.strokeStyle = 'rgba(255, 214, 180, 0.4)';
      ctx.lineWidth = 1;
      ctx.stroke();
    }
    x += pipW + gap;
  }
  ctx.restore();
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function drawFloaters(ctx, floaters) {
  ctx.save();
  ctx.font = '600 16px "Avenir Next", "Segoe UI", "PingFang SC", sans-serif';
  ctx.textAlign = 'center';
  for (const floater of floaters) {
    ctx.globalAlpha = 1 - floater.age / floater.life;
    ctx.fillStyle = '#fff6e8';
    ctx.fillText(floater.text, floater.x, floater.y - floater.age * 24);
  }
  ctx.restore();
}

export function render(ctx, world) {
  ctx.imageSmoothingEnabled = true;
  ctx.clearRect(0, 0, LOGICAL_WIDTH, LOGICAL_HEIGHT);
  ctx.drawImage(ensureBackdrop(), 0, 0);

  const hud = world.hud;
  const station = world.protectedObject;
  if (station) {
    drawStation(
      ctx,
      station,
      hud.shield,
      hud.shieldMax,
      world.clock,
      world.effects.flashes.get(station.id) ?? 0,
    );
  }

  for (const target of world.run.targets) {
    if (!target.alive) continue;
    const cue = world.cues.get(target.id) ?? deriveLavaCometCue(target, station);
    drawComet(ctx, target, cue, world.effects.flashes.get(target.id) ?? 0);
  }

  for (const projectile of world.run.projectiles) {
    if (!projectile.alive) continue;
    drawProjectile(ctx, projectile);
  }

  for (const burst of world.effects.bursts) drawBurst(ctx, burst);

  drawShip(
    ctx,
    world.player,
    world.aim,
    hud.invulnerableRemainingSec > 0,
    world.clock,
    world.effects.flashes.get('player') ?? 0,
  );
  drawFloaters(ctx, world.effects.floaters);
  drawHud(ctx, hud);
}

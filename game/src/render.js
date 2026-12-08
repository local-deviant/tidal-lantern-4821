// All drawing: the backglass, the playfield, every lamp and the ball, and
// the title / pause / game-over screens. Nothing is loaded from a file:
// the art is gradients, arcs and polygons drawn in code.

import { FIELD, FLIPPER, PALETTE, FONT } from './config.js';
import {
  ARCH, BUMPERS, LANES, LANE_GATE, RAMPS, SAUCER, SLINGS, TARGETS,
  bezierPoint,
} from './geometry.js';
import { flipperDir } from './physics.js';
import { isStorm, isTilted } from './rules.js';

function rr(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function lamp(ctx, x, y, r, color, lit, label) {
  ctx.save();
  if (lit) {
    ctx.shadowColor = color;
    ctx.shadowBlur = 18;
  }
  ctx.fillStyle = lit ? color : '#1a2340';
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  ctx.strokeStyle = lit ? '#ffffff88' : '#ffffff22';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.stroke();
  if (label) {
    ctx.fillStyle = lit ? '#0a0f22' : '#5a6694';
    ctx.font = `bold ${Math.round(r * 1.1)}px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, x, y + 0.5);
  }
}

function neonStroke(ctx, draw, color, width, glow) {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.shadowColor = color;
  ctx.shadowBlur = glow || 12;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  draw();
  ctx.restore();
}

/** The backglass: night sky, moon, lighthouse with a sweeping beam, boats. */
function drawBackglass(ctx, world) {
  const W = FIELD.width;
  const H = FIELD.scoreH;
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, '#0a1030');
  g.addColorStop(1, '#131c44');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);

  // Stars.
  ctx.fillStyle = '#cdd8ff';
  const stars = [[60, 22], [150, 40], [240, 16], [700, 30], [780, 52], [640, 18], [330, 30]];
  for (const [x, y] of stars) {
    ctx.globalAlpha = 0.7;
    ctx.fillRect(x, y, 2, 2);
  }
  ctx.globalAlpha = 1;

  // Moon, clear of the title on the left and the score on the right.
  ctx.save();
  ctx.shadowColor = '#ffe9a8';
  ctx.shadowBlur = 24;
  ctx.fillStyle = '#ffe9a8';
  ctx.beginPath();
  ctx.arc(352, 32, 17, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // Lighthouse, centre-right, with a beam that sweeps with game time.
  const lx = 596;
  ctx.fillStyle = '#e8ecf7';
  ctx.beginPath();
  ctx.moveTo(lx - 13, H - 26);
  ctx.lineTo(lx - 8, 34);
  ctx.lineTo(lx + 8, 34);
  ctx.lineTo(lx + 13, H - 26);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#ff5470';
  ctx.fillRect(lx - 10, 52, 20, 8);
  ctx.fillRect(lx - 12, 70, 24, 8);
  ctx.fillStyle = '#ffe14d';
  ctx.fillRect(lx - 7, 26, 14, 10);
  const beamAngle = Math.sin(world.now * 0.7) * 0.5 - 0.15;
  ctx.save();
  ctx.translate(lx, 30);
  ctx.rotate(beamAngle);
  const beam = ctx.createLinearGradient(0, 0, 190, 0);
  beam.addColorStop(0, '#ffe14d55');
  beam.addColorStop(1, '#ffe14d00');
  ctx.fillStyle = beam;
  ctx.beginPath();
  ctx.moveTo(0, -4);
  ctx.lineTo(190, -26);
  ctx.lineTo(190, 26);
  ctx.lineTo(0, 4);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  // Boats on the water line.
  ctx.fillStyle = '#0a0f22';
  ctx.beginPath();
  ctx.moveTo(60, H - 26);
  ctx.lineTo(120, H - 26);
  ctx.lineTo(104, H - 12);
  ctx.lineTo(76, H - 12);
  ctx.closePath();
  ctx.fill();
  ctx.fillRect(86, H - 44, 3, 20);
  ctx.beginPath();
  ctx.moveTo(89, H - 44);
  ctx.lineTo(89, H - 26);
  ctx.lineTo(106, H - 26);
  ctx.closePath();
  ctx.fill();

  // Water shimmer.
  ctx.strokeStyle = '#39d5ff33';
  ctx.lineWidth = 2;
  for (let i = 0; i < 4; i++) {
    ctx.beginPath();
    ctx.moveTo(180 + i * 40, H - 14 - i * 3);
    ctx.lineTo(220 + i * 40, H - 14 - i * 3);
    ctx.stroke();
  }

  // Title + score, left side.
  ctx.fillStyle = PALETTE.text;
  ctx.font = `bold 30px ${FONT}`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.fillText('LUMEN HARBOR', 24, 44);
  ctx.fillStyle = PALETTE.cyan;
  ctx.font = `bold 15px ${FONT}`;
  ctx.fillText('PINBALL  •  MERCUSUAR NEON', 24, 68);

  ctx.textAlign = 'right';
  ctx.fillStyle = PALETTE.muted;
  ctx.font = `13px ${FONT}`;
  ctx.fillText('SKOR', W - 24, 30);
  ctx.fillStyle = PALETTE.text;
  ctx.font = `bold 34px ${FONT}`;
  ctx.fillText(String(world.rules.score).padStart(6, '0'), W - 24, 66);
  ctx.fillStyle = PALETTE.muted;
  ctx.font = `13px ${FONT}`;
  ctx.fillText(`TERBAIK ${world.rules.hiScore}`, W - 24, 90);
  ctx.fillText(`BOLA ${world.rules.ballsLeft}  •  x${world.rules.multiplier}`, W - 24, 108);

  ctx.strokeStyle = '#ffffff22';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(0, H - 0.5);
  ctx.lineTo(W, H - 0.5);
  ctx.stroke();
}

/** The playfield floor: deep water gradient, faint waves, lane markings. */
function drawPlayfield(ctx, world) {
  const g = ctx.createLinearGradient(0, FIELD.scoreH, 0, FIELD.height);
  g.addColorStop(0, '#101a3d');
  g.addColorStop(0.5, '#0d1530');
  g.addColorStop(1, '#0a0f24');
  ctx.fillStyle = g;
  ctx.fillRect(0, FIELD.scoreH, FIELD.width, FIELD.height - FIELD.scoreH);

  // Faint wave arcs, purely decorative.
  ctx.strokeStyle = '#39d5ff10';
  ctx.lineWidth = 2;
  for (let i = 0; i < 5; i++) {
    ctx.beginPath();
    ctx.arc(430, 1180 - i * 190, 150 + i * 60, Math.PI * 1.15, Math.PI * 1.85);
    ctx.stroke();
  }

  // The arch rail, glowing.
  neonStroke(ctx, () => {
    ctx.beginPath();
    ctx.arc(ARCH.cx, ARCH.cy, ARCH.r, Math.PI, Math.PI * 2);
    ctx.stroke();
  }, PALETTE.railGlow, 5, 14);

  // Outer walls and lane divider.
  neonStroke(ctx, () => {
    ctx.beginPath();
    ctx.moveTo(40, 520);
    ctx.lineTo(40, 1240);
    ctx.moveTo(820, 520);
    ctx.lineTo(820, 1240);
    ctx.moveTo(756, 520);
    ctx.lineTo(756, 1140);
    ctx.stroke();
  }, PALETTE.rail, 4, 6);

  // Outlane dividers and inlane guides.
  ctx.strokeStyle = PALETTE.rail;
  ctx.lineWidth = 4;
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(105, 950);
  ctx.lineTo(105, 1105);
  ctx.lineTo(272, 1126);
  ctx.moveTo(700, 950);
  ctx.lineTo(700, 1105);
  ctx.lineTo(588, 1126);
  ctx.stroke();

  // The one-way gate at the top of the shooter lane.
  ctx.strokeStyle = '#ffb02e';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(LANE_GATE.x1, LANE_GATE.y1);
  ctx.lineTo(LANE_GATE.x2, LANE_GATE.y2);
  ctx.stroke();
  ctx.fillStyle = PALETTE.orange;
  ctx.font = `bold 11px ${FONT}`;
  ctx.textAlign = 'center';
  ctx.fillText('SATU ARAH', 788, 548);

  // Drain label.
  ctx.fillStyle = PALETTE.dim;
  ctx.font = `bold 13px ${FONT}`;
  ctx.textAlign = 'center';
  ctx.fillText('D R A I N', 430, 1228);
}

/** Ramps: a tube drawn along the bezier, with a glowing mouth. */
function drawRamps(ctx, world) {
  for (const ramp of RAMPS) {
    const mouthLit = world.rampFlash[ramp.id] > world.now;
    ctx.save();
    neonStroke(ctx, () => {
      ctx.beginPath();
      ctx.moveTo(ramp.mouth.x, ramp.mouth.y);
      ctx.quadraticCurveTo(ramp.p1.x, ramp.p1.y, ramp.p2.x, ramp.p2.y);
      ctx.stroke();
    }, mouthLit ? PALETTE.yellow : '#3d5a9e', 10, mouthLit ? 18 : 6);
    ctx.restore();
    lamp(ctx, ramp.mouth.x, ramp.mouth.y, 12, PALETTE.yellow, mouthLit, null);
    ctx.fillStyle = PALETTE.muted;
    ctx.font = `bold 11px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.fillText(ramp.id === 'left' ? 'RAMP KIRI' : 'RAMP KANAN', ramp.mouth.x, ramp.mouth.y + 30);
  }
}

function drawBumpers(ctx, world) {
  for (let i = 0; i < BUMPERS.length; i++) {
    const b = BUMPERS[i];
    const lit = world.bumperFlash[i] > world.now;
    ctx.save();
    if (lit) {
      ctx.shadowColor = PALETTE.magenta;
      ctx.shadowBlur = 26;
    }
    const g = ctx.createRadialGradient(b.x - 10, b.y - 12, 4, b.x, b.y, 34);
    g.addColorStop(0, lit ? '#ffd7f4' : '#8a5a8a');
    g.addColorStop(0.5, lit ? PALETTE.magenta : '#5c2a5c');
    g.addColorStop(1, '#2a1030');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(b.x, b.y, 34, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    ctx.strokeStyle = lit ? '#ffffff' : '#ffffff44';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(b.x, b.y, 34, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = '#ffffff66';
    ctx.beginPath();
    ctx.arc(b.x, b.y, 22, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = lit ? '#0a0f22' : '#e8b8e8';
    ctx.font = `bold 20px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(b.label, b.x, b.y + 1);
  }
}

function drawTargets(ctx, world) {
  for (const t of TARGETS) {
    const lit = world.rules.targetsLit[t.id];
    lamp(ctx, t.x, t.y, 17, PALETTE.orange, lit, null);
    ctx.fillStyle = lit ? '#0a0f22' : PALETTE.orange;
    ctx.font = `bold 15px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('◆', t.x, t.y + 1);
  }
  ctx.fillStyle = PALETTE.muted;
  ctx.font = `bold 12px ${FONT}`;
  ctx.textAlign = 'center';
  ctx.fillText('3 TARGET = STORM MODE', 430, 700);
}

function drawLanes(ctx, world) {
  for (const lane of LANES) {
    const lit = world.rules.lanesLit[lane.letter];
    lamp(ctx, lane.x, lane.y, 15, PALETTE.cyan, lit, lane.letter);
  }
  ctx.fillStyle = PALETTE.muted;
  ctx.font = `bold 12px ${FONT}`;
  ctx.textAlign = 'center';
  ctx.fillText('L-U-M LENGKAP = MULTIPLIER +1', 430, 245);
}

function drawSaucer(ctx, world) {
  const lit = world.saucerFlash > world.now;
  ctx.save();
  if (lit) {
    ctx.shadowColor = PALETTE.green;
    ctx.shadowBlur = 22;
  }
  ctx.fillStyle = lit ? PALETTE.green : '#123524';
  ctx.beginPath();
  ctx.arc(SAUCER.x, SAUCER.y, 24, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  ctx.strokeStyle = PALETTE.green;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(SAUCER.x, SAUCER.y, 24, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = lit ? '#0a0f22' : PALETTE.green;
  ctx.font = `bold 11px ${FONT}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('LOCK', SAUCER.x, SAUCER.y);
}

function drawSlings(ctx, world) {
  for (const s of SLINGS) {
    const lit = world.slingFlash[s.side] > world.now;
    ctx.save();
    if (lit) {
      ctx.shadowColor = PALETTE.yellow;
      ctx.shadowBlur = 16;
    }
    ctx.fillStyle = lit ? '#7a5c10' : '#1c2547';
    ctx.strokeStyle = lit ? PALETTE.yellow : '#4d5f9e';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(s.points[0][0], s.points[0][1]);
    ctx.lineTo(s.points[1][0], s.points[1][1]);
    ctx.lineTo(s.points[2][0], s.points[2][1]);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }
}

function drawFlippers(ctx, world) {
  for (const f of world.flippers) {
    const dir = flipperDir(f);
    const tip = { x: f.pivot.x + dir.x * FLIPPER.length, y: f.pivot.y + dir.y * FLIPPER.length };
    const px = -dir.y;
    const py = dir.x;
    ctx.save();
    ctx.shadowColor = PALETTE.flipper;
    ctx.shadowBlur = 10;
    ctx.fillStyle = PALETTE.flipper;
    ctx.beginPath();
    ctx.arc(f.pivot.x, f.pivot.y, FLIPPER.radius, 0, Math.PI * 2);
    ctx.arc(tip.x, tip.y, FLIPPER.radius - 2, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    ctx.fillStyle = PALETTE.flipper;
    ctx.beginPath();
    ctx.moveTo(f.pivot.x + px * FLIPPER.radius, f.pivot.y + py * FLIPPER.radius);
    ctx.lineTo(tip.x + px * (FLIPPER.radius - 2), tip.y + py * (FLIPPER.radius - 2));
    ctx.lineTo(tip.x - px * (FLIPPER.radius - 2), tip.y - py * (FLIPPER.radius - 2));
    ctx.lineTo(f.pivot.x - px * FLIPPER.radius, f.pivot.y - py * FLIPPER.radius);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = PALETTE.flipperEdge;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(f.pivot.x, f.pivot.y, FLIPPER.radius, 0, Math.PI * 2);
    ctx.stroke();
  }
}

function drawBall(ctx, ball) {
  if (!ball.active) return;
  ctx.save();
  ctx.shadowColor = '#ffffff88';
  ctx.shadowBlur = 8;
  const g = ctx.createRadialGradient(ball.x - 4, ball.y - 5, 1, ball.x, ball.y, ball.r + 2);
  g.addColorStop(0, '#ffffff');
  g.addColorStop(0.4, '#dfe6f2');
  g.addColorStop(1, '#6a7590');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(ball.x, ball.y, ball.r, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawPlunger(ctx, world) {
  // The spring and the pull handle in the shooter lane.
  const power = world.plungerPower;
  const y = 1150 - power * 90;
  ctx.strokeStyle = '#8b98c4';
  ctx.lineWidth = 3;
  ctx.beginPath();
  for (let i = 0; i < 5; i++) {
    ctx.moveTo(782, 1162 - i * 6 - power * 90);
    ctx.lineTo(794, 1159 - i * 6 - power * 90);
  }
  ctx.stroke();
  ctx.fillStyle = PALETTE.orange;
  rr(ctx, 778, y - 8, 20, 16, 4);
  ctx.fill();
  if (world.state === 'plunger' || world.state === 'aim') {
    // Power meter beside the lane.
    ctx.fillStyle = '#1a2340';
    rr(ctx, 828, 980, 16, 160, 6);
    ctx.fill();
    const h = 160 * power;
    ctx.fillStyle = power > 0.92 ? PALETTE.green : power > 0.55 ? PALETTE.yellow : PALETTE.cyan;
    rr(ctx, 828, 980 + 160 - h, 16, h, 6);
    ctx.fill();
    ctx.fillStyle = PALETTE.muted;
    ctx.font = `bold 11px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.fillText('POWER', 836, 970);
  }
}

function drawHarborLetters(ctx, world) {
  const letters = ['H', 'A', 'R', 'B', 'O', 'R'];
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (let i = 0; i < letters.length; i++) {
    const x = 340 + i * 32;
    const lit = i < world.rules.harborIndex;
    lamp(ctx, x, 880, 14, PALETTE.magenta, lit, letters[i]);
  }
  ctx.fillStyle = PALETTE.muted;
  ctx.font = `bold 12px ${FONT}`;
  ctx.fillText('RAMP = HURUF HARBOR  •  LENGKAP = MULTIBALL', 430, 912);
}

function drawBanners(ctx, world) {
  const now = world.now;
  let y = 560;
  ctx.textAlign = 'center';
  for (const m of world.rules.messages) {
    if (m.until <= now) continue;
    const alpha = Math.min(1, (m.until - now) / 0.4);
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.font = `bold 30px ${FONT}`;
    const w = ctx.measureText(m.text).width + 44;
    ctx.fillStyle = '#0a0f22cc';
    rr(ctx, 430 - w / 2, y - 26, w, 52, 10);
    ctx.fill();
    ctx.strokeStyle = PALETTE.yellow;
    ctx.lineWidth = 2;
    rr(ctx, 430 - w / 2, y - 26, w, 52, 10);
    ctx.stroke();
    ctx.fillStyle = PALETTE.yellow;
    ctx.textBaseline = 'middle';
    ctx.fillText(m.text, 430, y + 1);
    ctx.restore();
    y += 64;
  }
  if (isStorm(world.rules, now)) {
    ctx.save();
    ctx.globalAlpha = 0.5 + 0.5 * Math.sin(now * 10);
    ctx.fillStyle = PALETTE.cyan;
    ctx.font = `bold 22px ${FONT}`;
    ctx.textBaseline = 'middle';
    ctx.fillText('⚡ STORM MODE x2 ⚡', 430, 340);
    ctx.restore();
  }
  if (isTilted(world.rules, now)) {
    ctx.save();
    ctx.fillStyle = PALETTE.red;
    ctx.font = `bold 40px ${FONT}`;
    ctx.textBaseline = 'middle';
    ctx.fillText('TILT!', 430, 620);
    ctx.restore();
  }
}

function overlay(ctx, world, title, lines, hint) {
  ctx.save();
  ctx.fillStyle = '#070b1a99';
  ctx.fillRect(0, 0, FIELD.width, FIELD.height);
  ctx.textAlign = 'center';
  ctx.fillStyle = PALETTE.text;
  ctx.font = `bold 52px ${FONT}`;
  ctx.textBaseline = 'middle';
  ctx.fillText(title, 430, 480);
  ctx.font = `20px ${FONT}`;
  ctx.fillStyle = PALETTE.muted;
  lines.forEach((line, i) => ctx.fillText(line, 430, 540 + i * 32));
  if (hint) {
    ctx.fillStyle = PALETTE.yellow;
    ctx.font = `bold 20px ${FONT}`;
    ctx.fillText(hint, 430, 540 + lines.length * 32 + 30);
  }
  ctx.restore();
}

export function drawWorld(ctx, world) {
  ctx.save();
  // Nudge shake.
  if (world.shake > 0.2) {
    ctx.translate((Math.random() - 0.5) * world.shake, (Math.random() - 0.5) * world.shake);
  }
  drawBackglass(ctx, world);
  drawPlayfield(ctx, world);
  drawRamps(ctx, world);
  drawBumpers(ctx, world);
  drawTargets(ctx, world);
  drawLanes(ctx, world);
  drawSaucer(ctx, world);
  drawSlings(ctx, world);
  drawHarborLetters(ctx, world);
  drawPlunger(ctx, world);
  drawFlippers(ctx, world);
  for (const ball of world.balls) drawBall(ctx, ball);
  drawBanners(ctx, world);
  ctx.restore();

  if (world.state === 'title') {
    overlay(ctx, world, 'LUMEN HARBOR', [
      'Pinball mercusuar neon — 3 bola, jaga bolanya tetap hidup.',
      'Z / ← : flipper kiri      / / → : flipper kanan',
      'SPASI tahan-lepas: luncurkan bola (skill shot!)',
      'A / D: nudge — jangan keseringan, nanti TILT.',
      'Ramp = huruf HARBOR, lengkap = MULTIBALL.',
      `Skor terbaik: ${world.rules.hiScore}`,
    ], 'Tekan SPASI atau klik untuk mulai');
  } else if (world.state === 'gameover') {
    overlay(ctx, world, 'GAME OVER', [
      `Skor akhir: ${world.rules.score}`,
      `Skor terbaik: ${world.rules.hiScore}`,
      world.rules.score >= world.rules.hiScore && world.rules.score > 0
        ? 'Rekor baru! Mercusuar menyala untukmu.'
        : 'Mercusuar tetap menyala. Coba lagi!',
    ], 'Tekan SPASI untuk main lagi');
  } else if (world.state === 'paused') {
    overlay(ctx, world, 'JEDA', ['Istirahat sebentar, bola menunggu.'], 'Tekan P untuk lanjut');
  } else if (world.state === 'bonus') {
    overlay(ctx, world, 'BONUS', [
      `Bonus bola ini: +${world.rules.bonus ? world.rules.bonus.amount : 0}`,
      `Skor: ${world.rules.score}`,
    ], null);
  }
}

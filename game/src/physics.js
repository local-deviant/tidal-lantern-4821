// The ball's physics: gravity, fixed-step integration, and collisions with
// the table's segments, arch, flippers, bumpers and slingshots. Sensors
// (lanes, targets, saucer, ramps, drain) report events; the rules module
// decides what they are worth. Pure functions where possible, so the logic
// tests can drive them without a browser.

import { BALL, FLIPPER, GRAVITY, PLUNGER, SUBSTEPS } from './config.js';
import {
  ARCH, BUMPERS, LANES, LANE_GATE, LANE_SIDE_POINT, RAMPS, SAUCER, SLINGS,
  TARGETS, WALLS, bezierPoint, bezierTangent,
} from './geometry.js';
import { BUMPER, LANE, SAUCER as SAUCER_CFG, TARGET } from './config.js';

export function makeBall(x, y) {
  return {
    x, y, vx: 0, vy: 0, r: BALL.radius,
    active: true, held: 0, rampRide: null, onPlunger: false, justLaunched: false,
  };
}

export function makeFlipper(side, pivot) {
  const rest = (FLIPPER.restDeg * Math.PI) / 180;
  const active = (FLIPPER.activeDeg * Math.PI) / 180;
  return { side, pivot: { ...pivot }, angle: rest, rest, active, angVel: 0, pressed: false };
}

/** Direction of a flipper's tip from its pivot, at its current angle. */
export function flipperDir(f) {
  const c = Math.cos(f.angle);
  const s = Math.sin(f.angle);
  return f.side === 'left' ? { x: c, y: s } : { x: -c, y: s };
}

/** Move a flipper toward its pressed or rest angle; returns its angular velocity. */
export function stepFlipper(f, dt) {
  const target = f.pressed ? f.active : f.rest;
  const speed = f.pressed ? FLIPPER.upSpeed : FLIPPER.downSpeed;
  const diff = target - f.angle;
  const step = Math.sign(diff) * Math.min(Math.abs(diff), speed * dt);
  f.angVel = step / dt;
  f.angle += step;
  return f.angVel;
}

/** Step every flipper of a world by dt, in the same substeps the ball uses. */
export function stepFlippers(world, dt) {
  const sub = dt / SUBSTEPS;
  for (let i = 0; i < SUBSTEPS; i++) {
    for (const f of world.flippers) stepFlipper(f, sub);
  }
}

/** Closest point on segment AB to P. */
export function closestOnSegment(px, py, x1, y1, x2, y2) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const len2 = dx * dx + dy * dy;
  let t = len2 === 0 ? 0 : ((px - x1) * dx + (py - y1) * dy) / len2;
  t = Math.max(0, Math.min(1, t));
  return { x: x1 + t * dx, y: y1 + t * dy, t };
}

/**
 * Bounce the ball off a segment. Returns true when a hit happened.
 * `rest` is the restitution; `extra` is an extra impulse along the normal
 * (used by slingshots). Only collides when the ball moves toward the wall.
 */
export function collideSegment(ball, x1, y1, x2, y2, rest, extra) {
  const c = closestOnSegment(ball.x, ball.y, x1, y1, x2, y2);
  let nx = ball.x - c.x;
  let ny = ball.y - c.y;
  const d = Math.hypot(nx, ny);
  if (d >= ball.r || d === 0) return false;
  nx /= d;
  ny /= d;
  const vn = ball.vx * nx + ball.vy * ny;
  ball.x += nx * (ball.r - d);
  ball.y += ny * (ball.r - d);
  if (vn < 0) {
    const j = -(1 + rest) * vn + (extra || 0);
    ball.vx += j * nx;
    ball.vy += j * ny;
  } else if (extra) {
    ball.vx += extra * nx;
    ball.vy += extra * ny;
  }
  return true;
}

/** Bounce the ball off a circle (bumper, target). Returns true on a hit. */
export function collideCircle(ball, cx, cy, r, rest, extra) {
  let nx = ball.x - cx;
  let ny = ball.y - cy;
  const d = Math.hypot(nx, ny);
  if (d >= ball.r + r || d === 0) return false;
  nx /= d;
  ny /= d;
  const vn = ball.vx * nx + ball.vy * ny;
  ball.x = cx + nx * (ball.r + r);
  ball.y = cy + ny * (ball.r + r);
  if (vn < 0) {
    const j = -(1 + rest) * vn + (extra || 0);
    ball.vx += j * nx;
    ball.vy += j * ny;
  } else if (extra) {
    ball.vx += extra * nx;
    ball.vy += extra * ny;
  }
  return true;
}

/** Keep the ball inside the top arch (upper semicircle only). */
export function collideArch(ball) {
  if (ball.y >= ARCH.cy) return false;
  const dx = ball.x - ARCH.cx;
  const dy = ball.y - ARCH.cy;
  const d = Math.hypot(dx, dy);
  const maxD = ARCH.r - ball.r;
  if (d <= maxD || d === 0) return false;
  const nx = dx / d;
  const ny = dy / d;
  ball.x = ARCH.cx + nx * maxD;
  ball.y = ARCH.cy + ny * maxD;
  const vn = ball.vx * nx + ball.vy * ny;
  if (vn > 0) {
    ball.vx -= (1 + BALL.restitution) * vn * nx;
    ball.vy -= (1 + BALL.restitution) * vn * ny;
  }
  return true;
}

/** The lane gate: blocks only a ball on the playfield side of its line. */
export function collideLaneGate(ball) {
  const gx = LANE_GATE.x2 - LANE_GATE.x1;
  const gy = LANE_GATE.y2 - LANE_GATE.y1;
  const laneSide = (LANE_SIDE_POINT.x - LANE_GATE.x1) * gy - (LANE_SIDE_POINT.y - LANE_GATE.y1) * gx;
  const ballSide = (ball.x - LANE_GATE.x1) * gy - (ball.y - LANE_GATE.y1) * gx;
  if (Math.sign(ballSide) === Math.sign(laneSide)) return false; // in the lane: free passage
  return collideSegment(ball, LANE_GATE.x1, LANE_GATE.y1, LANE_GATE.x2, LANE_GATE.y2, 0.4, 0);
}

/** Flipper as a capsule: the contact point inherits the flipper's swing. */
export function collideFlipper(ball, f) {
  const dir = flipperDir(f);
  const tip = { x: f.pivot.x + dir.x * FLIPPER.length, y: f.pivot.y + dir.y * FLIPPER.length };
  const c = closestOnSegment(ball.x, ball.y, f.pivot.x, f.pivot.y, tip.x, tip.y);
  let nx = ball.x - c.x;
  let ny = ball.y - c.y;
  const d = Math.hypot(nx, ny);
  const minD = ball.r + FLIPPER.radius;
  if (d >= minD || d === 0) return false;
  nx /= d;
  ny /= d;
  ball.x += nx * (minD - d);
  ball.y += ny * (minD - d);
  // Velocity of the contact point on the flipper: omega cross r.
  const rx = c.x - f.pivot.x;
  const ry = c.y - f.pivot.y;
  const w = f.side === 'left' ? f.angVel : -f.angVel;
  const cvx = -w * ry;
  const cvy = w * rx;
  const rvx = ball.vx - cvx;
  const rvy = ball.vy - cvy;
  const vn = rvx * nx + rvy * ny;
  if (vn < 0) {
    const j = -(1 + 0.35) * vn;
    ball.vx += j * nx;
    ball.vy += j * ny;
  }
  return true;
}

/** A slingshot triangle: its three edges kick the ball away from the triangle. */
export function collideSling(ball, sling) {
  const [a, b, c] = sling.points;
  const cx = (a[0] + b[0] + c[0]) / 3;
  const cy = (a[1] + b[1] + c[1]) / 3;
  const edges = [[a, b], [b, c], [c, a]];
  for (const [p, q] of edges) {
    // Only the edges facing the playfield can be hit: skip the edge whose
    // outward normal points back into the triangle's own neighbourhood.
    const before = { x: ball.x, y: ball.y, vx: ball.vx, vy: ball.vy };
    if (collideSegment(ball, p[0], p[1], q[0], q[1], 0.45, 0)) {
      // Kick away from the triangle's centre.
      let nx = ball.x - cx;
      let ny = ball.y - cy;
      const d = Math.hypot(nx, ny) || 1;
      nx /= d;
      ny /= d;
      const vn = ball.vx * nx + ball.vy * ny;
      if (vn < 0) {
        ball.vx -= vn * nx;
        ball.vy -= vn * ny;
      }
      ball.vx += nx * 300;
      ball.vy += ny * 300;
      void before;
      return true;
    }
  }
  return false;
}

function clampSpeed(ball) {
  const s = Math.hypot(ball.vx, ball.vy);
  if (s > BALL.maxSpeed) {
    ball.vx = (ball.vx / s) * BALL.maxSpeed;
    ball.vy = (ball.vy / s) * BALL.maxSpeed;
  }
}

/**
 * Step one ball one fixed step. `world` holds the flippers and the sensor
 * states the rules module owns (targets lit, lanes lit, saucer, ramps).
 * Events are pushed into `events` for the rules module to score.
 */
export function stepBall(ball, world, dt, events) {
  if (!ball.active) return;
  if (ball.held > 0) {
    ball.held -= dt;
    ball.vx = 0;
    ball.vy = 0;
    if (ball.held <= 0) events.push({ type: 'saucer-release' });
    return;
  }
  if (ball.rampRide) {
    const ride = ball.rampRide;
    const ramp = RAMPS.find((r) => r.id === ride.id);
    ride.t += (dt * ride.speed) / 620; // the bezier is ~620px long
    if (ride.t >= 1) {
      const tan = bezierTangent(ramp.mouth, ramp.p1, ramp.p2, 1);
      const len = Math.hypot(tan.x, tan.y) || 1;
      ball.x = ramp.p2.x;
      ball.y = ramp.p2.y;
      ball.vx = (tan.x / len) * 720;
      ball.vy = (tan.y / len) * 720;
      ball.rampRide = null;
      events.push({ type: 'ramp-exit', id: ramp.id });
    } else {
      const p = bezierPoint(ramp.mouth, ramp.p1, ramp.p2, ride.t);
      ball.x = p.x;
      ball.y = p.y;
      ball.vx = 0;
      ball.vy = 0;
    }
    return;
  }

  const sub = dt / SUBSTEPS;
  for (let i = 0; i < SUBSTEPS; i++) {
    // The flippers move inside the substep, so a fast flipper cannot jump
    // past a resting ball in one fixed step (tunnelling).
    for (const f of world.flippers) stepFlipper(f, sub);
    ball.vy += GRAVITY * sub;
    ball.x += ball.vx * sub;
    ball.y += ball.vy * sub;
    clampSpeed(ball);

    for (const w of WALLS) collideSegment(ball, w.x1, w.y1, w.x2, w.y2, w.rest, 0);
    collideArch(ball);
    collideLaneGate(ball);
    for (const f of world.flippers) collideFlipper(ball, f);
    for (const s of SLINGS) {
      if (collideSling(ball, s)) events.push({ type: 'sling', side: s.side });
    }
    for (let bi = 0; bi < BUMPERS.length; bi++) {
      const b = BUMPERS[bi];
      const now = world.now;
      if (world.bumperCooldown[bi] > now) continue;
      if (collideCircle(ball, b.x, b.y, BUMPER.radius, 0.2, BUMPER.kick)) {
        world.bumperCooldown[bi] = now + BUMPER.cooldown;
        events.push({ type: 'bumper', index: bi });
      }
    }
    for (const t of TARGETS) {
      if (!world.rules.targetsLit[t.id] && collideCircle(ball, t.x, t.y, TARGET.radius, 0.55, 0)) {
        events.push({ type: 'target', id: t.id });
      }
    }
    for (const lane of LANES) {
      if (!world.rules.lanesLit[lane.letter]) {
        const d = Math.hypot(ball.x - lane.x, ball.y - lane.y);
        if (d < ball.r + LANE.radius) events.push({ type: 'lane', letter: lane.letter });
      }
    }
    // Saucer: a slow ball is captured; a fast one bounces off the rim.
    {
      const d = Math.hypot(ball.x - SAUCER.x, ball.y - SAUCER.y);
      const speed = Math.hypot(ball.vx, ball.vy);
      if (d < SAUCER_CFG.radius + ball.r && speed < 900 && ball.held <= 0) {
        ball.x = SAUCER.x;
        ball.y = SAUCER.y;
        ball.vx = 0;
        ball.vy = 0;
        ball.held = SAUCER_CFG.holdTime;
        events.push({ type: 'saucer-capture' });
      } else if (d < SAUCER_CFG.radius + ball.r) {
        collideCircle(ball, SAUCER.x, SAUCER.y, SAUCER_CFG.radius, 0.5, 0);
      }
    }
    // Ramp mouths: only a fast ball climbing the side rides the ramp.
    for (const ramp of RAMPS) {
      const d = Math.hypot(ball.x - ramp.mouth.x, ball.y - ramp.mouth.y);
      if (d < 30 && ball.vy < ramp.needVy && !ball.rampRide) {
        const speed = Math.hypot(ball.vx, ball.vy);
        if (speed > 380) {
          ball.rampRide = { id: ramp.id, t: 0, speed };
          events.push({ type: 'ramp-enter', id: ramp.id });
          break;
        }
      }
    }
    // Plunger floor: only inside the shooter lane.
    if (ball.x > 756 && ball.y + ball.r > PLUNGER.floorY + 11) {
      ball.y = PLUNGER.floorY + 11 - ball.r;
      if (ball.vy > 0) ball.vy = 0;
      ball.onPlunger = true;
    } else if (ball.x <= 756) {
      ball.onPlunger = false;
    }
    // Drain: past the bottom edge, outside the shooter lane.
    if (ball.y - ball.r > 1235) {
      ball.active = false;
      events.push({ type: 'drain' });
      return;
    }
  }
}

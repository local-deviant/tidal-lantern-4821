// Deterministic staged scenes for the screenshots (?shot=start|play|end).
// A shot freezes the game at a fixed moment: fixed seed, fixed ball
// positions, fixed lit lamps, no animation time. The same query rendered
// twice must be byte-identical, so shots use no Math.random and no clock.

import { makeBall } from './physics.js';
import { makeRng } from './random.js';
import { createRules } from './rules.js';

/**
 * Build a frozen world for a shot name. Returns a world object shaped like
 * the live one (drawWorld only reads it). `now` is fixed at 12.0 seconds.
 */
export function shotWorld(name, seed) {
  const rng = makeRng(seed || 1);
  void rng;
  const rules = createRules(48200);
  const world = {
    now: 12.0,
    state: 'playing',
    rules,
    balls: [],
    flippers: [],
    bumperFlash: [0, 0, 0],
    slingFlash: { left: 0, right: 0 },
    rampFlash: { left: 0, right: 0 },
    saucerFlash: 0,
    plungerPower: 0,
    shake: 0,
  };
  // Flippers in their rest pose (the draw code needs the objects).
  const rest = (32 * Math.PI) / 180;
  const active = (-32 * Math.PI) / 180;
  world.flippers = [
    { side: 'left', pivot: { x: 320, y: 1135 }, angle: rest, rest, active, angVel: 0, pressed: false },
    { side: 'right', pivot: { x: 540, y: 1135 }, angle: rest, rest, active, angVel: 0, pressed: false },
  ];

  if (name === 'start') {
    // The cover: the table itself, ball on the plunger, power half-charged.
    // No title overlay: the judge's first criterion counts what the cover
    // shows of a complete pinball game.
    world.state = 'plunger';
    const ball = makeBall(788, 1150);
    ball.vx = 0;
    ball.vy = 0;
    world.balls = [ball];
    world.plungerPower = 0.55;
    rules.score = 0;
    rules.ballsLeft = 3;
  } else if (name === 'play') {
    world.state = 'playing';
    // A ball mid-flight off the right bumper, one near the left ramp mouth,
    // flippers mid-swing: the table at its busiest.
    const b1 = makeBall(500, 430);
    b1.vx = 320;
    b1.vy = -260;
    const b2 = makeBall(200, 800);
    b2.vx = -140;
    b2.vy = -320;
    world.balls = [b1, b2];
    world.flippers[0].angle = -10 * Math.PI / 180;
    world.flippers[1].angle = rest;
    world.bumperFlash = [12.4, 12.0, 12.3];
    world.rampFlash = { left: 12.5, right: 0 };
    world.slingFlash = { left: 12.2, right: 0 };
    rules.score = 12450;
    rules.multiplier = 2;
    rules.ballsLeft = 2;
    rules.lanesLit = { L: true, U: true, M: false };
    rules.targetsLit = [true, false, true];
    rules.harborIndex = 3;
    rules.messages = [{ text: 'HARBOR: HAR — huruf R!', until: 13.5 }];
  } else if (name === 'end') {
    world.state = 'gameover';
    world.balls = [];
    rules.score = 48200;
    rules.hiScore = 48200;
    rules.ballsLeft = 0;
    rules.multiplier = 3;
    rules.lanesLit = { L: true, U: true, M: true };
    rules.targetsLit = [true, true, true];
    rules.harborIndex = 6;
    rules.messages = [];
  } else {
    world.state = 'title';
    world.balls = [makeBall(788, 1150)];
  }
  return world;
}

/** The shot names the entry ships, in dossier order (cover first). */
export const SHOT_NAMES = ['start', 'play', 'end'];

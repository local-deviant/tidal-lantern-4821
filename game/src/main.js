// LUMEN HARBOR — the game loop and state machine. Fixed timestep, one
// ball at a time (or three in multiball), three balls a game. The live game
// runs here; the staged screenshots live in shots.js and never run this loop.

import { BEST_KEY, FIELD, FLIPPER, PLUNGER, RULES, STEP } from './config.js';
import { FLIPPERS, SAUCER } from './geometry.js';
import { createAudio } from './audio.js';
import { createInput } from './input.js';
import { drawWorld } from './render.js';
import { makeBall, makeFlipper, stepBall, stepFlippers } from './physics.js';
import {
  addScore, applyEvent, armSkillShot, banner, createRules, drainBall,
  isTilted, nudge, pruneMessages,
} from './rules.js';
import { shotWorld } from './shots.js';

const params = new URLSearchParams(location.search);
const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');

// ---- Staged screenshots: render once, frozen, no loop, no audio ---------
const shotName = params.get('shot');
if (shotName) {
  const seed = Number(params.get('seed') || '1');
  const world = shotWorld(shotName, seed);
  drawWorld(ctx, world);
  document.title = `LUMEN HARBOR — shot ${shotName}`;
  window.__ready = true;
} else {
  startLiveGame();
}

function startLiveGame() {
  const audio = createAudio();
  let hiScore = 0;
  try {
    hiScore = Number(localStorage.getItem(BEST_KEY) || '0') || 0;
  } catch {
    hiScore = 0;
  }

  const world = {
    now: 0,
    state: 'title',
    prevState: 'title',
    rules: createRules(hiScore),
    balls: [],
    flippers: FLIPPERS.map((f) => makeFlipper(f.side, f.pivot)),
    bumperFlash: [0, 0, 0],
    bumperCooldown: [0, 0, 0],
    slingFlash: { left: 0, right: 0 },
    rampFlash: { left: 0, right: 0 },
    saucerFlash: 0,
    plungerPower: 0,
    shake: 0,
    bonusUntil: 0,
    saucerKickLeft: true,
    suppressLaunch: false, // a Space tap that started the game must not also launch
  };
  const input = createInput(canvas, null);

  function saveHiScore() {
    try {
      localStorage.setItem(BEST_KEY, String(world.rules.hiScore));
    } catch {
      // Private mode: the score still shows, it just does not persist.
    }
  }

  function spawnPlungerBall() {
    const ball = makeBall(PLUNGER.x, PLUNGER.floorY);
    ball.vx = 0;
    ball.vy = 0;
    world.balls = [ball];
    world.state = 'plunger';
    world.plungerPower = 0;
  }

  function startGame() {
    audio.ensure();
    audio.startMusic();
    world.rules = createRules(hiScore);
    world.bumperFlash = [0, 0, 0];
    world.bumperCooldown = [0, 0, 0];
    world.slingFlash = { left: 0, right: 0 };
    world.rampFlash = { left: 0, right: 0 };
    world.saucerFlash = 0;
    world.shake = 0;
    spawnPlungerBall();
  }

  function launchBall() {
    const ball = world.balls.find((b) => b.active && b.onPlunger);
    if (!ball) return;
    const power = world.plungerPower;
    ball.vy = -(PLUNGER.minPower + power * (PLUNGER.maxPower - PLUNGER.minPower));
    ball.vx = 0;
    ball.onPlunger = false;
    armSkillShot(world.rules, power);
    audio.launch(power);
    world.plungerPower = 0;
    world.state = 'playing';
  }

  function spawnMultiball() {
    for (let i = 0; i < 2; i++) {
      const ball = makeBall(SAUCER.x, SAUCER.y);
      ball.vx = i === 0 ? -360 : 360;
      ball.vy = -520;
      world.balls.push(ball);
    }
    audio.multiball();
  }

  function doNudge(dir) {
    const res = nudge(world.rules, world.now);
    if (res === 'cooldown') return;
    if (res === 'tilt') {
      audio.tilt();
      world.shake = 10;
      return;
    }
    for (const ball of world.balls) {
      if (!ball.active) continue;
      ball.vx += dir * 190;
      ball.vy -= 40;
    }
    world.shake = 7;
    audio.click();
  }

  function handlePress(p) {
    switch (p) {
      case 'start':
        if (world.state === 'title' || world.state === 'gameover') startGame();
        break;
      case 'plunger-down':
        audio.ensure();
        if (world.state === 'title' || world.state === 'gameover') {
          startGame();
          // This same press's release must not launch the ball as well.
          world.suppressLaunch = true;
        }
        break;
      case 'plunger-up':
        if (world.suppressLaunch) {
          world.suppressLaunch = false;
          break;
        }
        if (world.state === 'plunger') launchBall();
        break;
      case 'pause':
        if (world.state === 'playing' || world.state === 'plunger') {
          world.prevState = world.state;
          world.state = 'paused';
        } else if (world.state === 'paused') {
          world.state = world.prevState;
        }
        break;
      case 'mute':
        audio.ensure();
        audio.toggleMute();
        break;
      case 'restart':
        startGame();
        break;
      case 'nudge-left':
        if (world.state === 'playing') doNudge(-1);
        break;
      case 'nudge-right':
        if (world.state === 'playing') doNudge(1);
        break;
      default:
        break;
    }
  }

  function handleEvent(ev) {
    const now = world.now;
    switch (ev.type) {
      case 'bumper':
        world.bumperFlash[ev.index] = now + 0.25;
        audio.bumper();
        break;
      case 'sling':
        world.slingFlash[ev.side] = now + 0.25;
        audio.sling();
        break;
      case 'target':
        audio.target();
        break;
      case 'lane':
        audio.lane();
        break;
      case 'ramp-enter':
        world.rampFlash[ev.id] = now + 0.6;
        audio.ramp();
        break;
      case 'ramp-exit':
        break;
      case 'saucer-capture':
        world.saucerFlash = now + 0.9;
        audio.saucer();
        break;
      case 'saucer-release': {
        const dir = world.saucerKickLeft ? -1 : 1;
        world.saucerKickLeft = !world.saucerKickLeft;
        for (const ball of world.balls) {
          if (!ball.active) continue;
          const d = Math.hypot(ball.x - SAUCER.x, ball.y - SAUCER.y);
          if (d < 40) {
            ball.vx = dir * 340;
            ball.vy = -560;
          }
        }
        break;
      }
      case 'drain':
        audio.drain();
        break;
      default:
        break;
    }
    const actions = applyEvent(world.rules, ev, now);
    for (const a of actions) {
      if (a.action === 'multiball') spawnMultiball();
      else if (a.action === 'storm') audio.storm();
      else if (a.action === 'extra-ball') audio.extraBall();
    }
  }

  function finishDrain() {
    const { gameOver } = drainBall(world.rules, world.now);
    saveHiScore();
    world.bonusUntil = world.now + 1.6;
    world.state = 'bonus';
    if (gameOver) {
      audio.gameOver();
      audio.stopMusic();
    }
  }

  function step(dt) {
    world.now += dt;
    const tilted = isTilted(world.rules, world.now);
    for (const f of world.flippers) {
      // Pressed state is read here; the swing itself happens inside the
      // physics substeps (stepBall), so the flipper cannot tunnel.
      f.pressed = tilted ? false : (f.side === 'left' ? input.held.left : input.held.right);
    }
    if (world.shake > 0) world.shake = Math.max(0, world.shake - dt * 22);

    // With no live ball, nothing steps the flippers inside stepBall, so
    // step them here (title screen, bonus tally, game over).
    if (!world.balls.some((b) => b.active)) stepFlippers(world, dt);

    if (world.state === 'plunger') {
      if (input.held.plunger) {
        world.plungerPower = Math.min(1, world.plungerPower + dt * PLUNGER.chargeRate);
      }
    }

    const events = [];
    for (const ball of world.balls) {
      stepBall(ball, world, dt, events);
    }
    for (const ev of events) handleEvent(ev);

    if (world.state === 'playing' || world.state === 'plunger') {
      const live = world.balls.filter((b) => b.active);
      if (live.length === 0) {
        // No live ball: the turn is over, whatever state the drain found.
        finishDrain();
      } else if (world.state === 'playing' && live.length === 1 && live[0].onPlunger && live[0].x > 756) {
        // A weak launch fell back: the ball is ready to launch again.
        world.state = 'plunger';
        world.plungerPower = 0;
      }
    } else if (world.state === 'bonus') {
      if (world.now >= world.bonusUntil) {
        if (world.rules.ballsLeft <= 0) {
          world.state = 'gameover';
          saveHiScore();
        } else {
          spawnPlungerBall();
        }
      }
    }
    pruneMessages(world.rules, world.now);
  }

  let last = performance.now();
  let acc = 0;
  function frame(t) {
    requestAnimationFrame(frame);
    let dt = (t - last) / 1000;
    last = t;
    if (dt > 0.1) dt = 0.1;
    // Drain the pressed queue first, even while paused: the P that resumes
    // the game arrives while the game is paused.
    for (const p of input.takePressed()) handlePress(p);
    if (world.state === 'paused') {
      drawWorld(ctx, world);
      return;
    }
    acc += dt;
    let n = 0;
    while (acc >= STEP && n < 5) {
      step(STEP);
      acc -= STEP;
      n++;
    }
    if (n === 5) acc = 0; // a long hitch drops time rather than spiralling
    drawWorld(ctx, world);
  }

  // Expose a little of the game for the automated tests (and nothing else).
  window.__lumenHarbor = {
    world,
    startGame,
    launchBall,
    input,
    FLIPPER,
    FIELD,
  };
  window.__ready = true;
  requestAnimationFrame(frame);
}

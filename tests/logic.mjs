// tests/logic.mjs — pure-Node tests of the physics and the rules (no DOM).
// Run: node tests/logic.mjs   (from the entry root)
// Every check prints PASS/FAIL with its name; the run exits 1 on any fail.

import { makeBall, makeFlipper, stepBall, stepFlipper } from '../game/src/physics.js';
import { BUMPERS, FLIPPERS, SAUCER, TARGETS } from '../game/src/geometry.js';
import { createRules, applyEvent, armSkillShot, drainBall, nudge } from '../game/src/rules.js';
import { makeRng } from '../game/src/random.js';
import { STEP } from '../game/src/config.js';

let pass = 0;
let fail = 0;
function check(name, cond, detail) {
  if (cond) {
    pass++;
    console.log(`PASS  ${name}`);
  } else {
    fail++;
    console.log(`FAIL  ${name}${detail ? ` — ${detail}` : ''}`);
  }
}

function makeWorld() {
  return {
    now: 0,
    rules: createRules(0),
    flippers: FLIPPERS.map((f) => makeFlipper(f.side, f.pivot)),
    bumperCooldown: [0, 0, 0],
  };
}

/** Step the world forward `seconds`, advancing world.now in lockstep. */
function runWorld(world, balls, seconds) {
  const events = [];
  const steps = Math.round(seconds / STEP);
  for (let i = 0; i < steps; i++) {
    world.now += STEP;
    for (const b of balls) stepBall(b, world, STEP, events);
  }
  return events;
}

// ---------- gravity and walls ----------
{
  const world = makeWorld();
  const ball = makeBall(200, 600); // clear of the targets below
  const events = runWorld(world, [ball], 0.5);
  check('gravitasi: bola jatuh dan makin cepat', ball.vy > 500 && ball.y > 600, `vy=${ball.vy.toFixed(0)} y=${ball.y.toFixed(0)}`);
  check('gravitasi: tidak ada event aneh', events.length === 0, JSON.stringify(events));
}
{
  const world = makeWorld();
  const ball = makeBall(60, 700);
  ball.vx = -800;
  runWorld(world, [ball], 0.5);
  check('dinding kiri: bola tetap di dalam meja', ball.x >= 40 + ball.r - 0.5, `x=${ball.x.toFixed(1)}`);
  check('dinding kiri: bola memantul ke kanan', ball.vx > 0, `vx=${ball.vx.toFixed(0)}`);
}
{
  const world = makeWorld();
  const ball = makeBall(800, 700);
  ball.vx = 800;
  runWorld(world, [ball], 0.5);
  check('dinding kanan: bola tetap di dalam meja', ball.x <= 820 - ball.r + 0.5, `x=${ball.x.toFixed(1)}`);
}

// ---------- plunger floor ----------
{
  const world = makeWorld();
  const ball = makeBall(788, 900);
  runWorld(world, [ball], 1.2);
  check('plunger: bola jatuh ke pegas dan berhenti', ball.onPlunger && Math.abs(ball.y - 1150) < 1.5 && Math.abs(ball.vy) < 1, `y=${ball.y.toFixed(1)} vy=${ball.vy.toFixed(1)} onPlunger=${ball.onPlunger}`);
}

// ---------- full-power launch reaches the top ----------
{
  const world = makeWorld();
  const ball = makeBall(788, 1150);
  ball.vy = -2350;
  let minY = 1150;
  const steps = Math.round(4 / STEP);
  for (let i = 0; i < steps; i++) {
    world.now += STEP;
    const evs = [];
    stepBall(ball, world, STEP, evs);
    minY = Math.min(minY, ball.y);
    if (!ball.active) break;
  }
  check('launch penuh: bola mencapai atas meja (y<380)', minY < 380, `minY=${minY.toFixed(0)}`);
  check('launch penuh: bola tidak lolos dari meja', ball.x > 25 && ball.x < 835, `x=${ball.x.toFixed(0)} y=${ball.y.toFixed(0)} aktif=${ball.active}`);
}

// ---------- weak launch falls back onto the plunger ----------
{
  const world = makeWorld();
  const ball = makeBall(788, 1150);
  ball.vy = -700;
  runWorld(world, [ball], 2.0);
  check('launch lemah: bola kembali ke plunger', ball.onPlunger && ball.active, `y=${ball.y.toFixed(0)} onPlunger=${ball.onPlunger}`);
}

// ---------- flipper snap ----------
{
  const world = makeWorld();
  const ball = makeBall(400, 1150);
  ball.vy = 0;
  const f = world.flippers[0];
  f.pressed = true;
  // Let the flipper swing up under the ball for a few steps.
  let maxUp = 0;
  for (let i = 0; i < 30; i++) {
    world.now += STEP;
    const evs = [];
    stepBall(ball, world, STEP, evs);
    maxUp = Math.min(maxUp, ball.vy);
  }
  check('flipper: bola terlempar ke atas dengan kuat', maxUp < -500, `vy maks=${maxUp.toFixed(0)}`);
  check('flipper: sudut naik dari rest ke active', f.angle < f.rest - 0.5, `angle=${f.angle.toFixed(2)} rest=${f.rest.toFixed(2)}`);
}

// ---------- bumper kick + event ----------
{
  const world = makeWorld();
  const b = BUMPERS[1];
  const ball = makeBall(b.x, b.y + 90);
  ball.vy = -500;
  // Sample the velocity at the moment the bumper fires, not at the end.
  let kickVy = null;
  for (let i = 0; i < 24 && kickVy === null; i++) {
    world.now += STEP;
    const evs = [];
    stepBall(ball, world, STEP, evs);
    if (evs.some((e) => e.type === 'bumper')) kickVy = ball.vy;
  }
  check('bumper: event bumper dilaporkan', kickVy !== null, 'tidak ada event');
  check('bumper: bola ditendang menjauh ke bawah', kickVy !== null && kickVy > 300, `vy saat tendang=${kickVy}`);
}

// ---------- target hit ----------
{
  const world = makeWorld();
  const t = TARGETS[1];
  const ball = makeBall(t.x, t.y + 60);
  ball.vy = -400;
  const evs = runWorld(world, [ball], 0.4);
  check('target: event target dilaporkan', evs.some((e) => e.type === 'target' && e.id === 1), JSON.stringify(evs));
}

// ---------- lane rollover ----------
{
  const world = makeWorld();
  const ball = makeBall(430, 400);
  ball.vy = -300;
  const evs = runWorld(world, [ball], 0.6);
  check('lane: event lane U dilaporkan', evs.some((e) => e.type === 'lane' && e.letter === 'U'), JSON.stringify(evs));
}

// ---------- saucer capture and release ----------
{
  const world = makeWorld();
  const ball = makeBall(SAUCER.x + 40, SAUCER.y);
  ball.vx = -120;
  ball.vy = 40;
  const evs = runWorld(world, [ball], 2.0);
  check('saucer: bola pelan ditangkap', evs.some((e) => e.type === 'saucer-capture'), JSON.stringify(evs));
  check('saucer: bola dilepas lagi', evs.some((e) => e.type === 'saucer-release'), JSON.stringify(evs));
}

// ---------- ramp ride ----------
{
  const world = makeWorld();
  const ball = makeBall(170, 900);
  ball.vy = -900;
  ball.vx = -40;
  const evs = [];
  let minY = 900;
  for (let i = 0; i < Math.round(2.5 / STEP); i++) {
    world.now += STEP;
    stepBall(ball, world, STEP, evs);
    minY = Math.min(minY, ball.y);
  }
  check('ramp kiri: masuk ramp dilaporkan', evs.some((e) => e.type === 'ramp-enter' && e.id === 'left'), JSON.stringify(evs));
  check('ramp kiri: keluar ramp dilaporkan', evs.some((e) => e.type === 'ramp-exit' && e.id === 'left'), JSON.stringify(evs));
  check('ramp kiri: bola sempat ke atas meja', minY < 350, `minY=${minY.toFixed(0)}`);
}

// ---------- drain between the flippers ----------
{
  const world = makeWorld();
  const ball = makeBall(430, 1100);
  ball.vy = 100;
  const evs = runWorld(world, [ball], 1.5);
  check('drain: bola di tengah jatuh ke drain', evs.some((e) => e.type === 'drain') && !ball.active, `aktif=${ball.active} y=${ball.y.toFixed(0)}`);
}

// ---------- lane gate: no entry from the playfield ----------
{
  const world = makeWorld();
  // A ball rolling down the right side of the arch must not fall into the lane.
  const ball = makeBall(800, 380);
  ball.vx = 60;
  ball.vy = 300;
  runWorld(world, [ball], 1.0);
  check('gate: bola dari arch tidak masuk lane', !(ball.x > 756 && ball.y > 520 && ball.y < 1150 && ball.onPlunger), `x=${ball.x.toFixed(0)} y=${ball.y.toFixed(0)}`);
}

// ---------- determinism: same seed, same trajectory ----------
{
  function trajectory(seed) {
    const rng = makeRng(seed);
    const world = makeWorld();
    const ball = makeBall(788, 1150);
    ball.vy = -(1500 + rng() * 800);
    ball.vx = (rng() - 0.5) * 60;
    const pts = [];
    for (let i = 0; i < 180; i++) {
      world.now += STEP;
      stepBall(ball, world, STEP, []);
      pts.push([Math.round(ball.x * 1000), Math.round(ball.y * 1000)]);
      if (!ball.active) break;
    }
    return JSON.stringify(pts);
  }
  const a = trajectory(7);
  const b = trajectory(7);
  const c = trajectory(8);
  check('determinisme: seed sama = lintasan identik', a === b);
  check('determinisme: seed beda = lintasan beda', a !== c);
}

// ---------- containment soak: random launches never escape ----------
{
  const rng = makeRng(99);
  let escaped = 0;
  let resolved = 0; // drained, or back on the plunger waiting for a launch
  for (let trial = 0; trial < 12; trial++) {
    const world = makeWorld();
    const ball = makeBall(788, 1150);
    ball.vy = -(600 + rng() * 1750);
    ball.vx = (rng() - 0.5) * 120;
    for (let i = 0; i < 1200; i++) {
      world.now += STEP;
      const evs = [];
      stepBall(ball, world, STEP, evs);
      if (ball.x < 20 || ball.x > 840 || (ball.active && ball.y > 1245)) escaped++;
      if (!ball.active || ball.onPlunger) { resolved++; break; }
    }
  }
  check('soak: 12 launch acak, tidak ada bola lolos meja', escaped === 0, `escaped=${escaped}`);
  check('soak: semua bola akhirnya drain atau kembali ke plunger', resolved === 12, `resolved=${resolved}/12`);
}

// ---------- rules: scoring, multiplier, storm, harbor, skill ----------
{
  const rules = createRules(0);
  const now = 10;
  applyEvent(rules, { type: 'bumper' }, now);
  check('rules: bumper = 100 poin', rules.score === 100, `score=${rules.score}`);
  applyEvent(rules, { type: 'lane', letter: 'L' }, now);
  applyEvent(rules, { type: 'lane', letter: 'U' }, now);
  check('rules: lane = 500 poin', rules.score === 100 + 500 * 2, `score=${rules.score}`);
  const before = rules.score;
  applyEvent(rules, { type: 'lane', letter: 'M' }, now);
  check('rules: L-U-M lengkap = multiplier x2', rules.multiplier === 2, `x${rules.multiplier}`);
  check('rules: lane ketiga tetap 500 (sebelum naik)', rules.score === before + 500, `score=${rules.score}`);
  const s2 = rules.score;
  applyEvent(rules, { type: 'bumper' }, now);
  check('rules: multiplier x2 menggandakan bumper', rules.score === s2 + 200, `score=${rules.score}`);
}
{
  const rules = createRules(0);
  const now = 10;
  applyEvent(rules, { type: 'target', id: 0 }, now);
  applyEvent(rules, { type: 'target', id: 1 }, now);
  const acts = applyEvent(rules, { type: 'target', id: 2 }, now);
  check('rules: 3 target = STORM MODE', now < rules.stormUntil && acts.some((a) => a.action === 'storm'), `stormUntil=${rules.stormUntil}`);
  const s = rules.score;
  applyEvent(rules, { type: 'bumper' }, now + 1);
  check('rules: storm menggandakan skor (x2)', rules.score === s + 100 * 2 * rules.multiplier, `score=${rules.score}`);
}
{
  const rules = createRules(0);
  let acts = [];
  for (let i = 0; i < 6; i++) acts = applyEvent(rules, { type: 'ramp-exit' }, 10 + i);
  check('rules: 6 huruf HARBOR = multiball', acts.some((a) => a.action === 'multiball') && rules.harborIndex === 0, JSON.stringify(acts));
}
{
  const rules = createRules(0);
  armSkillShot(rules, 0.95);
  applyEvent(rules, { type: 'lane', letter: 'L' }, 10);
  check('rules: skill shot penuh = +5000', rules.score === 5000, `score=${rules.score}`);
  const rules2 = createRules(0);
  armSkillShot(rules2, 0.7);
  applyEvent(rules2, { type: 'lane', letter: 'L' }, 10);
  check('rules: skill shot sedang = +2500', rules2.score === 2500, `score=${rules2.score}`);
}
{
  const rules = createRules(0);
  rules.score = 29900;
  const acts = applyEvent(rules, { type: 'bumper' }, 10);
  check('rules: lewati 30.000 = extra ball', acts.some((a) => a.action === 'extra-ball') && rules.ballsLeft === 4, `ballsLeft=${rules.ballsLeft}`);
}
{
  const rules = createRules(0);
  const r1 = nudge(rules, 10);
  const r2 = nudge(rules, 10.2);
  check('rules: nudge kedua dalam cooldown ditolak', r2 === 'cooldown', r2);
  const r3 = nudge(rules, 11.0);
  const r4 = nudge(rules, 12.0);
  check('rules: 3 nudge cepat = TILT', r4 === 'tilt' && rules.tiltUntil > 12.0, `${r1}/${r3}/${r4}`);
}
{
  const rules = createRules(0);
  rules.score = 5000;
  rules.lanesLit = { L: true, U: false, M: true };
  rules.targetsLit = [true, false, false];
  rules.harborIndex = 2;
  rules.multiplier = 2;
  const { bonus, gameOver } = drainBall(rules, 10);
  check('rules: bonus drain = 1000x2 lane + 500x1 target + 250x2 huruf + 1000x2 mult', bonus === 2000 + 500 + 500 + 2000, `bonus=${bonus}`);
  check('rules: drain pertama bukan game over', gameOver === false && rules.ballsLeft === 2, `ballsLeft=${rules.ballsLeft}`);
  drainBall(rules, 11);
  const last = drainBall(rules, 12);
  check('rules: drain ketiga = game over', last.gameOver === true, `gameOver=${last.gameOver}`);
}

console.log(`\n${pass} pass, ${fail} fail`);
process.exit(fail ? 1 : 0);

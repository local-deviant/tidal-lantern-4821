// The table's rules: what every hit is worth, the letters and modes, the
// bonus tally and the ball count. Scoring never lives in the physics: the
// physics reports events, this module prices them. All points go through
// addScore, so the multiplier and STORM MODE apply exactly once.

import { BUMPER, LANE, RAMP, RULES, SAUCER, SKILL_SHOT, SLING, TARGET } from './config.js';

export function createRules(hiScore) {
  return {
    score: 0,
    hiScore: hiScore || 0,
    ballsLeft: RULES.ballsPerGame, // balls still to play, including the one live now
    multiplier: 1,
    lanesLit: { L: false, U: false, M: false },
    targetsLit: [false, false, false],
    harborIndex: 0, // letters of HARBOR lit so far
    stormUntil: 0, // game time; 0 means STORM MODE is off
    extraBallAwarded: false,
    skillPending: 0, // 0 none, 1 mid, 2 full: the next lane hit cashes it in
    tiltUntil: 0,
    nudgeTimes: [], // recent nudge times, for the tilt window
    nudgeReadyAt: 0,
    messages: [], // { text, until } banners, newest first
    bonus: null, // the drain tally in progress, or null
  };
}

export function isStorm(rules, now) {
  return now < rules.stormUntil;
}

export function isTilted(rules, now) {
  return now < rules.tiltUntil;
}

/** Points after the multiplier and STORM MODE; returns what was added. */
export function addScore(rules, base, now) {
  let gained = base * rules.multiplier;
  if (isStorm(rules, now)) gained *= RULES.stormMultiplier;
  rules.score += gained;
  if (rules.score > rules.hiScore) rules.hiScore = rules.score;
  return gained;
}

export function banner(rules, text, now, seconds) {
  rules.messages.unshift({ text, until: now + (seconds || 1.6) });
  if (rules.messages.length > 3) rules.messages.length = 3;
}

export function pruneMessages(rules, now) {
  rules.messages = rules.messages.filter((m) => m.until > now);
}

/**
 * Price one physics event. Returns the actions the main loop must carry
 * out (spawning multiball balls, starting modes); the sound for the event
 * is the main loop's job, by event type.
 */
export function applyEvent(rules, ev, now) {
  const actions = [];
  switch (ev.type) {
    case 'bumper':
      addScore(rules, BUMPER.points, now);
      break;
    case 'sling':
      addScore(rules, SLING.points, now);
      break;
    case 'target': {
      if (rules.targetsLit[ev.id]) break;
      rules.targetsLit[ev.id] = true;
      addScore(rules, TARGET.points, now);
      if (rules.targetsLit.every(Boolean)) {
        rules.stormUntil = now + RULES.stormSeconds;
        banner(rules, 'STORM MODE! Skor x2 selama 20 detik', now, 2.2);
        actions.push({ action: 'storm' });
        // Targets reset so the mode can be earned again.
        rules.targetsLit = [false, false, false];
      }
      break;
    }
    case 'lane': {
      if (rules.lanesLit[ev.letter]) break;
      rules.lanesLit[ev.letter] = true;
      if (rules.skillPending === 2) {
        addScore(rules, SKILL_SHOT.full, now);
        banner(rules, 'SKILL SHOT! +5000', now, 2.0);
        actions.push({ action: 'skill-full' });
      } else if (rules.skillPending === 1) {
        addScore(rules, SKILL_SHOT.mid, now);
        banner(rules, 'SKILL SHOT! +2500', now, 2.0);
        actions.push({ action: 'skill-mid' });
      } else {
        addScore(rules, LANE.points, now);
      }
      rules.skillPending = 0;
      if (Object.values(rules.lanesLit).every(Boolean)) {
        if (rules.multiplier < RULES.maxMultiplier) {
          rules.multiplier += 1;
          banner(rules, `Multiplier naik ke x${rules.multiplier}!`, now, 2.0);
        } else {
          addScore(rules, 5000, now);
          banner(rules, 'L-U-M lengkap! Bonus +5000', now, 2.0);
        }
        rules.lanesLit = { L: false, U: false, M: false };
      }
      break;
    }
    case 'ramp-enter':
      addScore(rules, RAMP.points, now);
      break;
    case 'ramp-exit': {
      const letter = RULES.harborLetters[rules.harborIndex];
      rules.harborIndex += 1;
      banner(rules, `HARBOR: ${RULES.harborLetters.slice(0, rules.harborIndex).join('')} — huruf ${letter}!`, now, 1.8);
      if (rules.harborIndex >= RULES.harborLetters.length) {
        rules.harborIndex = 0;
        banner(rules, 'HARBOR lengkap! MULTIBALL!', now, 2.5);
        actions.push({ action: 'multiball' });
      }
      break;
    }
    case 'saucer-capture':
      addScore(rules, SAUCER.points, now);
      banner(rules, 'HARBOR LOCK +2500', now, 1.4);
      break;
    case 'saucer-release':
      break;
    default:
      break;
  }
  // The extra ball is awarded once, the moment the score crosses the line.
  if (!rules.extraBallAwarded && rules.score >= RULES.extraBallAt) {
    rules.extraBallAwarded = true;
    rules.ballsLeft += 1;
    banner(rules, 'EXTRA BALL!', now, 2.2);
    actions.push({ action: 'extra-ball' });
  }
  return actions;
}

/** Arm the skill shot from the plunger's power: 0..1. */
export function armSkillShot(rules, power) {
  if (power >= SKILL_SHOT.fullMin) rules.skillPending = 2;
  else if (power >= SKILL_SHOT.midMin) rules.skillPending = 1;
  else rules.skillPending = 0;
}

/**
 * Nudge: a sideways shove with a cooldown, and a tilt when abused.
 * Returns 'nudge', 'tilt' or 'cooldown'.
 */
export function nudge(rules, now) {
  if (now < rules.nudgeReadyAt) return 'cooldown';
  if (isTilted(rules, now)) return 'cooldown';
  rules.nudgeTimes = rules.nudgeTimes.filter((t) => now - t < RULES.tiltWindow);
  rules.nudgeTimes.push(now);
  rules.nudgeReadyAt = now + RULES.nudgeCooldown;
  if (rules.nudgeTimes.length >= RULES.tiltNudges) {
    rules.tiltUntil = now + RULES.tiltSeconds;
    rules.nudgeTimes = [];
    banner(rules, 'TILT! Flipper mati sebentar', now, 2.2);
    return 'tilt';
  }
  return 'nudge';
}

/**
 * The drain tally: bonus from what the ball lit, then the next ball or
 * the end of the game. Returns { bonus, gameOver }.
 */
export function drainBall(rules, now) {
  const litLanes = Object.values(rules.lanesLit).filter(Boolean).length;
  const litTargets = rules.targetsLit.filter(Boolean).length;
  const bonus =
    litLanes * 1000 + litTargets * 500 + rules.harborIndex * 250 + rules.multiplier * 1000;
  rules.bonus = { amount: bonus, shown: 0, until: now + 1.6 };
  addScore(rules, bonus, now);
  rules.ballsLeft -= 1;
  rules.lanesLit = { L: false, U: false, M: false };
  rules.targetsLit = [false, false, false];
  rules.harborIndex = 0;
  rules.multiplier = 1;
  rules.stormUntil = 0;
  rules.skillPending = 0;
  return { bonus, gameOver: rules.ballsLeft <= 0 };
}

// Every tuning number and colour in one place. The playfield is a fixed
// 860x1240 logical area; the renderer scales it to the window, so no rule
// below depends on the screen size. All art is drawn in code: no assets.

export const FIELD = { width: 860, height: 1240, scoreH: 118 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;
/** Physics substeps per fixed step, for fast balls near thin walls. */
export const SUBSTEPS = 2;

/** Down-table gravity, px/s^2: a real table's tilt, made a little heavier as video pinball does. */
export const GRAVITY = 1500;

export const BALL = { radius: 11, restitution: 0.32, maxSpeed: 2600 };

export const FLIPPER = {
  length: 96,
  radius: 13,
  restDeg: 32, // resting angle below horizontal, pointing down-in
  activeDeg: -32, // raised angle above horizontal
  upSpeed: 26, // rad/s while rising: the snap
  downSpeed: 9, // rad/s while falling back
  power: 1.0,
};

export const PLUNGER = {
  x: 788, // centre of the shooter lane (its walls are at 756 and 820)
  floorY: 1150, // the spring the ball rests on; ball centre sits here
  minPower: 420, // weakest launch still clears the lane
  maxPower: 2350, // full pull: skill-shot window
  chargeRate: 1.6, // power units per second, 0..1
};

export const BUMPER = { radius: 34, kick: 560, points: 100, cooldown: 0.09 };
export const SLING = { points: 50, kick: 300 };
export const TARGET = { radius: 17, points: 250 };
export const LANE = { radius: 15, points: 500 };
export const RAMP = { points: 1000, minEntrySpeed: 380 };
export const SAUCER = { radius: 24, points: 2500, holdTime: 0.85, kick: 640 };
export const SKILL_SHOT = { full: 5000, mid: 2500, fullMin: 0.92, midMin: 0.55 };

export const RULES = {
  ballsPerGame: 3,
  extraBallAt: 30000,
  stormSeconds: 20,
  stormMultiplier: 2,
  maxMultiplier: 5,
  harborLetters: ['H', 'A', 'R', 'B', 'O', 'R'],
  lanes: ['L', 'U', 'M'],
  nudgeCooldown: 1.0,
  nudgeImpulse: 190,
  tiltNudges: 3, // nudges inside the tilt window
  tiltWindow: 2.5, // must exceed 2x the cooldown, or three nudges can never tilt
  tiltSeconds: 2.5,
};

export const PALETTE = {
  backdrop: '#070b1a',
  playfield: '#0d1530',
  playfieldEdge: '#1b2a52',
  rail: '#2b3f7a',
  railGlow: '#4d7cff',
  lane: '#101a3d',
  text: '#eef3ff',
  muted: '#8b98c4',
  dim: '#5a6694',
  cyan: '#39d5ff',
  magenta: '#ff4fd8',
  orange: '#ffb02e',
  green: '#46f2a0',
  red: '#ff5470',
  yellow: '#ffe14d',
  ball: '#dfe6f2',
  flipper: '#ff5c8a',
  flipperEdge: '#ffd166',
  bumperCap: '#ff4fd8',
  wood: '#3a2a1c',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Where the best score is kept between visits (this browser only). */
export const BEST_KEY = 'lumen-harbor.best';

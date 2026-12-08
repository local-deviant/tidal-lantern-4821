// The table's geometry: every wall, arc, gate and interactive element, in
// logical coordinates (860x1240, score strip 0..118). Physics reads this
// data; it never invents positions of its own. Nothing here is copied from
// the kit starter: the starter is a falling-blocks game, this is a pinball
// table laid out from scratch.

// ---- Walls: plain segments the ball bounces off -----------------------
export const WALLS = [
  // Left outer wall, from the arch down to the bottom edge.
  { x1: 40, y1: 520, x2: 40, y2: 1240, rest: 0.35 },
  // Right outer wall, from the arch down to the bottom edge.
  { x1: 820, y1: 520, x2: 820, y2: 1240, rest: 0.35 },
  // Shooter-lane divider: the ball in the lane can only leave at the top.
  { x1: 756, y1: 520, x2: 756, y2: 1140, rest: 0.35 },
  // Left outlane divider, continued by the inlane guide to the flipper.
  { x1: 105, y1: 950, x2: 105, y2: 1105, rest: 0.35 },
  { x1: 105, y1: 1105, x2: 272, y2: 1126, rest: 0.35 },
  // Right outlane divider, continued by the inlane guide to the flipper.
  { x1: 700, y1: 950, x2: 700, y2: 1105, rest: 0.35 },
  { x1: 700, y1: 1105, x2: 588, y2: 1126, rest: 0.35 },
];

// ---- The top arch: a circle the ball stays inside ---------------------
export const ARCH = { cx: 430, cy: 520, r: 390 };

// ---- One-way gate at the top of the shooter lane -----------------------
// A ball rolling down the arch on the playfield side hits this gate and is
// sent left into play; a ball in the lane (below-right of the line) passes
// freely both ways, so a weak launch falls back onto the plunger.
export const LANE_GATE = { x1: 756, y1: 520, x2: 820, y2: 452 };
// A point known to be on the lane side of the gate, for the side test.
export const LANE_SIDE_POINT = { x: 790, y: 600 };

// ---- Slingshots: triangles above each flipper --------------------------
export const SLINGS = [
  { points: [[150, 960], [268, 1022], [150, 1086]], side: 'left' },
  { points: [[710, 960], [592, 1022], [710, 1086]], side: 'right' },
];

// ---- Pop bumpers ---------------------------------------------------------
export const BUMPERS = [
  { x: 290, y: 480, label: 'L' },
  { x: 430, y: 430, label: 'U' },
  { x: 570, y: 480, label: 'M' },
];

// ---- Standup targets: hit all three for STORM MODE ----------------------
export const TARGETS = [
  { x: 300, y: 640, id: 0 },
  { x: 430, y: 660, id: 1 },
  { x: 560, y: 640, id: 2 },
];

// ---- Rollover lanes under the arch: light L-U-M for a multiplier --------
export const LANES = [
  { x: 300, y: 300, letter: 'L' },
  { x: 430, y: 272, letter: 'U' },
  { x: 560, y: 300, letter: 'M' },
];

// ---- Ramps: the ball rides a bezier from mouth to exit ------------------
export const RAMPS = [
  {
    id: 'left',
    mouth: { x: 170, y: 830 },
    p1: { x: 108, y: 520 },
    p2: { x: 258, y: 298 },
    // Entry needs the ball moving up the left side, fast enough to climb.
    needVx: -9999, // any vx, as long as it is moving up fast
    needVy: -200,
  },
  {
    id: 'right',
    mouth: { x: 690, y: 830 },
    p1: { x: 752, y: 520 },
    p2: { x: 602, y: 298 },
    needVx: 9999,
    needVy: -200,
  },
];

// ---- The saucer: a slow ball is held, then kicked back out --------------
export const SAUCER = { x: 430, y: 800 };

// ---- Flippers ------------------------------------------------------------
export const FLIPPERS = [
  { side: 'left', pivot: { x: 320, y: 1135 } },
  { side: 'right', pivot: { x: 540, y: 1135 } },
];

// ---- Plunger ---------------------------------------------------------------
// The plunger's own numbers live in config.js (PLUNGER); geometry only
// names the lane the ball rests in. See physics.js for the spring floor.

// ---- Drain -----------------------------------------------------------------
export const DRAIN_Y = 1235;

/** A quadratic bezier point, for the ramp ride. */
export function bezierPoint(p0, p1, p2, t) {
  const u = 1 - t;
  return {
    x: u * u * p0.x + 2 * u * t * p1.x + t * t * p2.x,
    y: u * u * p0.y + 2 * u * t * p1.y + t * t * p2.y,
  };
}

/** A quadratic bezier tangent (unnormalised), for the ramp exit velocity. */
export function bezierTangent(p0, p1, p2, t) {
  return {
    x: 2 * (1 - t) * (p1.x - p0.x) + 2 * t * (p2.x - p1.x),
    y: 2 * (1 - t) * (p1.y - p0.y) + 2 * t * (p2.y - p1.y),
  };
}

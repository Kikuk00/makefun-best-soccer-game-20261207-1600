// Harbor Cup — tuning constants, pitch geometry and team identity.
// Every number the game balances on lives here so the other files stay logic.

const CFG = {
  // Canvas size (fixed internal resolution; CSS scales it to the window).
  W: 1280,
  H: 720,

  // The pitch: a 980 x 500 rectangle centred on the canvas.
  PITCH: { x: 150, y: 110, w: 980, h: 500 },
  // Goal mouth half-height (mouth is 140 tall) and how deep the net sits.
  GOAL_HALF: 70,
  GOAL_DEPTH: 30,
  // A shot must be below this height to count (the crossbar).
  CROSSBAR_Z: 30,

  // Match length in real seconds for a full 90 match minutes.
  MATCH_SECONDS: 120,
  // How long the GOAL! celebration lasts before the next kickoff.
  GOAL_CELEBRATION: 4.0,

  // Movement (pixels per second).
  PLAYER_RUN: 255,
  PLAYER_SPRINT: 380,
  AI_RUN: 238,
  GK_DIVE: 430,

  // Stamina: 0..100. Sprint drains, resting regens.
  STAMINA_MAX: 100,
  STAMINA_DRAIN: 34,
  STAMINA_REGEN: 20,
  STAMINA_MIN_SPRINT: 12,

  // Ball.
  BALL_R: 9,
  BALL_FRICTION: 1.15, // exponential damping per second while rolling
  BALL_STOP: 10, // below this speed the ball is treated as still
  BALL_GRAVITY: 620, // pulls height (z) back to the ground
  PASS_SPEED: 520,
  SHOT_BASE: 640,
  SHOT_POWER: 480,
  SHOT_RISE: 150, // extra upward speed at full power
  // A tackle steals the ball after a defender stays this close this long.
  TACKLE_RADIUS: 17,
  TACKLE_TIME: 0.38,
  // A loose ball is collected inside this radius (a pass receiver gets a bonus).
  COLLECT_RADIUS: 16,
  RECEIVER_RADIUS: 26,

  // Teams. Home (Ember Foxes) attacks the right-hand goal; away attacks left.
  TEAMS: [
    {
      name: 'EMBER FOXES',
      short: 'EMB',
      kit: '#e8491d', // shirt
      trim: '#ff9a3c', // shorts / trim
      gkKit: '#f2c200',
      dark: '#8f1d05',
      numbers: [1, 4, 5, 8, 9],
    },
    {
      name: 'AZURE TIDE',
      short: 'AZU',
      kit: '#1d6fe8',
      trim: '#7fc4ff',
      gkKit: '#8e44ad',
      dark: '#0a2f66',
      numbers: [1, 2, 3, 7, 10],
    },
  ],

  // Starting formation spots, as fractions of the pitch (home side; away mirrors).
  // Order: GK, DF, DF, MF, FW.
  FORMATION: [
    { fx: 0.03, fy: 0.50, role: 'GK' },
    { fx: 0.20, fy: 0.28, role: 'DF' },
    { fx: 0.20, fy: 0.72, role: 'DF' },
    { fx: 0.42, fy: 0.50, role: 'MF' },
    { fx: 0.60, fy: 0.50, role: 'FW' },
  ],

  // Crowd stand colours.
  CROWD_COLORS: ['#ffd166', '#ef476f', '#06d6a0', '#f8f9fa', '#118ab2', '#ff9f1c', '#c77dff', '#90be6d'],
};

/** Pitch helpers shared by every file. */
const PITCH_CX = CFG.PITCH.x + CFG.PITCH.w / 2;
const PITCH_CY = CFG.PITCH.y + CFG.PITCH.h / 2;
const GOAL_TOP = PITCH_CY - CFG.GOAL_HALF;
const GOAL_BOTTOM = PITCH_CY + CFG.GOAL_HALF;

/** Clamp a value into a range. */
function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

/** Distance between two points. */
function dist(ax, ay, bx, by) {
  const dx = bx - ax;
  const dy = by - ay;
  return Math.sqrt(dx * dx + dy * dy);
}

/** Small deterministic PRNG (mulberry32) so the crowd looks the same every load. */
function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

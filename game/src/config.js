// Solstice Derby — core stadium geometry, team kits, rosters, and match physics constants.

export const CANVAS = {
  width: 1280,
  height: 720,
};

export const HUD = {
  topBarHeight: 62,
  bottomBarHeight: 44,
};

// Pitch sits cleanly inside the 1280x720 frame with stadium stands above, below, and behind both goals.
export const PITCH = {
  left: 112,
  right: 1168,
  top: 126,
  bottom: 618,
  get width() {
    return this.right - this.left; // 1056
  },
  get height() {
    return this.bottom - this.top; // 492
  },
  get centerX() {
    return (this.left + this.right) / 2; // 640
  },
  get centerY() {
    return (this.top + this.bottom) / 2; // 372
  },
  stripeCount: 12,
  centerCircleRadius: 72,
  penaltyBoxWidth: 162,
  penaltyBoxHeight: 288,
  goalBoxWidth: 62,
  goalBoxHeight: 166,
  penaltySpotOffset: 114,
  cornerArcRadius: 18,
};

export const GOAL = {
  width: 44,          // net depth behind goal line
  mouthHeight: 148,   // distance between posts
  crossbarHeight: 46, // 2.5D vertical clearance for rising shots
  postRadius: 5,
  get top() {
    return PITCH.centerY - this.mouthHeight / 2; // 298
  },
  get bottom() {
    return PITCH.centerY + this.mouthHeight / 2; // 446
  },
};

export const MATCH_RULES = {
  durationSeconds: 120,      // 02:00 countdown clock
  fixedStep: 1 / 60,
  goalCelebrateSeconds: 2.8,
  kickoffFreezeSeconds: 0.45,
};

export const PHYSICS = {
  ballRadius: 8.5,
  ballGrassDrag: 0.985,
  ballAirDrag: 0.994,
  ballGravity: 580,
  ballBounce: 0.56,
  playerRadius: 15,
  playerWalkSpeed: 188,
  playerSprintSpeed: 272,
  playerDribbleFactor: 0.88,
  playerAccel: 14,
  staminaMax: 100,
  staminaSprintDrain: 27,
  staminaPressDrain: 22,
  staminaTackleCost: 16,
  staminaRecoverWalk: 15,
  staminaRecoverIdle: 24,
  passMinSpeed: 440,
  passMaxSpeed: 650,
  shotMinSpeed: 560,
  shotMaxSpeed: 880,
  shotMinLoft: 95,
  shotMaxLoft: 225,
  tackleRange: 44,
  tackleCooldown: 0.72,
};

export const TEAMS = {
  home: {
    id: 'home',
    name: 'SOLARIS',
    code: 'SOL',
    attackDir: 1, // attacks right goal
    primary: '#dc2638',
    secondary: '#f6c453',
    shorts: '#f8fafc',
    socks: '#b91c2c',
    gkJersey: '#f59e0b',
    gkTrim: '#1f2937',
    crowdColors: ['#e11d38', '#f6c453', '#fef2f2', '#9f1239'],
    roster: [
      { number: 1, name: 'KOVA', role: 'GK', skin: '#e8be9e', hair: '#2c1e16', homeX: 0.045, homeY: 0.5 },
      { number: 4, name: 'BRAM', role: 'DEF', skin: '#c68d65', hair: '#1d1917', homeX: 0.24, homeY: 0.5 },
      { number: 7, name: 'SORA', role: 'LWG', skin: '#f1ccb0', hair: '#3b2416', homeX: 0.37, homeY: 0.24 },
      { number: 10, name: 'TAVI', role: 'RWG', skin: '#9b6745', hair: '#161414', homeX: 0.37, homeY: 0.76 },
      { number: 9, name: 'VERA', role: 'FWD', skin: '#e0af8c', hair: '#231914', homeX: 0.455, homeY: 0.5 },
    ],
  },
  away: {
    id: 'away',
    name: 'COBALT',
    code: 'COB',
    attackDir: -1, // attacks left goal
    primary: '#1d5fe6',
    secondary: '#f1f5f9',
    shorts: '#0f2554',
    socks: '#1d4ed8',
    gkJersey: '#10b981',
    gkTrim: '#064e3b',
    crowdColors: ['#2563eb', '#e2e8f0', '#60a5fa', '#1e3a8a'],
    roster: [
      { number: 1, name: 'NILS', role: 'GK', skin: '#ecc6a8', hair: '#5a432a', homeX: 0.955, homeY: 0.5 },
      { number: 5, name: 'ORLO', role: 'DEF', skin: '#b9825c', hair: '#1f1c1a', homeX: 0.76, homeY: 0.5 },
      { number: 8, name: 'KAI', role: 'LWG', skin: '#f0cbb0', hair: '#1f1d24', homeX: 0.63, homeY: 0.24 },
      { number: 11, name: 'MIRA', role: 'RWG', skin: '#8d5d3d', hair: '#181414', homeX: 0.63, homeY: 0.76 },
      { number: 14, name: 'DANE', role: 'FWD', skin: '#d8a581', hair: '#45301f', homeX: 0.56, homeY: 0.5 },
    ],
  },
};

export const AD_BOARDS = [
  { text: 'SOLSTICE DERBY', bg: '#111b2e', fg: '#f6c453' },
  { text: 'TURF & BRASS', bg: '#991b27', fg: '#fff5dc' },
  { text: 'AURORA FLOODLIGHTS', bg: '#153a7a', fg: '#e2efff' },
  { text: 'VELVET PITCH CLUB', bg: '#132a24', fg: '#a7f3d0' },
  { text: 'GOLDEN HOUR CUP', bg: '#1f1930', fg: '#fde68a' },
];

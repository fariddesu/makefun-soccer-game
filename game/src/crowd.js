// Animated stadium stands, spectators in team colors, goal-line eruption waves, scarves, and confetti.

import { CANVAS, HUD, PITCH, TEAMS } from './config.js';

export function createCrowd(rng) {
  const spectators = [];

  // North terrace (between top scoreboard and north ad boards)
  for (let row = 0; row < 2; row += 1) {
    const y = HUD.topBarHeight + 13 + row * 17;
    for (let x = 84; x <= CANVAS.width - 84; x += 17) {
      const team = x < CANVAS.width * 0.54 ? 'home' : 'away';
      const palette = TEAMS[team].crowdColors;
      spectators.push({
        x: x + rng.range(-3, 3),
        y: y + rng.range(-1.5, 1.5),
        side: 'north',
        team,
        shirt: rng.pick(palette),
        skin: rng.pick(['#f0c9ad', '#dca47e', '#b67d58', '#8d5d3d']),
        scarf: rng.next() < 0.36 ? TEAMS[team].secondary : null,
        phase: rng.range(0, Math.PI * 2),
        jumpOffset: 0,
      });
    }
  }

  // South terrace (between south pitch apron and bottom tactical bar)
  for (let row = 0; row < 2; row += 1) {
    const y = PITCH.bottom + 24 + row * 17;
    for (let x = 84; x <= CANVAS.width - 84; x += 17) {
      const team = x < CANVAS.width * 0.5 ? 'home' : 'away';
      const palette = TEAMS[team].crowdColors;
      spectators.push({
        x: x + rng.range(-3, 3),
        y: y + rng.range(-1.5, 1.5),
        side: 'south',
        team,
        shirt: rng.pick(palette),
        skin: rng.pick(['#f0c9ad', '#dca47e', '#b67d58', '#8d5d3d']),
        scarf: rng.next() < 0.34 ? TEAMS[team].primary : null,
        phase: rng.range(0, Math.PI * 2),
        jumpOffset: 0,
      });
    }
  }

  // West end behind Solaris goal (home ultras)
  for (let col = 0; col < 2; col += 1) {
    const x = 22 + col * 18;
    for (let y = PITCH.top + 8; y <= PITCH.bottom - 8; y += 22) {
      if (y > 292 && y < 452 && col === 1) continue; // keep clear behind left net
      spectators.push({
        x: x + rng.range(-2, 2),
        y: y + rng.range(-3, 3),
        side: 'west',
        team: 'home',
        shirt: rng.pick(TEAMS.home.crowdColors),
        skin: rng.pick(['#f0c9ad', '#dca47e', '#b67d58', '#8d5d3d']),
        scarf: rng.next() < 0.5 ? TEAMS.home.secondary : null,
        phase: rng.range(0, Math.PI * 2),
        jumpOffset: 0,
      });
    }
  }

  // East end behind Cobalt goal (away ultras)
  for (let col = 0; col < 2; col += 1) {
    const x = CANVAS.width - 40 + col * 18;
    for (let y = PITCH.top + 8; y <= PITCH.bottom - 8; y += 22) {
      if (y > 292 && y < 452 && col === 0) continue; // keep clear behind right net
      spectators.push({
        x: x + rng.range(-2, 2),
        y: y + rng.range(-3, 3),
        side: 'east',
        team: 'away',
        shirt: rng.pick(TEAMS.away.crowdColors),
        skin: rng.pick(['#f0c9ad', '#dca47e', '#b67d58', '#8d5d3d']),
        scarf: rng.next() < 0.5 ? TEAMS.away.secondary : null,
        phase: rng.range(0, Math.PI * 2),
        jumpOffset: 0,
      });
    }
  }

  return {
    spectators,
    excitement: 0.15,
    celebratingTeam: null,
    celebrationTimer: 0,
    time: 0,
    confetti: [],
    flashes: [],
  };
}

export function triggerCrowdChance(crowd, intensity = 0.55) {
  crowd.excitement = Math.max(crowd.excitement, intensity);
}

export function triggerCrowdGoal(crowd, scoringTeam, rng) {
  crowd.excitement = 1.0;
  crowd.celebratingTeam = scoringTeam;
  crowd.celebrationTimer = 3.0;
  const palette = TEAMS[scoringTeam].crowdColors;
  const originX = scoringTeam === 'home' ? PITCH.right - 20 : PITCH.left + 20;

  // Confetti burst from the scoring end & north stand
  for (let i = 0; i < 68; i += 1) {
    const fromTop = i % 2 === 0;
    crowd.confetti.push({
      x: fromTop ? rng.range(180, CANVAS.width - 180) : originX + rng.range(-40, 40),
      y: fromTop ? HUD.topBarHeight + 18 : rng.range(240, 500),
      vx: rng.range(-120, 120),
      vy: fromTop ? rng.range(35, 115) : rng.range(-130, -30),
      size: rng.range(3.5, 6.5),
      color: rng.pick(palette),
      rot: rng.range(0, Math.PI * 2),
      vrot: rng.range(-9, 9),
      life: rng.range(1.6, 2.9),
      maxLife: 2.9,
    });
  }

  // Camera flashes sparkling in the terraces
  for (let i = 0; i < 20; i += 1) {
    const spec = rng.pick(crowd.spectators);
    crowd.flashes.push({
      x: spec.x,
      y: spec.y - 4,
      delay: rng.range(0, 1.3),
      life: 0.24,
    });
  }
}

export function updateCrowd(crowd, dt) {
  crowd.time += dt;
  if (crowd.celebrationTimer > 0) {
    crowd.celebrationTimer = Math.max(0, crowd.celebrationTimer - dt);
    if (crowd.celebrationTimer === 0) {
      crowd.celebratingTeam = null;
    }
  }
  const targetBase = crowd.celebrationTimer > 0 ? 1.0 : 0.14;
  crowd.excitement += (targetBase - crowd.excitement) * Math.min(1, dt * 1.9);

  for (const s of crowd.spectators) {
    const isTeamParty = crowd.celebratingTeam === s.team && crowd.celebrationTimer > 0;
    const waveFreq = isTeamParty ? 11.5 : 3.4 + crowd.excitement * 4.5;
    const waveAmp = isTeamParty ? 6.5 : 1.0 + crowd.excitement * 3.2;
    const wave = Math.sin(crowd.time * waveFreq + s.phase + s.x * 0.015);
    s.jumpOffset = Math.max(0, wave) * waveAmp;
  }

  for (let i = crowd.confetti.length - 1; i >= 0; i -= 1) {
    const c = crowd.confetti[i];
    c.x += c.vx * dt;
    c.y += c.vy * dt;
    c.vy += 88 * dt;
    c.vx *= 0.985;
    c.rot += c.vrot * dt;
    c.life -= dt;
    if (c.life <= 0) crowd.confetti.splice(i, 1);
  }

  for (let i = crowd.flashes.length - 1; i >= 0; i -= 1) {
    const f = crowd.flashes[i];
    if (f.delay > 0) {
      f.delay -= dt;
    } else {
      f.life -= dt;
      if (f.life <= 0) crowd.flashes.splice(i, 1);
    }
  }
}

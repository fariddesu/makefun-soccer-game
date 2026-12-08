// 5v5 squad management, stamina, dribbling control, pass targeting, and pressing tackles.

import { GOAL, PHYSICS, PITCH, TEAMS } from './config.js';
import { launchPass, launchRisingShot } from './ball.js';

export function createSquads() {
  const players = [];
  let nextId = 1;
  for (const teamKey of ['home', 'away']) {
    const team = TEAMS[teamKey];
    for (const member of team.roster) {
      const homeX = PITCH.left + member.homeX * PITCH.width;
      const homeY = PITCH.top + member.homeY * PITCH.height;
      players.push({
        id: nextId,
        team: teamKey,
        number: member.number,
        name: member.name,
        role: member.role,
        skin: member.skin,
        hair: member.hair,
        homeX,
        homeY,
        x: homeX,
        y: homeY,
        vx: 0,
        vy: 0,
        facing: team.attackDir > 0 ? 0 : Math.PI,
        stamina: PHYSICS.staminaMax,
        stridePhase: (nextId * 1.1) % (Math.PI * 2),
        tackleCooldown: 0,
        tackleTimer: 0,
        stunTimer: 0,
        kickCooldown: 0,
        diveTimer: 0,
        diveDirY: 0,
        aiDecisionTimer: 0,
        celebratePhase: 0,
      });
      nextId += 1;
    }
  }
  return players;
}

export function resetFormation(players, kickoffTeam = 'home') {
  for (const p of players) {
    p.x = p.homeX;
    p.y = p.homeY;
    p.vx = 0;
    p.vy = 0;
    p.facing = p.team === 'home' ? 0 : Math.PI;
    p.tackleCooldown = 0;
    p.tackleTimer = 0;
    p.stunTimer = 0;
    p.kickCooldown = 0;
    p.diveTimer = 0;
    p.diveDirY = 0;
    p.stamina = Math.min(PHYSICS.staminaMax, p.stamina + 35);
    if (p.role === 'FWD') {
      if (p.team === kickoffTeam) {
        p.x = PITCH.centerX + (p.team === 'home' ? -24 : 24);
        p.y = PITCH.centerY;
      } else {
        p.x = PITCH.centerX + (p.team === 'home' ? -92 : 92);
        p.y = PITCH.centerY;
      }
    }
  }
}

export function findBestPassTarget(passer, players, aimX, aimY) {
  const aimLen = Math.hypot(aimX, aimY);
  const nx = aimLen > 0.01 ? aimX / aimLen : Math.cos(passer.facing);
  const ny = aimLen > 0.01 ? aimY / aimLen : Math.sin(passer.facing);

  let best = null;
  let bestScore = -Infinity;
  for (const mate of players) {
    if (mate.team !== passer.team || mate.id === passer.id) continue;
    const dx = mate.x - passer.x;
    const dy = mate.y - passer.y;
    const dist = Math.hypot(dx, dy);
    if (dist < 42 || dist > 620) continue;

    const align = (dx * nx + dy * ny) / dist;
    if (align < 0.15) continue;

    const distScore = 1 - Math.abs(dist - 230) / 560;
    const roleBonus = mate.role === 'GK' ? -0.35 : 0.12;
    const score = align * 1.85 + distScore * 0.65 + roleBonus;
    if (score > bestScore) {
      bestScore = score;
      best = mate;
    }
  }
  return best;
}

export function selectNearestOutfield(players, team, x, y, excludeId = null) {
  let best = null;
  let bestDist = Infinity;
  for (const p of players) {
    if (p.team !== team || p.role === 'GK' || p.id === excludeId) continue;
    const d = Math.hypot(p.x - x, p.y - y);
    if (d < bestDist) {
      bestDist = d;
      best = p;
    }
  }
  return best;
}

export function movePlayer(player, dirX, dirY, sprinting, hasBall, dt, pressing = false) {
  player.tackleCooldown = Math.max(0, player.tackleCooldown - dt);
  player.tackleTimer = Math.max(0, player.tackleTimer - dt);
  player.stunTimer = Math.max(0, player.stunTimer - dt);
  player.kickCooldown = Math.max(0, player.kickCooldown - dt);
  player.diveTimer = Math.max(0, player.diveTimer - dt);

  if (player.stunTimer > 0) {
    player.vx *= Math.pow(0.84, dt * 60);
    player.vy *= Math.pow(0.84, dt * 60);
    player.x += player.vx * dt;
    player.y += player.vy * dt;
    clampPlayerToPitch(player);
    return;
  }

  if (player.diveTimer > 0) {
    player.vy = player.diveDirY * 320;
    player.vx *= 0.88;
    player.x += player.vx * dt;
    player.y += player.vy * dt;
    clampPlayerToPitch(player);
    return;
  }

  const mag = Math.hypot(dirX, dirY);
  const moving = mag > 0.05;
  const nx = moving ? dirX / mag : 0;
  const ny = moving ? dirY / mag : 0;

  const canSprint = (sprinting || pressing) && moving && player.stamina > 4;
  if (canSprint) {
    const drain = pressing ? PHYSICS.staminaPressDrain : PHYSICS.staminaSprintDrain;
    player.stamina = Math.max(0, player.stamina - drain * dt);
  } else {
    const recover = moving ? PHYSICS.staminaRecoverWalk : PHYSICS.staminaRecoverIdle;
    player.stamina = Math.min(PHYSICS.staminaMax, player.stamina + recover * dt);
  }

  const fatigueFactor = 0.72 + 0.28 * (player.stamina / PHYSICS.staminaMax);
  const baseSpeed = canSprint ? PHYSICS.playerSprintSpeed : PHYSICS.playerWalkSpeed;
  const roleBonus = player.role === 'FWD' || player.role === 'LWG' || player.role === 'RWG' ? 1.04 : 0.96;
  let targetSpeed = baseSpeed * fatigueFactor * roleBonus;
  if (hasBall) targetSpeed *= PHYSICS.playerDribbleFactor;
  if (player.tackleTimer > 0) targetSpeed *= 1.38;

  const targetVx = nx * targetSpeed;
  const targetVy = ny * targetSpeed;
  const blend = Math.min(1, dt * PHYSICS.playerAccel);
  player.vx += (targetVx - player.vx) * blend;
  player.vy += (targetVy - player.vy) * blend;

  player.x += player.vx * dt;
  player.y += player.vy * dt;

  const curSpeed = Math.hypot(player.vx, player.vy);
  if (curSpeed > 14) {
    player.facing = Math.atan2(player.vy, player.vx);
    player.stridePhase += curSpeed * dt * 0.065;
  }

  clampPlayerToPitch(player);
}

export function clampPlayerToPitch(player) {
  const pad = PHYSICS.playerRadius;
  if (player.role === 'GK') {
    const isHome = player.team === 'home';
    const minX = isHome ? PITCH.left + pad * 0.7 : PITCH.right - PITCH.penaltyBoxWidth * 0.55;
    const maxX = isHome ? PITCH.left + PITCH.penaltyBoxWidth * 0.55 : PITCH.right - pad * 0.7;
    player.x = Math.max(minX, Math.min(maxX, player.x));
    player.y = Math.max(GOAL.top - 48, Math.min(GOAL.bottom + 48, player.y));
    return;
  }
  player.x = Math.max(PITCH.left + pad, Math.min(PITCH.right - pad, player.x));
  player.y = Math.max(PITCH.top + pad, Math.min(PITCH.bottom - pad, player.y));
}

export function performTackle(player, ball, players, events) {
  if (player.tackleCooldown > 0 || player.stunTimer > 0) return false;
  player.tackleCooldown = PHYSICS.tackleCooldown;
  player.tackleTimer = 0.22;
  player.stamina = Math.max(0, player.stamina - PHYSICS.staminaTackleCost);

  const dx = ball.x - player.x;
  const dy = ball.y - player.y;
  const dist = Math.hypot(dx, dy);
  if (dist > 0.01) {
    player.facing = Math.atan2(dy, dx);
    player.vx = (dx / dist) * 320;
    player.vy = (dy / dist) * 320;
  }

  if (dist <= PHYSICS.tackleRange && ball.z < 20) {
    if (ball.ownerId !== null && ball.ownerId !== player.id) {
      const prevOwner = players.find((p) => p.id === ball.ownerId);
      if (prevOwner && prevOwner.team !== player.team) {
        prevOwner.stunTimer = 0.42;
        prevOwner.kickCooldown = 0.45;
      }
    }
    ball.ownerId = player.id;
    ball.lastTouchTeam = player.team;
    ball.lastTouchPlayer = player;
    ball.z = 0;
    ball.vz = 0;
    if (events) events.push({ type: 'tackle', team: player.team });
    return true;
  }
  return false;
}

export function executePass(passer, ball, players, aimX, aimY, throughCharge, stats, events) {
  const target = findBestPassTarget(passer, players, aimX, aimY);
  let dirX = aimX;
  let dirY = aimY;
  let speed = PHYSICS.passMinSpeed + (PHYSICS.passMaxSpeed - PHYSICS.passMinSpeed) * Math.min(1, throughCharge);

  if (target) {
    // Lead the pass cleanly into the teammate's stride
    const leadScale = 0.22 + throughCharge * 0.32;
    const leadX = target.x + target.vx * leadScale + (throughCharge > 0.35 ? TEAMS[passer.team].attackDir * 42 : 0);
    const leadY = target.y + target.vy * leadScale;
    dirX = leadX - passer.x;
    dirY = leadY - passer.y;
    const dist = Math.hypot(dirX, dirY);
    speed = Math.max(PHYSICS.passMinSpeed, Math.min(PHYSICS.passMaxSpeed, 300 + dist * 0.92 + throughCharge * 110));
  }

  passer.facing = Math.atan2(dirY, dirX);
  passer.kickCooldown = 0.32;
  launchPass(ball, passer, dirX, dirY, speed, target);
  if (stats) stats[passer.team].passes += 1;
  if (events) events.push({ type: 'pass', team: passer.team, targetId: target ? target.id : null });
  return target;
}

export function executeShot(shooter, ball, aimX, aimY, charge, stats, events) {
  const len = Math.hypot(aimX, aimY);
  let dirX = aimX;
  let dirY = aimY;
  if (len < 0.05) {
    const goalX = shooter.team === 'home' ? PITCH.right : PITCH.left;
    dirX = goalX - shooter.x;
    dirY = PITCH.centerY - shooter.y;
  }
  shooter.facing = Math.atan2(dirY, dirX);
  shooter.kickCooldown = 0.38;
  launchRisingShot(ball, shooter, dirX, dirY, charge);
  if (stats) stats[shooter.team].shots += 1;
  if (events) events.push({ type: 'shot', team: shooter.team, power: charge });
}

export function resolveBallControlAndCollisions(players, ball, events) {
  // Soft player-to-player separation so kits stay crisp and never stack
  for (let i = 0; i < players.length; i += 1) {
    for (let j = i + 1; j < players.length; j += 1) {
      const a = players[i];
      const b = players[j];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const dist = Math.hypot(dx, dy);
      const minDist = PHYSICS.playerRadius * 2.02;
      if (dist > 0.01 && dist < minDist) {
        const push = (minDist - dist) * 0.5;
        const nx = dx / dist;
        const ny = dy / dist;
        a.x -= nx * push;
        a.y -= ny * push;
        b.x += nx * push;
        b.y += ny * push;
      }
    }
  }

  // Free ball pickup or goalkeeper save
  if (ball.ownerId !== null) return;

  for (const p of players) {
    if (p.kickCooldown > 0 || p.stunTimer > 0) continue;
    const dist = Math.hypot(ball.x - p.x, ball.y - p.y);
    const reach = p.role === 'GK' ? PHYSICS.playerRadius + PHYSICS.ballRadius + (p.diveTimer > 0 ? 10 : 5) : PHYSICS.playerRadius + PHYSICS.ballRadius + 4;
    const maxHeight = p.role === 'GK' ? (p.diveTimer > 0 ? 36 : 28) : 20;

    if (dist <= reach && ball.z <= maxHeight) {
      const ballSpeed = Math.hypot(ball.vx, ball.vy);
      if (p.role === 'GK' && ballSpeed > 460 && ball.lastTouchTeam !== p.team) {
        // Dramatic parry!
        const deflectX = p.team === 'home' ? 1 : -1;
        const deflectY = ball.y < PITCH.centerY ? -0.65 : 0.65;
        ball.vx = deflectX * (260 + ballSpeed * 0.25);
        ball.vy = deflectY * 210;
        ball.vz = 95;
        ball.lastTouchTeam = p.team;
        ball.lastTouchPlayer = p;
        p.kickCooldown = 0.28;
        if (events) events.push({ type: 'save', team: p.team, keeper: p });
        return;
      }

      ball.ownerId = p.id;
      ball.lastTouchTeam = p.team;
      ball.lastTouchPlayer = p;
      ball.passTargetId = null;
      ball.passGlowTimer = 0;
      ball.shotType = 'none';
      if (events) events.push({ type: 'control', team: p.team, playerId: p.id });
      return;
    }
  }
}

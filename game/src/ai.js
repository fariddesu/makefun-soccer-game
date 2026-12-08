// Tactical 5v5 AI: passing triangles, wing runs, pressing traps, goalkeeper diving saves, and deterministic autopilot.

import { GOAL, PHYSICS, PITCH, TEAMS } from './config.js';
import { executePass, executeShot, movePlayer, performTackle, selectNearestOutfield } from './players.js';

export function updateGoalkeeperAI(gk, ball, players, dt, stats, events) {
  const isHome = gk.team === 'home';
  const goalLineX = isHome ? PITCH.left + 20 : PITCH.right - 20;
  const hasBall = ball.ownerId === gk.id;

  if (hasBall) {
    gk.aiDecisionTimer -= dt;
    if (gk.aiDecisionTimer <= 0) {
      // Distribute cleanly to a wide or forward teammate
      const aimX = isHome ? 1 : -1;
      const aimY = gk.y > PITCH.centerY ? -0.45 : 0.45;
      executePass(gk, ball, players, aimX, aimY, 0.45, stats, events);
      gk.aiDecisionTimer = 0.45;
    }
    movePlayer(gk, 0, 0, false, true, dt);
    return;
  }

  gk.aiDecisionTimer = 0.38;

  // Detect fast incoming shot toward this keeper's goal
  const movingTowardGoal = isHome ? ball.vx < -260 : ball.vx > 260;
  const nearBox = isHome ? ball.x < PITCH.left + PITCH.penaltyBoxWidth + 80 : ball.x > PITCH.right - PITCH.penaltyBoxWidth - 80;

  if (movingTowardGoal && nearBox && gk.diveTimer <= 0 && ball.ownerId === null) {
    const timeToLine = Math.abs((goalLineX - ball.x) / (ball.vx || 1));
    if (timeToLine > 0.04 && timeToLine < 0.55) {
      const predictedY = ball.y + ball.vy * timeToLine;
      if (predictedY > GOAL.top - 12 && predictedY < GOAL.bottom + 12 && Math.abs(predictedY - gk.y) > 16) {
        gk.diveTimer = 0.32;
        gk.diveDirY = Math.sign(predictedY - gk.y);
      }
    }
  }

  // Track angle between ball and center of goal
  const distToBallX = Math.abs(ball.x - goalLineX);
  const stepOut = Math.min(34, Math.max(0, 38 - distToBallX * 0.08));
  const targetX = isHome ? goalLineX + stepOut : goalLineX - stepOut;
  const clampedBallY = Math.max(GOAL.top + 16, Math.min(GOAL.bottom - 16, ball.y));
  const targetY = PITCH.centerY * 0.25 + clampedBallY * 0.75;

  const dx = targetX - gk.x;
  const dy = targetY - gk.y;
  const dist = Math.hypot(dx, dy);
  const sprint = dist > 28 && nearBox;
  movePlayer(gk, dist > 4 ? dx : 0, dist > 4 ? dy : 0, sprint, false, dt);
  gk.facing = Math.atan2(ball.y - gk.y, ball.x - gk.x);
}

export function updateTeammateAI(player, ball, players, controlledId, pressCallTimer, dt) {
  if (player.role === 'GK' || player.id === controlledId) return;

  const teamHasBall = ball.lastTouchTeam === player.team && ball.ownerId !== null
    ? players.find((p) => p.id === ball.ownerId)?.team === player.team
    : ball.ownerId === null && ball.passTargetId === player.id;

  // If this teammate is the target of a live pass, run straight onto the ball
  if (ball.ownerId === null && ball.passTargetId === player.id) {
    const dx = ball.x + ball.vx * 0.14 - player.x;
    const dy = ball.y + ball.vy * 0.14 - player.y;
    movePlayer(player, dx, dy, player.stamina > 25, false, dt);
    return;
  }

  // Teammate press call (C key): closest AI teammate closes down opponent carrier
  if (pressCallTimer > 0 && !teamHasBall) {
    const nearest = selectNearestOutfield(players, player.team, ball.x, ball.y, controlledId);
    if (nearest && nearest.id === player.id) {
      const dx = ball.x - player.x;
      const dy = ball.y - player.y;
      movePlayer(player, dx, dy, true, false, dt, true);
      return;
    }
  }

  // Dynamic tactical shape relative to ball position
  const ballProgress = (ball.x - PITCH.left) / PITCH.width; // 0..1
  let targetX = player.homeX;
  let targetY = player.homeY;

  if (teamHasBall) {
    if (player.role === 'FWD') {
      targetX = Math.min(PITCH.right - 76, Math.max(PITCH.centerX + 85, ball.x + 175));
      targetY = PITCH.centerY + (ball.y > PITCH.centerY ? -65 : 65);
    } else if (player.role === 'LWG') {
      targetX = Math.min(PITCH.right - 95, Math.max(PITCH.left + 260, ball.x + 125));
      targetY = PITCH.top + PITCH.height * 0.19;
    } else if (player.role === 'RWG') {
      targetX = Math.min(PITCH.right - 95, Math.max(PITCH.left + 260, ball.x + 125));
      targetY = PITCH.top + PITCH.height * 0.81;
    } else if (player.role === 'DEF') {
      targetX = PITCH.left + PITCH.width * (0.24 + ballProgress * 0.28);
      targetY = PITCH.centerY + (ball.y - PITCH.centerY) * 0.35;
    }
  } else {
    // Compact defensive block without over-chasing
    if (player.role === 'DEF') {
      targetX = Math.max(PITCH.left + 135, Math.min(PITCH.centerX - 35, ball.x - 115));
      targetY = PITCH.centerY + (ball.y - PITCH.centerY) * 0.45;
    } else if (player.role === 'LWG') {
      targetX = Math.max(PITCH.left + 190, ball.x - 45);
      targetY = PITCH.top + PITCH.height * 0.27;
    } else if (player.role === 'RWG') {
      targetX = Math.max(PITCH.left + 190, ball.x - 45);
      targetY = PITCH.top + PITCH.height * 0.73;
    } else if (player.role === 'FWD') {
      targetX = Math.max(PITCH.centerX - 60, ball.x + 65);
      targetY = PITCH.centerY + (ball.y > PITCH.centerY ? -45 : 45);
    }
  }

  const dx = targetX - player.x;
  const dy = targetY - player.y;
  const dist = Math.hypot(dx, dy);
  const shouldSprint = dist > 115 && player.stamina > 36;
  movePlayer(player, dist > 10 ? dx : 0, dist > 10 ? dy : 0, shouldSprint, false, dt);
}

export function updateOpponentAI(players, ball, dt, stats, events, rng) {
  const awayPlayers = players.filter((p) => p.team === 'away' && p.role !== 'GK');
  const owner = ball.ownerId !== null ? players.find((p) => p.id === ball.ownerId) : null;
  const awayHasBall = owner && owner.team === 'away';
  const chaser = selectNearestOutfield(players, 'away', ball.x, ball.y);

  for (const p of awayPlayers) {
    p.aiDecisionTimer = Math.max(0, p.aiDecisionTimer - dt);

    if (owner && owner.id === p.id) {
      // Attack left goal (PITCH.left)
      const goalX = PITCH.left;
      const goalY = PITCH.centerY + (p.y < PITCH.centerY ? 28 : -28);
      const distToGoal = Math.hypot(goalX - p.x, PITCH.centerY - p.y);

      // Shoot if in good scoring range
      if (distToGoal < 265 && p.aiDecisionTimer <= 0) {
        const charge = Math.min(0.92, 0.45 + rng.next() * 0.4);
        executeShot(p, ball, goalX - p.x, goalY - p.y, charge, stats, events);
        p.aiDecisionTimer = 0.65;
        continue;
      }

      // Check pressure from nearest Solaris defender
      const nearestHome = selectNearestOutfield(players, 'home', p.x, p.y);
      const pressureDist = nearestHome ? Math.hypot(nearestHome.x - p.x, nearestHome.y - p.y) : 999;

      if (pressureDist < 84 && p.aiDecisionTimer <= 0) {
        // Look for an open forward/wing pass to shape a passing move under press
        const mate = awayPlayers
          .filter((m) => m.id !== p.id && m.x < p.x + 55)
          .sort((a, b) => a.x - b.x)[0];
        if (mate) {
          executePass(p, ball, players, mate.x - p.x, mate.y - p.y, 0.35, stats, events);
          p.aiDecisionTimer = 0.55;
          continue;
        }
      }

      // Dribble diagonally toward attacking space
      const evadeY = nearestHome && pressureDist < 120 ? Math.sign(p.y - nearestHome.y) * 95 : (PITCH.centerY - p.y) * 0.25;
      const sprint = distToGoal > 180 && p.stamina > 32;
      movePlayer(p, -165, evadeY, sprint, true, dt);
      continue;
    }

    // Off-ball behavior
    if (!awayHasBall && chaser && chaser.id === p.id) {
      const dx = ball.x - p.x;
      const dy = ball.y - p.y;
      const dist = Math.hypot(dx, dy);
      if (dist < PHYSICS.tackleRange - 4 && owner && owner.team === 'home' && p.aiDecisionTimer <= 0) {
        performTackle(p, ball, players, events);
        p.aiDecisionTimer = 0.85;
      }
      movePlayer(p, dx, dy, dist > 35 && p.stamina > 24, false, dt, dist < 110);
      continue;
    }

    // Supportive shape for other Cobalt players
    const ballProgress = (PITCH.right - ball.x) / PITCH.width;
    let tx = p.homeX;
    let ty = p.homeY;
    if (awayHasBall) {
      if (p.role === 'FWD') {
        tx = Math.max(PITCH.left + 88, ball.x - 165);
        ty = PITCH.centerY + (ball.y > PITCH.centerY ? -62 : 62);
      } else if (p.role === 'LWG') {
        tx = Math.max(PITCH.left + 110, ball.x - 115);
        ty = PITCH.top + PITCH.height * 0.2;
      } else if (p.role === 'RWG') {
        tx = Math.max(PITCH.left + 110, ball.x - 115);
        ty = PITCH.top + PITCH.height * 0.8;
      } else if (p.role === 'DEF') {
        tx = PITCH.right - PITCH.width * (0.24 + ballProgress * 0.26);
        ty = PITCH.centerY + (ball.y - PITCH.centerY) * 0.35;
      }
    } else {
      if (p.role === 'DEF') {
        tx = Math.min(PITCH.right - 135, Math.max(PITCH.centerX + 35, ball.x + 118));
        ty = PITCH.centerY + (ball.y - PITCH.centerY) * 0.45;
      } else if (p.role === 'LWG') {
        tx = Math.min(PITCH.right - 185, ball.x + 55);
        ty = PITCH.top + PITCH.height * 0.26;
      } else if (p.role === 'RWG') {
        tx = Math.min(PITCH.right - 185, ball.x + 55);
        ty = PITCH.top + PITCH.height * 0.74;
      } else if (p.role === 'FWD') {
        tx = Math.min(PITCH.centerX + 75, ball.x - 50);
        ty = PITCH.centerY;
      }
    }
    const dx = tx - p.x;
    const dy = ty - p.y;
    const dist = Math.hypot(dx, dy);
    movePlayer(p, dist > 10 ? dx : 0, dist > 10 ? dy : 0, dist > 120 && p.stamina > 35, false, dt);
  }
}

// Deterministic autopilot used only by ?shot= preview staging so screenshots come from live physics.
export function computeAutopilotInput(match) {
  const active = match.getControlledPlayer();
  const ball = match.ball;
  const hasBall = ball.ownerId === active.id;
  const input = {
    moveX: 0,
    moveY: 0,
    sprint: false,
    aimX: 1,
    aimY: 0,
    shootReleased: false,
    shootCharge: 0,
    passPressed: false,
    tacklePressed: false,
    switchPressed: false,
    pressCall: false,
  };

  if (hasBall) {
    const distToGoal = Math.hypot(PITCH.right - active.x, PITCH.centerY - active.y);
    const goalTargetY = active.y < PITCH.centerY ? GOAL.bottom - 26 : GOAL.top + 26;
    input.aimX = PITCH.right - active.x;
    input.aimY = goalTargetY - active.y;
    if (distToGoal < 255) {
      input.shootReleased = true;
      input.shootCharge = 0.78;
    } else {
      const nearestOpp = selectNearestOutfield(match.players, 'away', active.x, active.y);
      const oppDist = nearestOpp ? Math.hypot(nearestOpp.x - active.x, nearestOpp.y - active.y) : 999;
      if (oppDist < 78 && active.x < PITCH.right - 220) {
        input.passPressed = true;
      } else {
        input.moveX = 1;
        input.moveY = (PITCH.centerY - active.y) * 0.004;
        input.sprint = active.stamina > 35;
      }
    }
  } else {
    const dx = ball.x - active.x;
    const dy = ball.y - active.y;
    input.moveX = dx;
    input.moveY = dy;
    input.sprint = Math.hypot(dx, dy) > 45 && active.stamina > 28;
    if (Math.hypot(dx, dy) < PHYSICS.tackleRange - 4) {
      input.tacklePressed = true;
    }
  }
  return input;
}

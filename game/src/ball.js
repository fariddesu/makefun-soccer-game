// 2.5D soccer ball physics: grass drag, rising vertical loft, spin curve, goalpost bounce, and net ripple.

import { GOAL, PHYSICS, PITCH } from './config.js';

export function createBall() {
  return {
    x: PITCH.centerX,
    y: PITCH.centerY,
    z: 0,
    vx: 0,
    vy: 0,
    vz: 0,
    spin: 0,
    rotation: 0,
    ownerId: null,
    lastTouchTeam: null,
    lastTouchPlayer: null,
    passTargetId: null,
    passGlowTimer: 0,
    shotType: 'none', // 'none' | 'pass' | 'shot'
    trail: [],
    netRipple: { left: 0, right: 0, y: PITCH.centerY },
  };
}

export function resetBallToCenter(ball) {
  ball.x = PITCH.centerX;
  ball.y = PITCH.centerY;
  ball.z = 0;
  ball.vx = 0;
  ball.vy = 0;
  ball.vz = 0;
  ball.spin = 0;
  ball.ownerId = null;
  ball.passTargetId = null;
  ball.passGlowTimer = 0;
  ball.shotType = 'none';
  ball.trail.length = 0;
}

export function launchPass(ball, passer, dirX, dirY, speed, targetPlayer = null) {
  const len = Math.hypot(dirX, dirY) || 1;
  const nx = dirX / len;
  const ny = dirY / len;
  ball.ownerId = null;
  ball.x = passer.x + nx * (PHYSICS.playerRadius + PHYSICS.ballRadius + 2);
  ball.y = passer.y + ny * (PHYSICS.playerRadius + PHYSICS.ballRadius + 2);
  ball.z = 2;
  ball.vx = nx * speed;
  ball.vy = ny * speed;
  ball.vz = 34; // low grass-skimming zip
  ball.spin = 0;
  ball.lastTouchTeam = passer.team;
  ball.lastTouchPlayer = passer;
  ball.passTargetId = targetPlayer ? targetPlayer.id : null;
  ball.passGlowTimer = targetPlayer ? 0.95 : 0;
  ball.shotType = 'pass';
}

export function launchRisingShot(ball, shooter, dirX, dirY, charge) {
  const len = Math.hypot(dirX, dirY) || 1;
  const nx = dirX / len;
  const ny = dirY / len;
  const clamped = Math.max(0.1, Math.min(1, charge));
  const staminaScale = 0.8 + 0.2 * (shooter.stamina / PHYSICS.staminaMax);
  const speed = (PHYSICS.shotMinSpeed + (PHYSICS.shotMaxSpeed - PHYSICS.shotMinSpeed) * clamped) * staminaScale;
  const loft = PHYSICS.shotMinLoft + (PHYSICS.shotMaxLoft - PHYSICS.shotMinLoft) * clamped;

  ball.ownerId = null;
  ball.x = shooter.x + nx * (PHYSICS.playerRadius + PHYSICS.ballRadius + 3);
  ball.y = shooter.y + ny * (PHYSICS.playerRadius + PHYSICS.ballRadius + 3);
  ball.z = 4;
  ball.vx = nx * speed;
  ball.vy = ny * speed;
  ball.vz = loft;
  // Subtle natural bend toward the center of the goal mouth
  const goalCenterY = PITCH.centerY;
  const bendSign = shooter.y > goalCenterY ? -1 : 1;
  ball.spin = bendSign * (0.4 + clamped * 0.9);
  ball.lastTouchTeam = shooter.team;
  ball.lastTouchPlayer = shooter;
  ball.passTargetId = null;
  ball.passGlowTimer = 0;
  ball.shotType = 'shot';
  ball.trail.length = 0;
}

export function updateBall(ball, players, dt, events) {
  ball.netRipple.left = Math.max(0, ball.netRipple.left - dt * 1.45);
  ball.netRipple.right = Math.max(0, ball.netRipple.right - dt * 1.45);
  ball.passGlowTimer = Math.max(0, ball.passGlowTimer - dt);

  if (ball.ownerId !== null) {
    const owner = players.find((p) => p.id === ball.ownerId);
    if (owner) {
      const lead = PHYSICS.playerRadius + PHYSICS.ballRadius + 2;
      const targetX = owner.x + Math.cos(owner.facing) * lead;
      const targetY = owner.y + Math.sin(owner.facing) * lead;
      ball.x += (targetX - ball.x) * Math.min(1, dt * 26);
      ball.y += (targetY - ball.y) * Math.min(1, dt * 26);
      ball.z = Math.max(0, ball.z - dt * 60);
      ball.vx = owner.vx;
      ball.vy = owner.vy;
      ball.vz = 0;
      ball.rotation += Math.hypot(owner.vx, owner.vy) * dt * 0.08;
      ball.shotType = 'none';
      if (ball.trail.length > 0) ball.trail.shift();
      return null;
    }
    ball.ownerId = null;
  }

  // Record kinetic ribbon trail when traveling fast or rising
  const speed = Math.hypot(ball.vx, ball.vy);
  if (speed > 180 || ball.z > 6) {
    ball.trail.push({
      x: ball.x,
      y: ball.y,
      z: ball.z,
      type: ball.shotType,
      alpha: 1,
    });
    if (ball.trail.length > 16) ball.trail.shift();
  } else if (ball.trail.length > 0) {
    ball.trail.shift();
  }
  for (let i = 0; i < ball.trail.length; i += 1) {
    ball.trail[i].alpha = (i + 1) / ball.trail.length;
  }

  // Apply gentle Magnus curve in flight
  if (Math.abs(ball.spin) > 0.01 && speed > 90) {
    const perpX = -ball.vy / speed;
    const perpY = ball.vx / speed;
    const curveAccel = ball.spin * 68;
    ball.vx += perpX * curveAccel * dt;
    ball.vy += perpY * curveAccel * dt;
    ball.spin *= Math.pow(0.45, dt);
  }

  // Integrate 2.5D position
  ball.x += ball.vx * dt;
  ball.y += ball.vy * dt;
  ball.z += ball.vz * dt;

  // Vertical gravity & ground bounce (also handles falling crossings below z=0)
  if (ball.z > 0 || ball.vz !== 0) {
    ball.vz -= PHYSICS.ballGravity * dt;
    if (ball.z <= 0) {
      ball.z = 0;
      if (Math.abs(ball.vz) > 48) {
        ball.vz = -ball.vz * PHYSICS.ballBounce;
        ball.vx *= 0.92;
        ball.vy *= 0.92;
      } else {
        ball.vz = 0;
      }
    }
  } else if (ball.z < 0) {
    ball.z = 0;
    ball.vz = 0;
  }

  // Horizontal drag
  const drag = ball.z > 1 ? PHYSICS.ballAirDrag : PHYSICS.ballGrassDrag;
  const frameDrag = Math.pow(drag, dt * 60);
  ball.vx *= frameDrag;
  ball.vy *= frameDrag;
  ball.rotation += speed * dt * 0.095;

  if (speed < 10 && ball.z === 0) {
    ball.vx = 0;
    ball.vy = 0;
    ball.shotType = 'none';
  }

  // Check goalposts first (4 circular posts)
  const posts = [
    { x: PITCH.left, y: GOAL.top },
    { x: PITCH.left, y: GOAL.bottom },
    { x: PITCH.right, y: GOAL.top },
    { x: PITCH.right, y: GOAL.bottom },
  ];
  for (const post of posts) {
    const dx = ball.x - post.x;
    const dy = ball.y - post.y;
    const dist = Math.hypot(dx, dy);
    const minDist = PHYSICS.ballRadius + GOAL.postRadius;
    if (dist > 0 && dist < minDist && ball.z <= GOAL.crossbarHeight + 6) {
      const nx = dx / dist;
      const ny = dy / dist;
      ball.x = post.x + nx * minDist;
      ball.y = post.y + ny * minDist;
      const dot = ball.vx * nx + ball.vy * ny;
      if (dot < 0) {
        ball.vx = (ball.vx - 2 * dot * nx) * 0.78;
        ball.vy = (ball.vy - 2 * dot * ny) * 0.78;
        if (events) events.push({ type: 'post' });
      }
    }
  }

  // Sidelines (top / bottom cushion bounce to keep fast arcade-tactical flow)
  if (ball.y - PHYSICS.ballRadius < PITCH.top) {
    ball.y = PITCH.top + PHYSICS.ballRadius;
    ball.vy = Math.abs(ball.vy) * 0.72;
  } else if (ball.y + PHYSICS.ballRadius > PITCH.bottom) {
    ball.y = PITCH.bottom - PHYSICS.ballRadius;
    ball.vy = -Math.abs(ball.vy) * 0.72;
  }

  const inMouthY = ball.y > GOAL.top + GOAL.postRadius && ball.y < GOAL.bottom - GOAL.postRadius;

  // Left goal line (scored by AWAY / Cobalt)
  if (ball.x - PHYSICS.ballRadius < PITCH.left) {
    if (inMouthY && ball.z <= GOAL.crossbarHeight) {
      // Ball crosses goal line into left net
      if (ball.x < PITCH.left - GOAL.width + PHYSICS.ballRadius) {
        ball.x = PITCH.left - GOAL.width + PHYSICS.ballRadius;
        ball.vx = Math.abs(ball.vx) * 0.16;
        ball.vy *= 0.45;
      }
      if (ball.y < GOAL.top + PHYSICS.ballRadius) {
        ball.y = GOAL.top + PHYSICS.ballRadius;
        ball.vy = Math.abs(ball.vy) * 0.3;
      }
      if (ball.y > GOAL.bottom - PHYSICS.ballRadius) {
        ball.y = GOAL.bottom - PHYSICS.ballRadius;
        ball.vy = -Math.abs(ball.vy) * 0.3;
      }
      if (ball.x + PHYSICS.ballRadius * 0.4 < PITCH.left) {
        ball.netRipple.left = 1;
        ball.netRipple.y = ball.y;
        return { scoredBy: 'away' };
      }
    } else if (inMouthY && ball.z <= GOAL.crossbarHeight + 9 && ball.vx < 0) {
      // Crossbar clang!
      ball.x = PITCH.left + PHYSICS.ballRadius;
      ball.vx = Math.abs(ball.vx) * 0.62;
      ball.vz = Math.abs(ball.vz) * 0.5 + 80;
      if (events) events.push({ type: 'post' });
    } else {
      ball.x = PITCH.left + PHYSICS.ballRadius;
      ball.vx = Math.abs(ball.vx) * 0.72;
    }
  }

  // Right goal line (scored by HOME / Solaris)
  if (ball.x + PHYSICS.ballRadius > PITCH.right) {
    if (inMouthY && ball.z <= GOAL.crossbarHeight) {
      if (ball.x > PITCH.right + GOAL.width - PHYSICS.ballRadius) {
        ball.x = PITCH.right + GOAL.width - PHYSICS.ballRadius;
        ball.vx = -Math.abs(ball.vx) * 0.16;
        ball.vy *= 0.45;
      }
      if (ball.y < GOAL.top + PHYSICS.ballRadius) {
        ball.y = GOAL.top + PHYSICS.ballRadius;
        ball.vy = Math.abs(ball.vy) * 0.3;
      }
      if (ball.y > GOAL.bottom - PHYSICS.ballRadius) {
        ball.y = GOAL.bottom - PHYSICS.ballRadius;
        ball.vy = -Math.abs(ball.vy) * 0.3;
      }
      if (ball.x - PHYSICS.ballRadius * 0.4 > PITCH.right) {
        ball.netRipple.right = 1;
        ball.netRipple.y = ball.y;
        return { scoredBy: 'home' };
      }
    } else if (inMouthY && ball.z <= GOAL.crossbarHeight + 9 && ball.vx > 0) {
      // Crossbar clang!
      ball.x = PITCH.right - PHYSICS.ballRadius;
      ball.vx = -Math.abs(ball.vx) * 0.62;
      ball.vz = Math.abs(ball.vz) * 0.5 + 80;
      if (events) events.push({ type: 'post' });
    } else {
      ball.x = PITCH.right - PHYSICS.ballRadius;
      ball.vx = -Math.abs(ball.vx) * 0.72;
    }
  }

  return null;
}

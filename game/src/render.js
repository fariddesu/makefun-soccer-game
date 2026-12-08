// Golden-hour stadium renderer: mowed pitch, marked areas, 3D goals & rippling nets, crowd, kits, 2.5D ball, HUD.

import { AD_BOARDS, CANVAS, GOAL, HUD, PHYSICS, PITCH, TEAMS } from './config.js';
import { formatClock, PHASE } from './match.js';

// Interactive canvas hit rects updated on every draw for mouse clicks
export const UI_REGIONS = {
  kickoffBtn: { x: 0, y: 0, w: 0, h: 0, active: false },
  playAgainBtn: { x: 0, y: 0, w: 0, h: 0, active: false },
  muteBtn: { x: 1126, y: 15, w: 64, h: 32, active: true },
  helpBtn: { x: 1198, y: 15, w: 68, h: 32, active: true },
};

function drawRoundedRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

export function renderStadium(ctx, match) {
  UI_REGIONS.kickoffBtn.active = false;
  UI_REGIONS.playAgainBtn.active = false;

  // 1. Stadium apron & warm floodlit concrete surround
  drawStadiumSurround(ctx, match);

  // 2. Animated terraces & spectators
  drawCrowdAndStands(ctx, match.crowd);

  // 3. Mowed emerald turf & crisp pitch markings
  drawPitchAndMarkings(ctx, match.matchTime);

  // 4. Diegetic pass-target glint & active player rim-light ring (on the grass, beneath players)
  drawDiegeticTurfIndicators(ctx, match);

  // 5. Rear goal frames (behind players near line) + players sorted by Y for crisp overlap
  const sortedPlayers = [...match.players].sort((a, b) => a.y - b.y);
  for (const player of sortedPlayers) {
    drawPlayer(ctx, player, match);
  }

  // 6. 2.5D Soccer ball with separated ground shadow, speed ribbon, and pentagon panels
  drawBall(ctx, match.ball);

  // 7. 3D Goals with rippling diamond nets & metallic posts (drawn cleanly over ball inside net)
  drawGoal(ctx, 'left', match.ball.netRipple);
  drawGoal(ctx, 'right', match.ball.netRipple);

  // 8. Corner flags fluttering & warm golden-hour floodlight beams
  drawCornerFlags(ctx, match.matchTime);
  drawFloodlightGlow(ctx, match.crowd.excitement);

  // 9. Crowd confetti & camera flashes
  drawCelebrationParticles(ctx, match.crowd);

  // 10. Broadcast top scoreboard & bottom tactical strip
  drawScoreboardHUD(ctx, match);
  drawBottomTacticalBar(ctx, match);

  // 11. Phase banners / non-obstructing result card
  if (match.phase === PHASE.KICKOFF) {
    drawKickoffPrompt(ctx);
  } else if (match.phase === PHASE.GOAL && match.lastGoalInfo) {
    drawGoalBanner(ctx, match.lastGoalInfo, match.bannerFlash);
  } else if (match.phase === PHASE.FULLTIME) {
    drawFullTimeCard(ctx, match);
  }
}

function drawStadiumSurround(ctx, match) {
  const grad = ctx.createLinearGradient(0, HUD.topBarHeight, 0, CANVAS.height - HUD.bottomBarHeight);
  grad.addColorStop(0, '#121b2b');
  grad.addColorStop(0.5, '#192638');
  grad.addColorStop(1, '#101827');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, CANVAS.width, CANVAS.height);

  // Subtle stadium track & apron around the grass
  ctx.fillStyle = '#1b3629';
  drawRoundedRect(ctx, PITCH.left - 54, PITCH.top - 18, PITCH.width + 108, PITCH.height + 36, 14);
  ctx.fill();

  // North & south perimeter advertising boards
  const boardCount = AD_BOARDS.length;
  const boardW = PITCH.width / boardCount;
  for (let i = 0; i < boardCount; i += 1) {
    const b = AD_BOARDS[i];
    const bx = PITCH.left + i * boardW;
    // North board
    ctx.fillStyle = b.bg;
    ctx.fillRect(bx + 2, PITCH.top - 17, boardW - 4, 13);
    ctx.fillStyle = b.fg;
    ctx.font = '700 9px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(b.text, bx + boardW / 2, PITCH.top - 10.5);

    // Subtle shimmer border during goal excitement
    if (match.crowd.excitement > 0.65) {
      ctx.strokeStyle = 'rgba(246, 196, 83, 0.55)';
      ctx.lineWidth = 1;
      ctx.strokeRect(bx + 2.5, PITCH.top - 16.5, boardW - 5, 12);
    }
  }
}

function drawCrowdAndStands(ctx, crowd) {
  // Tiered concrete steps for north, south, west, east stands
  ctx.fillStyle = '#0e1624';
  ctx.fillRect(0, HUD.topBarHeight, CANVAS.width, 44);
  ctx.fillRect(0, PITCH.bottom + 14, CANVAS.width, CANVAS.height - HUD.bottomBarHeight - (PITCH.bottom + 14));
  ctx.fillRect(0, HUD.topBarHeight + 42, 54, PITCH.height + 34);
  ctx.fillRect(CANVAS.width - 54, HUD.topBarHeight + 42, 54, PITCH.height + 34);

  // Subtle tier lines
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.06)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(54, HUD.topBarHeight + 22);
  ctx.lineTo(CANVAS.width - 54, HUD.topBarHeight + 22);
  ctx.moveTo(54, PITCH.bottom + 34);
  ctx.lineTo(CANVAS.width - 54, PITCH.bottom + 34);
  ctx.stroke();

  // Draw spectators
  for (const s of crowd.spectators) {
    const sy = s.y - s.jumpOffset;
    // Shoulders / kit
    ctx.fillStyle = s.shirt;
    ctx.beginPath();
    ctx.ellipse(s.x, sy + 4, 6.2, 4.4, 0, 0, Math.PI * 2);
    ctx.fill();
    // Head
    ctx.fillStyle = s.skin;
    ctx.beginPath();
    ctx.arc(s.x, sy - 1.5, 3.6, 0, Math.PI * 2);
    ctx.fill();
    // Waving scarf when excited or celebrating
    if (s.scarf && (s.jumpOffset > 2.2 || crowd.celebratingTeam === s.team)) {
      const wave = Math.sin(crowd.time * 14 + s.phase) * 5;
      ctx.strokeStyle = s.scarf;
      ctx.lineWidth = 2.4;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(s.x - 5, sy - 5);
      ctx.quadraticCurveTo(s.x + wave * 0.5, sy - 11, s.x + 5, sy - 6);
      ctx.stroke();
    }
  }
}

function drawPitchAndMarkings(ctx) {
  // Alternating rich mowed turf bands
  const stripeW = PITCH.width / PITCH.stripeCount;
  for (let i = 0; i < PITCH.stripeCount; i += 1) {
    ctx.fillStyle = i % 2 === 0 ? '#1f7a44' : '#25894d';
    ctx.fillRect(PITCH.left + i * stripeW, PITCH.top, stripeW + 0.5, PITCH.height);
  }

  // Subtle radial golden-hour sheen across center pitch
  const sheen = ctx.createRadialGradient(PITCH.centerX, PITCH.centerY - 40, 60, PITCH.centerX, PITCH.centerY, 640);
  sheen.addColorStop(0, 'rgba(255, 232, 168, 0.11)');
  sheen.addColorStop(0.65, 'rgba(255, 224, 150, 0.02)');
  sheen.addColorStop(1, 'rgba(5, 20, 12, 0.22)');
  ctx.fillStyle = sheen;
  ctx.fillRect(PITCH.left, PITCH.top, PITCH.width, PITCH.height);

  // Subtle floor shadow inside both goal mouths (drawn beneath players and ball for high ball contrast)
  ctx.fillStyle = 'rgba(8, 28, 17, 0.42)';
  ctx.fillRect(PITCH.left - GOAL.width, GOAL.top, GOAL.width, GOAL.mouthHeight);
  ctx.fillRect(PITCH.right, GOAL.top, GOAL.width, GOAL.mouthHeight);

  // Crisp chalk markings
  ctx.save();
  ctx.strokeStyle = 'rgba(244, 250, 246, 0.9)';
  ctx.fillStyle = 'rgba(244, 250, 246, 0.92)';
  ctx.lineWidth = 2.6;

  // Outer touchlines & goal lines
  ctx.strokeRect(PITCH.left, PITCH.top, PITCH.width, PITCH.height);

  // Halfway line
  ctx.beginPath();
  ctx.moveTo(PITCH.centerX, PITCH.top);
  ctx.lineTo(PITCH.centerX, PITCH.bottom);
  ctx.stroke();

  // Center circle & spot
  ctx.beginPath();
  ctx.arc(PITCH.centerX, PITCH.centerY, PITCH.centerCircleRadius, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(PITCH.centerX, PITCH.centerY, 4.5, 0, Math.PI * 2);
  ctx.fill();

  // Left penalty box, 6-yard goal area, penalty spot, and penalty arc
  const penTop = PITCH.centerY - PITCH.penaltyBoxHeight / 2;
  const boxTop = PITCH.centerY - PITCH.goalBoxHeight / 2;
  ctx.strokeRect(PITCH.left, penTop, PITCH.penaltyBoxWidth, PITCH.penaltyBoxHeight);
  ctx.strokeRect(PITCH.left, boxTop, PITCH.goalBoxWidth, PITCH.goalBoxHeight);
  ctx.beginPath();
  ctx.arc(PITCH.left + PITCH.penaltySpotOffset, PITCH.centerY, 3.6, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(PITCH.left + PITCH.penaltySpotOffset, PITCH.centerY, 64, -0.73, 0.73);
  ctx.stroke();

  // Right penalty box, 6-yard goal area, penalty spot, and penalty arc
  ctx.strokeRect(PITCH.right - PITCH.penaltyBoxWidth, penTop, PITCH.penaltyBoxWidth, PITCH.penaltyBoxHeight);
  ctx.strokeRect(PITCH.right - PITCH.goalBoxWidth, boxTop, PITCH.goalBoxWidth, PITCH.goalBoxHeight);
  ctx.beginPath();
  ctx.arc(PITCH.right - PITCH.penaltySpotOffset, PITCH.centerY, 3.6, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(PITCH.right - PITCH.penaltySpotOffset, PITCH.centerY, 64, Math.PI - 0.73, Math.PI + 0.73);
  ctx.stroke();

  // Four corner arcs
  const cr = PITCH.cornerArcRadius;
  ctx.beginPath();
  ctx.arc(PITCH.left, PITCH.top, cr, 0, Math.PI / 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(PITCH.right, PITCH.top, cr, Math.PI / 2, Math.PI);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(PITCH.right, PITCH.bottom, cr, Math.PI, Math.PI * 1.5);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(PITCH.left, PITCH.bottom, cr, Math.PI * 1.5, Math.PI * 2);
  ctx.stroke();

  ctx.restore();
}

function drawDiegeticTurfIndicators(ctx, match) {
  const active = match.getControlledPlayer();
  if (!active || match.phase === PHASE.FULLTIME) return;

  // Soft diegetic golden rim-light ring beneath the active Solaris player (never a dashed debug box)
  const pulse = 0.85 + Math.sin(match.matchTime * 6) * 0.15;
  ctx.save();
  const glow = ctx.createRadialGradient(active.x, active.y + 6, 12, active.x, active.y + 6, 38);
  glow.addColorStop(0, 'rgba(246, 196, 83, 0.38)');
  glow.addColorStop(0.7, 'rgba(246, 196, 83, 0.14)');
  glow.addColorStop(1, 'rgba(246, 196, 83, 0)');
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(active.x, active.y + 6, 38, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = `rgba(246, 196, 83, ${0.94 * pulse})`;
  ctx.lineWidth = 3.2;
  ctx.beginPath();
  ctx.ellipse(active.x, active.y + 8, 27, 19, 0, 0, Math.PI * 2);
  ctx.stroke();

  // Subtle directional glint chevron pointing in aim/facing direction
  const fx = active.x + Math.cos(active.facing) * 33;
  const fy = active.y + 7 + Math.sin(active.facing) * 24;
  ctx.fillStyle = '#fde68a';
  ctx.beginPath();
  ctx.arc(fx, fy, 4, 0, Math.PI * 2);
  ctx.fill();

  // Diegetic curved shot-charge arc around active player when charging a rising shot
  if (match.shootChargePreview > 0.04) {
    const startA = active.facing - 0.95;
    const endA = startA + 1.9 * match.shootChargePreview;
    ctx.strokeStyle = match.shootChargePreview > 0.72 ? '#fb7185' : '#fbbf24';
    ctx.lineWidth = 5.5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(active.x, active.y + 4, 36, startA, endA);
    ctx.stroke();
  }

  // Soft golden boot glint beneath intended pass receiver
  const receiverId = match.ball.passTargetId || match.passTargetPreviewId;
  if (receiverId) {
    const mate = match.players.find((p) => p.id === receiverId);
    if (mate && mate.id !== active.id) {
      ctx.strokeStyle = 'rgba(254, 240, 138, 0.78)';
      ctx.lineWidth = 2.8;
      ctx.beginPath();
      ctx.ellipse(mate.x, mate.y + 8, 25, 17, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
  }

  ctx.restore();
}

function drawPlayer(ctx, p, match) {
  const team = TEAMS[p.team];
  const isGK = p.role === 'GK';
  const speed = Math.hypot(p.vx, p.vy);
  const stride = speed > 16 ? Math.sin(p.stridePhase) * 4.5 : 0;
  const celebrateHop = (match.phase === PHASE.GOAL && match.lastGoalInfo?.team === p.team)
    || (match.phase === PHASE.FULLTIME && match.score[p.team] > match.score[p.team === 'home' ? 'away' : 'home'])
    ? Math.abs(Math.sin(p.celebratePhase)) * 7
    : 0;

  ctx.save();
  ctx.translate(p.x, p.y - celebrateHop);

  // Stronger, larger ground contact shadow for crisp figure-ground contrast at thumbnail size
  ctx.fillStyle = 'rgba(4, 18, 10, 0.56)';
  ctx.beginPath();
  ctx.ellipse(0, 14 + celebrateHop, 20, 10.5, 0, 0, Math.PI * 2);
  ctx.fill();

  // Dive tilt for goalkeeper saves
  if (p.diveTimer > 0) {
    ctx.rotate(p.diveDirY * (p.team === 'home' ? 0.58 : -0.58));
  }

  // Scaled ~1.42x player sprite geometry so both teams read boldly at thumbnail size
  // Animated legs & boots
  ctx.fillStyle = '#0f172a';
  ctx.beginPath();
  ctx.ellipse(-7, 11.5 + stride * 0.65, 5, 3.3, 0, 0, Math.PI * 2);
  ctx.ellipse(7, 11.5 - stride * 0.65, 5, 3.3, 0, 0, Math.PI * 2);
  ctx.fill();

  // Shorts
  ctx.fillStyle = isGK ? team.gkTrim : team.shorts;
  ctx.beginPath();
  ctx.ellipse(0, 6.5, 14.8, 8.6, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(8, 13, 24, 0.75)';
  ctx.lineWidth = 1.4;
  ctx.stroke();

  // Jersey torso (~42% larger)
  const jerseyColor = isGK ? team.gkJersey : team.primary;
  ctx.fillStyle = jerseyColor;
  ctx.beginPath();
  ctx.ellipse(0, -1.5, 19.2, 14.4, 0, 0, Math.PI * 2);
  ctx.fill();

  // Kit accents so teams read unmistakably even at tiny thumbnail size
  if (!isGK) {
    ctx.save();
    ctx.beginPath();
    ctx.ellipse(0, -1.5, 18.6, 13.8, 0, 0, Math.PI * 2);
    ctx.clip();
    if (p.team === 'home') {
      // Solaris bold gold diagonal sash
      ctx.strokeStyle = team.secondary;
      ctx.lineWidth = 4.6;
      ctx.beginPath();
      ctx.moveTo(-12, -10);
      ctx.lineTo(12, 8);
      ctx.stroke();
    } else {
      // Cobalt crisp vertical white stripes
      ctx.fillStyle = team.secondary;
      ctx.fillRect(-9.2, -14, 4.6, 26);
      ctx.fillRect(4.2, -14, 4.6, 26);
    }
    ctx.restore();
  } else {
    // Goalkeeper padded gloves visible on sides
    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = '#0b1220';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(-18.5, 0, 5.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(18.5, 0, 5.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }

  // Bold high-contrast dark jersey outline (golden rim for active player)
  ctx.strokeStyle = p.id === match.controlledId ? '#fde68a' : '#080e1a';
  ctx.lineWidth = p.id === match.controlledId ? 3.2 : 2.5;
  ctx.beginPath();
  ctx.ellipse(0, -1.5, 19.2, 14.4, 0, 0, Math.PI * 2);
  ctx.stroke();

  // Head & hair shifted slightly toward facing angle
  const hx = Math.cos(p.facing) * 4.5;
  const hy = -9.5 + Math.sin(p.facing) * 2.6;
  ctx.fillStyle = p.skin;
  ctx.strokeStyle = '#0b1220';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(hx, hy, 8.6, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = p.hair;
  ctx.beginPath();
  ctx.arc(hx - Math.cos(p.facing) * 1.6, hy - 1.8, 7.2, Math.PI * 0.92, Math.PI * 2.08);
  ctx.fill();

  // Larger high-contrast jersey number with crisp halo/stroke for readability
  ctx.font = '900 12.5px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineWidth = 3.2;
  ctx.strokeStyle = p.team === 'away' && !isGK ? 'rgba(255, 255, 255, 0.92)' : 'rgba(8, 13, 24, 0.92)';
  ctx.strokeText(String(p.number), 0, 4.5);
  ctx.fillStyle = p.team === 'away' && !isGK ? '#0b1220' : '#ffffff';
  ctx.fillText(String(p.number), 0, 4.5);

  // Compact diegetic stamina bar under active player or fatigued players
  if (p.id === match.controlledId || p.stamina < 68) {
    const bw = 30;
    const bh = 4.2;
    const ratio = p.stamina / PHYSICS.staminaMax;
    ctx.fillStyle = 'rgba(7, 12, 22, 0.84)';
    ctx.fillRect(-bw / 2, 21 + celebrateHop, bw, bh);
    ctx.fillStyle = ratio > 0.45 ? '#34d399' : ratio > 0.22 ? '#fbbf24' : '#f43f5e';
    ctx.fillRect(-bw / 2, 21 + celebrateHop, bw * ratio, bh);
  }

  // Active player subtle floating name badge (never cluttered)
  if (p.id === match.controlledId && match.phase !== PHASE.FULLTIME) {
    ctx.fillStyle = 'rgba(11, 18, 32, 0.88)';
    drawRoundedRect(ctx, -26, -37, 52, 16, 8);
    ctx.fill();
    ctx.strokeStyle = 'rgba(246, 196, 83, 0.72)';
    ctx.lineWidth = 1.2;
    ctx.stroke();
    ctx.fillStyle = '#fde68a';
    ctx.font = '800 11px system-ui, sans-serif';
    ctx.fillText(p.name, 0, -28.8);
  }

  ctx.restore();
}

function drawBall(ctx, ball) {
  // 1. Thick, high-contrast kinetic ribbon for passes and rising shots
  if (ball.trail.length > 1) {
    for (let i = 1; i < ball.trail.length; i += 1) {
      const prev = ball.trail[i - 1];
      const cur = ball.trail[i];
      const pyPrev = prev.y - Math.max(0, prev.z) * 0.95;
      const pyCur = cur.y - Math.max(0, cur.z) * 0.95;
      ctx.lineCap = 'round';
      if (cur.type === 'shot') {
        // Outer golden-amber aura for strong contrast against emerald turf at thumbnail size
        ctx.strokeStyle = `rgba(245, 158, 11, ${cur.alpha * 0.62})`;
        ctx.lineWidth = 17 * cur.alpha;
        ctx.beginPath();
        ctx.moveTo(prev.x, pyPrev);
        ctx.lineTo(cur.x, pyCur);
        ctx.stroke();

        // Crisp sunlit core ribbon
        ctx.strokeStyle = `rgba(254, 249, 195, ${cur.alpha * 0.95})`;
        ctx.lineWidth = 8.5 * cur.alpha;
        ctx.beginPath();
        ctx.moveTo(prev.x, pyPrev);
        ctx.lineTo(cur.x, pyCur);
        ctx.stroke();
      } else {
        ctx.strokeStyle = `rgba(241, 245, 249, ${cur.alpha * 0.55})`;
        ctx.lineWidth = 8.5 * cur.alpha;
        ctx.beginPath();
        ctx.moveTo(prev.x, pyPrev);
        ctx.lineTo(cur.x, pyCur);
        ctx.stroke();
      }
    }
  }

  // 2. Ground contact shadow — clearly separates below the ball as height z rises!
  const zHeight = Math.max(0, ball.z);
  const shadowScale = Math.max(0.56, 1 - zHeight * 0.008);
  const shadowAlpha = Math.max(0.28, 0.62 - zHeight * 0.005);
  ctx.fillStyle = `rgba(4, 18, 10, ${shadowAlpha})`;
  ctx.beginPath();
  ctx.ellipse(ball.x + zHeight * 0.28, ball.y + 8 + zHeight * 0.22, 13.8 * shadowScale, 7.6 * shadowScale, 0, 0, Math.PI * 2);
  ctx.fill();

  // 3. Elevated 2.5D soccer ball (~35% larger for unmistakable readability at thumbnail size)
  const liftY = ball.y - zHeight * 0.95;
  const radius = Math.max(4, PHYSICS.ballRadius * 1.35 * (1 + zHeight * 0.014));
  const inNet = ball.x < PITCH.left || ball.x > PITCH.right;

  ctx.save();
  ctx.translate(ball.x, liftY);

  // Bright contrast halo behind the ball — extra vivid when nestled in a goal net or on kickoff spot
  const haloR = radius + (inNet ? 8 : 5.5);
  const haloGrad = ctx.createRadialGradient(0, 0, radius * 0.8, 0, 0, haloR);
  if (inNet) {
    haloGrad.addColorStop(0, 'rgba(254, 240, 138, 0.92)');
    haloGrad.addColorStop(0.55, 'rgba(250, 204, 21, 0.48)');
    haloGrad.addColorStop(1, 'rgba(250, 204, 21, 0)');
  } else {
    haloGrad.addColorStop(0, 'rgba(255, 255, 255, 0.55)');
    haloGrad.addColorStop(0.6, 'rgba(254, 243, 199, 0.22)');
    haloGrad.addColorStop(1, 'rgba(255, 255, 255, 0)');
  }
  ctx.fillStyle = haloGrad;
  ctx.beginPath();
  ctx.arc(0, 0, haloR, 0, Math.PI * 2);
  ctx.fill();

  // Crisp bright outer rim around net ball so it pops against the mesh
  if (inNet) {
    ctx.strokeStyle = '#fde047';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.arc(0, 0, radius + 3.2, 0, Math.PI * 2);
    ctx.stroke();
  }

  // White leather sphere with subtle shading
  const ballGrad = ctx.createRadialGradient(-radius * 0.3, -radius * 0.35, 1, 0, 0, radius);
  ballGrad.addColorStop(0, '#ffffff');
  ballGrad.addColorStop(0.74, '#f1f5f9');
  ballGrad.addColorStop(1, '#cbd5e1');
  ctx.fillStyle = ballGrad;
  ctx.beginPath();
  ctx.arc(0, 0, radius, 0, Math.PI * 2);
  ctx.fill();

  // Rotating charcoal pentagon panels for unmistakable readability at speed
  ctx.save();
  ctx.beginPath();
  ctx.arc(0, 0, radius - 0.5, 0, Math.PI * 2);
  ctx.clip();
  ctx.rotate(ball.rotation);
  ctx.fillStyle = '#0f172a';
  const rInner = radius * 0.38;
  ctx.beginPath();
  for (let i = 0; i < 5; i += 1) {
    const a = (i * Math.PI * 2) / 5;
    const px = Math.cos(a) * rInner;
    const py = Math.sin(a) * rInner;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fill();
  for (let i = 0; i < 5; i += 1) {
    const a = (i * Math.PI * 2) / 5 + 0.32;
    ctx.beginPath();
    ctx.arc(Math.cos(a) * radius * 0.92, Math.sin(a) * radius * 0.92, radius * 0.35, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  // High-contrast crisp dark rim outline
  ctx.strokeStyle = '#050a14';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.arc(0, 0, radius, 0, Math.PI * 2);
  ctx.stroke();

  // Warm golden glint when rising on a shot
  if (zHeight > 8 && ball.shotType === 'shot') {
    ctx.strokeStyle = 'rgba(254, 240, 138, 0.95)';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.arc(0, 0, radius + 3.2, -2.5, -0.5);
    ctx.stroke();
  }

  ctx.restore();
}

function drawGoal(ctx, side, ripple) {
  const isLeft = side === 'left';
  const lineX = isLeft ? PITCH.left : PITCH.right;
  const backX = isLeft ? PITCH.left - GOAL.width : PITCH.right + GOAL.width;
  const topY = GOAL.top;
  const botY = GOAL.bottom;
  const rAmp = (isLeft ? ripple.left : ripple.right) * 11;
  const rCenterY = ripple.y;

  ctx.save();

  // Rippling diamond mesh net (drawn cleanly over ball without darkening the white panels)
  ctx.strokeStyle = 'rgba(241, 248, 255, 0.46)';
  ctx.lineWidth = 1.1;
  const cols = 5;
  const rows = 10;

  for (let c = 0; c <= cols; c += 1) {
    const t = c / cols;
    const baseX = lineX + (backX - lineX) * t;
    ctx.beginPath();
    for (let r = 0; r <= rows; r += 1) {
      const y = topY + (GOAL.mouthHeight * r) / rows;
      const distFactor = Math.exp(-Math.pow((y - rCenterY) / 42, 2));
      const bulge = rAmp * t * distFactor * (isLeft ? -1 : 1);
      if (r === 0) ctx.moveTo(baseX + bulge, y);
      else ctx.lineTo(baseX + bulge, y);
    }
    ctx.stroke();
  }
  for (let r = 0; r <= rows; r += 1) {
    const y = topY + (GOAL.mouthHeight * r) / rows;
    const distFactor = Math.exp(-Math.pow((y - rCenterY) / 42, 2));
    const bulge = rAmp * distFactor * (isLeft ? -1 : 1);
    ctx.beginPath();
    ctx.moveTo(lineX, y);
    ctx.quadraticCurveTo((lineX + backX) / 2 + bulge, y, backX + bulge, y);
    ctx.stroke();
  }

  // Rear stanchions & roof frame
  ctx.strokeStyle = 'rgba(226, 232, 240, 0.82)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(lineX, topY);
  ctx.lineTo(backX, topY + 4);
  ctx.lineTo(backX, botY - 4);
  ctx.lineTo(lineX, botY);
  ctx.stroke();

  // Crisp bright white crossbar & front goalposts
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 5;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(lineX, topY);
  ctx.lineTo(lineX, botY);
  ctx.stroke();

  // Post caps
  ctx.fillStyle = '#ffffff';
  ctx.strokeStyle = '#1e293b';
  ctx.lineWidth = 1.5;
  for (const py of [topY, botY]) {
    ctx.beginPath();
    ctx.arc(lineX, py, GOAL.postRadius, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }

  ctx.restore();
}

function drawCornerFlags(ctx, time) {
  const corners = [
    { x: PITCH.left, y: PITCH.top, color: TEAMS.home.secondary },
    { x: PITCH.left, y: PITCH.bottom, color: TEAMS.home.secondary },
    { x: PITCH.right, y: PITCH.top, color: TEAMS.away.secondary },
    { x: PITCH.right, y: PITCH.bottom, color: TEAMS.away.secondary },
  ];
  for (const c of corners) {
    const flutter = Math.sin(time * 7 + c.x) * 3;
    ctx.strokeStyle = '#f8fafc';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(c.x, c.y);
    ctx.lineTo(c.x, c.y - 16);
    ctx.stroke();

    ctx.fillStyle = c.color;
    ctx.beginPath();
    ctx.moveTo(c.x, c.y - 16);
    ctx.lineTo(c.x + 11, c.y - 12 + flutter * 0.5);
    ctx.lineTo(c.x, c.y - 8);
    ctx.closePath();
    ctx.fill();
  }
}

function drawFloodlightGlow(ctx, excitement) {
  const towers = [
    { x: 32, y: HUD.topBarHeight + 18 },
    { x: CANVAS.width - 32, y: HUD.topBarHeight + 18 },
    { x: 32, y: CANVAS.height - HUD.bottomBarHeight - 16 },
    { x: CANVAS.width - 32, y: CANVAS.height - HUD.bottomBarHeight - 16 },
  ];
  const alpha = 0.08 + excitement * 0.06;
  for (const t of towers) {
    const g = ctx.createRadialGradient(t.x, t.y, 4, t.x, t.y, 260);
    g.addColorStop(0, `rgba(255, 240, 195, ${alpha})`);
    g.addColorStop(1, 'rgba(255, 240, 195, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, HUD.topBarHeight, CANVAS.width, CANVAS.height - HUD.topBarHeight - HUD.bottomBarHeight);
  }
}

function drawCelebrationParticles(ctx, crowd) {
  for (const c of crowd.confetti) {
    ctx.save();
    ctx.translate(c.x, c.y);
    ctx.rotate(c.rot);
    ctx.globalAlpha = Math.min(1, c.life / 0.8);
    ctx.fillStyle = c.color;
    ctx.fillRect(-c.size / 2, -c.size * 0.35, c.size, c.size * 0.7);
    ctx.restore();
  }

  for (const f of crowd.flashes) {
    if (f.delay > 0) continue;
    const alpha = Math.max(0, f.life / 0.24);
    ctx.fillStyle = `rgba(255, 255, 245, ${alpha * 0.9})`;
    ctx.beginPath();
    ctx.arc(f.x, f.y, 7 * alpha + 2, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawScoreboardHUD(ctx, match) {
  // Broadcast top header bar — bold, high-contrast typography >= 14px so it survives thumbnail size
  ctx.fillStyle = '#0b1220';
  ctx.fillRect(0, 0, CANVAS.width, HUD.topBarHeight);
  ctx.fillStyle = 'rgba(246, 196, 83, 0.45)';
  ctx.fillRect(0, HUD.topBarHeight - 2, CANVAS.width, 2);

  // Left brand title
  ctx.fillStyle = '#f6c453';
  ctx.font = '900 16px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText('SOLSTICE DERBY', 20, 24);
  ctx.fillStyle = '#94a3b8';
  ctx.font = '700 12px system-ui, sans-serif';
  ctx.fillText('5v5 GOLDEN-HOUR CUP', 20, 44);

  // Centered Scoreboard + Match Clock plate
  const plateW = 540;
  const plateX = (CANVAS.width - plateW) / 2;
  ctx.fillStyle = '#131f33';
  drawRoundedRect(ctx, plateX, 7, plateW, 48, 10);
  ctx.fill();
  ctx.strokeStyle = 'rgba(246, 196, 83, 0.38)';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  // Home team (SOLARIS) crest & label
  ctx.fillStyle = TEAMS.home.primary;
  drawRoundedRect(ctx, plateX + 10, 14, 128, 34, 7);
  ctx.fill();
  ctx.fillStyle = TEAMS.home.secondary;
  ctx.fillRect(plateX + 10, 14, 7, 34);
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 17px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('SOLARIS', plateX + 78, 31.5);

  // Bold score digits
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 30px system-ui, sans-serif';
  ctx.fillText(String(match.score.home), plateX + 168, 32);
  ctx.fillStyle = '#94a3b8';
  ctx.font = '800 22px system-ui, sans-serif';
  ctx.fillText('–', plateX + 196, 30);
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 30px system-ui, sans-serif';
  ctx.fillText(String(match.score.away), plateX + 224, 32);

  // Away team (COBALT) crest & label
  ctx.fillStyle = TEAMS.away.primary;
  drawRoundedRect(ctx, plateX + 254, 14, 124, 34, 7);
  ctx.fill();
  ctx.fillStyle = TEAMS.away.secondary;
  ctx.fillRect(plateX + 371, 14, 7, 34);
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 17px system-ui, sans-serif';
  ctx.fillText('COBALT', plateX + 312, 31.5);

  // Match Clock pill (bold 24px tabular digits)
  ctx.fillStyle = '#090f1b';
  drawRoundedRect(ctx, plateX + 390, 13, 140, 36, 7);
  ctx.fill();
  ctx.strokeStyle = match.clock <= 15 && match.phase === PHASE.PLAYING ? '#fb7185' : 'rgba(148, 163, 184, 0.35)';
  ctx.lineWidth = 1.4;
  ctx.stroke();

  const phaseText = match.phase === PHASE.KICKOFF
    ? 'KICKOFF'
    : match.phase === PHASE.GOAL
      ? 'GOAL!'
      : match.phase === PHASE.FULLTIME
        ? 'FT'
        : 'LIVE';
  const phaseColor = match.phase === PHASE.GOAL
    ? '#fbbf24'
    : match.phase === PHASE.FULLTIME
      ? '#34d399'
      : '#f6c453';

  ctx.fillStyle = phaseColor;
  ctx.font = '800 13px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(phaseText, plateX + 400, 31.5);

  ctx.fillStyle = '#ffffff';
  ctx.font = '900 23px ui-monospace, SFMono-Regular, Menlo, monospace';
  ctx.textAlign = 'right';
  ctx.fillText(formatClock(match.clock), plateX + 522, 32);

  // Top-right compact utility pills (Sound & Help)
  drawHudPill(ctx, UI_REGIONS.muteBtn, match.audioMuted ? 'SFX OFF' : 'SFX ON', '#cbd5e1');
  drawHudPill(ctx, UI_REGIONS.helpBtn, 'HELP (H)', '#f6c453');
}

function drawHudPill(ctx, rect, label, textColor) {
  ctx.fillStyle = 'rgba(255, 255, 255, 0.08)';
  drawRoundedRect(ctx, rect.x, rect.y, rect.w, rect.h, 8);
  ctx.fill();
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.35)';
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.fillStyle = textColor;
  ctx.font = '700 13px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, rect.x + rect.w / 2, rect.y + rect.h / 2 + 0.5);
}

function drawBottomTacticalBar(ctx, match) {
  const y = CANVAS.height - HUD.bottomBarHeight;
  ctx.fillStyle = '#0b1220';
  ctx.fillRect(0, y, CANVAS.width, HUD.bottomBarHeight);
  ctx.fillStyle = 'rgba(148, 163, 184, 0.24)';
  ctx.fillRect(0, y, CANVAS.width, 1);

  const active = match.getControlledPlayer();
  const staminaRatio = active ? active.stamina / PHYSICS.staminaMax : 1;

  // Active player badge + Stamina meter
  ctx.fillStyle = TEAMS.home.primary;
  drawRoundedRect(ctx, 18, y + 9, 30, 26, 6);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 14px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(String(active ? active.number : 9), 33, y + 22.5);

  ctx.fillStyle = '#f8fafc';
  ctx.font = '800 14px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(active ? active.name : 'VERA', 56, y + 22.5);

  // Stamina bar
  ctx.fillStyle = '#94a3b8';
  ctx.font = '700 13px system-ui, sans-serif';
  ctx.fillText('STAMINA', 120, y + 22.5);
  ctx.fillStyle = '#1e293b';
  drawRoundedRect(ctx, 192, y + 16, 128, 12, 6);
  ctx.fill();
  ctx.fillStyle = staminaRatio > 0.45 ? '#34d399' : staminaRatio > 0.22 ? '#fbbf24' : '#f43f5e';
  drawRoundedRect(ctx, 192, y + 16, Math.max(8, 128 * staminaRatio), 12, 6);
  ctx.fill();

  // Concise dimmed controls strip so main pitch & scoreboard dominate at thumbnail size
  ctx.fillStyle = '#9fb0c7';
  ctx.font = '600 13.5px system-ui, sans-serif';
  ctx.textAlign = 'right';
  ctx.fillText(
    'WASD/Arrows Move  ·  LMB/Space Shoot/Tackle  ·  RMB/E Pass  ·  Shift Sprint/Press  ·  Q Switch  ·  C Team Press  ·  R Restart',
    CANVAS.width - 20,
    y + 22.5,
  );
}

function drawKickoffPrompt(ctx) {
  // Slim diegetic ribbon placed on open upper-center turf — NEVER overlaps any player, ball, goal, or scoreboard!
  const w = 446;
  const h = 42;
  const x = (CANVAS.width - w) / 2;
  const y = PITCH.top + 20;

  UI_REGIONS.kickoffBtn = { x, y, w, h, active: true };

  ctx.fillStyle = 'rgba(11, 18, 32, 0.86)';
  drawRoundedRect(ctx, x, y, w, h, 22);
  ctx.fill();
  ctx.strokeStyle = 'rgba(246, 196, 83, 0.82)';
  ctx.lineWidth = 2;
  ctx.stroke();

  ctx.fillStyle = '#f6c453';
  ctx.font = '900 15px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('KICKOFF  ·  PRESS ANY KEY OR CLICK TO PLAY', CANVAS.width / 2, y + h / 2 + 0.5);
}

function drawGoalBanner(ctx, info, flash) {
  const team = TEAMS[info.team];
  const w = 390;
  const h = 58;
  const x = (CANVAS.width - w) / 2;
  const y = PITCH.top + 18;

  ctx.save();
  ctx.fillStyle = 'rgba(11, 18, 32, 0.92)';
  drawRoundedRect(ctx, x, y, w, h, 12);
  ctx.fill();
  ctx.strokeStyle = team.secondary;
  ctx.lineWidth = 2.5;
  ctx.stroke();

  ctx.fillStyle = team.primary;
  drawRoundedRect(ctx, x + 8, y + 8, 92, 42, 8);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 20px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('GOAL!', x + 54, y + 29.5);

  ctx.fillStyle = '#f8fafc';
  ctx.font = '800 17px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(`${team.name}  #${info.scorerNumber} ${info.scorerName}`, x + 114, y + 23);

  ctx.fillStyle = '#cbd5e1';
  ctx.font = '700 13.5px system-ui, sans-serif';
  ctx.fillText(`Scored with ${info.clockText} remaining`, x + 114, y + 43);
  if (flash > 0) {
    ctx.globalAlpha = Math.min(0.25, flash * 0.12);
    ctx.fillStyle = team.secondary;
    drawRoundedRect(ctx, x, y, w, h, 12);
    ctx.fill();
  }
  ctx.restore();
}

function drawFullTimeCard(ctx, match) {
  // Compact centered card inside the middle third — keeps BOTH goals, scoreboard, clock, ball, and crowd 100% visible!
  const cardW = 396;
  const cardH = 236;
  const cardX = (CANVAS.width - cardW) / 2;
  const cardY = PITCH.centerY - cardH / 2 + 4;

  ctx.save();
  ctx.fillStyle = 'rgba(10, 17, 30, 0.93)';
  drawRoundedRect(ctx, cardX, cardY, cardW, cardH, 16);
  ctx.fill();
  ctx.strokeStyle = 'rgba(246, 196, 83, 0.8)';
  ctx.lineWidth = 2.2;
  ctx.stroke();

  const homeWon = match.score.home > match.score.away;
  const awayWon = match.score.away > match.score.home;
  const headline = homeWon ? 'SOLARIS WIN!' : awayWon ? 'COBALT WIN' : 'FULL-TIME DRAW';
  const accent = homeWon ? '#f6c453' : awayWon ? '#60a5fa' : '#e2e8f0';

  ctx.fillStyle = '#94a3b8';
  ctx.font = '800 14px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('FULL TIME · SOLSTICE DERBY', CANVAS.width / 2, cardY + 26);

  ctx.fillStyle = accent;
  ctx.font = '900 28px system-ui, sans-serif';
  ctx.fillText(headline, CANVAS.width / 2, cardY + 58);

  // Final score line
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 32px system-ui, sans-serif';
  ctx.fillText(`SOL  ${match.score.home}  –  ${match.score.away}  COB`, CANVAS.width / 2, cardY + 100);

  // Compact match stats row
  const totalPoss = Math.max(0.01, match.stats.home.possessionTime + match.stats.away.possessionTime);
  const homePoss = Math.round((match.stats.home.possessionTime / totalPoss) * 100);
  const awayPoss = 100 - homePoss;

  ctx.fillStyle = 'rgba(255, 255, 255, 0.06)';
  drawRoundedRect(ctx, cardX + 20, cardY + 124, cardW - 40, 44, 8);
  ctx.fill();

  ctx.font = '700 13.5px system-ui, sans-serif';
  ctx.fillStyle = '#e2e8f0';
  ctx.fillText(
    `Shots ${match.stats.home.shots}–${match.stats.away.shots}   ·   Passes ${match.stats.home.passes}–${match.stats.away.passes}   ·   Poss ${homePoss}%–${awayPoss}%`,
    CANVAS.width / 2,
    cardY + 146,
  );

  // Prominent Play Again button
  const btnW = 200;
  const btnH = 42;
  const btnX = (CANVAS.width - btnW) / 2;
  const btnY = cardY + 180;
  UI_REGIONS.playAgainBtn = { x: btnX, y: btnY, w: btnW, h: btnH, active: true };

  ctx.fillStyle = '#f6c453';
  drawRoundedRect(ctx, btnX, btnY, btnW, btnH, 10);
  ctx.fill();
  ctx.fillStyle = '#0b1220';
  ctx.font = '900 16px system-ui, sans-serif';
  ctx.fillText('PLAY AGAIN', CANVAS.width / 2, btnY + btnH / 2 + 0.5);

  ctx.restore();
}

// Match state machine: kickoff, live play, goal celebration, full-time whistle, stats, and shot staging.

import { GOAL, MATCH_RULES, PHYSICS, PITCH } from './config.js';
import { createRng } from './random.js';
import { createBall, resetBallToCenter, updateBall } from './ball.js';
import {
  createSquads,
  executePass,
  executeShot,
  findBestPassTarget,
  movePlayer,
  performTackle,
  resetFormation,
  resolveBallControlAndCollisions,
  selectNearestOutfield,
} from './players.js';
import { computeAutopilotInput, updateGoalkeeperAI, updateOpponentAI, updateTeammateAI } from './ai.js';
import { createCrowd, triggerCrowdChance, triggerCrowdGoal, updateCrowd } from './crowd.js';

export const PHASE = {
  KICKOFF: 'KICKOFF',
  PLAYING: 'PLAYING',
  GOAL: 'GOAL',
  FULLTIME: 'FULLTIME',
};

export function formatClock(seconds) {
  const clamped = Math.max(0, Math.ceil(seconds));
  const mins = Math.floor(clamped / 60);
  const secs = clamped % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function createMatch(seed = 20261207) {
  const rng = createRng(seed);
  const players = createSquads();
  const ball = createBall();
  const crowd = createCrowd(rng);

  const match = {
    rng,
    players,
    ball,
    crowd,
    phase: PHASE.KICKOFF,
    clock: MATCH_RULES.durationSeconds,
    score: { home: 0, away: 0 },
    stats: {
      home: { shots: 0, passes: 0, possessionTime: 0 },
      away: { shots: 0, passes: 0, possessionTime: 0 },
    },
    controlledId: 5, // Solaris #9 VERA
    kickoffTeam: 'home',
    goalTimer: 0,
    lastGoalInfo: null,
    goalLog: [],
    pressCallTimer: 0,
    shootChargePreview: 0,
    passTargetPreviewId: null,
    bannerFlash: 0,
    matchTime: 0,
    events: [],
    audioMuted: false,

    getControlledPlayer() {
      return this.players.find((p) => p.id === this.controlledId) || this.players[4];
    },

    reset(newSeed = seed) {
      this.rng = createRng(newSeed);
      this.players = createSquads();
      this.ball = createBall();
      this.crowd = createCrowd(this.rng);
      this.phase = PHASE.KICKOFF;
      this.clock = MATCH_RULES.durationSeconds;
      this.score = { home: 0, away: 0 };
      this.stats = {
        home: { shots: 0, passes: 0, possessionTime: 0 },
        away: { shots: 0, passes: 0, possessionTime: 0 },
      };
      this.kickoffTeam = 'home';
      resetFormation(this.players, 'home');
      resetBallToCenter(this.ball);
      this.controlledId = this.players.find((p) => p.team === 'home' && p.role === 'FWD').id;
      this.goalTimer = 0;
      this.lastGoalInfo = null;
      this.goalLog = [];
      this.pressCallTimer = 0;
      this.shootChargePreview = 0;
      this.passTargetPreviewId = null;
      this.bannerFlash = 0;
      this.matchTime = 0;
      this.events = [];
    },

    startFromKickoff() {
      if (this.phase === PHASE.KICKOFF) {
        this.phase = PHASE.PLAYING;
        this.events.push({ type: 'whistle', kind: 'short' });
      }
    },

    step(dt, input) {
      this.events.length = 0;
      this.matchTime += dt;
      this.bannerFlash = Math.max(0, this.bannerFlash - dt);
      updateCrowd(this.crowd, dt);

      if (this.phase === PHASE.KICKOFF) {
        this.passTargetPreviewId = null;
        this.shootChargePreview = 0;
        if (input && (Math.abs(input.moveX) > 0.1 || Math.abs(input.moveY) > 0.1 || input.shootReleased || input.passPressed)) {
          this.startFromKickoff();
        }
        return this.events;
      }

      if (this.phase === PHASE.FULLTIME) {
        this.shootChargePreview = 0;
        this.passTargetPreviewId = null;
        // Let winning team gently celebrate in place
        for (const p of this.players) {
          p.celebratePhase += dt * 6;
        }
        return this.events;
      }

      if (this.phase === PHASE.GOAL) {
        this.goalTimer -= dt;
        this.shootChargePreview = 0;
        this.passTargetPreviewId = null;
        // Keep ball settling gently inside the net
        updateBall(this.ball, this.players, dt * 0.5, this.events);
        for (const p of this.players) {
          if (this.lastGoalInfo && p.team === this.lastGoalInfo.team) {
            p.celebratePhase += dt * 11;
          }
        }
        if (this.goalTimer <= 0) {
          if (this.clock <= 0) {
            this.phase = PHASE.FULLTIME;
            this.events.push({ type: 'whistle', kind: 'fulltime' });
          } else {
            this.kickoffTeam = this.lastGoalInfo && this.lastGoalInfo.team === 'home' ? 'away' : 'home';
            resetFormation(this.players, this.kickoffTeam);
            resetBallToCenter(this.ball);
            this.controlledId = this.players.find((p) => p.team === 'home' && p.role === 'FWD').id;
            this.phase = PHASE.PLAYING;
            this.events.push({ type: 'whistle', kind: 'short' });
          }
        }
        return this.events;
      }

      // Live match play
      this.clock = Math.max(0, this.clock - dt);
      if (this.clock <= 0) {
        this.phase = PHASE.FULLTIME;
        this.ball.ownerId = null;
        this.shootChargePreview = 0;
        this.passTargetPreviewId = null;
        const winner = this.score.home > this.score.away ? 'home' : this.score.away > this.score.home ? 'away' : null;
        if (winner) triggerCrowdGoal(this.crowd, winner, this.rng);
        this.events.push({ type: 'whistle', kind: 'fulltime' });
        return this.events;
      }

      this.pressCallTimer = input.pressCall ? 0.25 : Math.max(0, this.pressCallTimer - dt);

      // Keep active control synced when a home player owns the ball
      const currentOwner = this.ball.ownerId !== null ? this.players.find((p) => p.id === this.ball.ownerId) : null;
      if (currentOwner && currentOwner.team === 'home' && currentOwner.role !== 'GK') {
        this.controlledId = currentOwner.id;
      } else if (input.switchPressed) {
        const nextDef = selectNearestOutfield(this.players, 'home', this.ball.x, this.ball.y, this.controlledId)
          || selectNearestOutfield(this.players, 'home', this.ball.x, this.ball.y);
        if (nextDef) this.controlledId = nextDef.id;
      }

      const active = this.getControlledPlayer();
      const activeHasBall = this.ball.ownerId === active.id;

      // Update possession stats
      if (currentOwner) {
        this.stats[currentOwner.team].possessionTime += dt;
      }

      // Preview pass target & shot charge for diegetic feedback
      if (activeHasBall) {
        const previewTarget = findBestPassTarget(active, this.players, input.aimX, input.aimY);
        this.passTargetPreviewId = previewTarget ? previewTarget.id : null;
        this.shootChargePreview = input.shootCharging ? input.shootCharge : 0;
      } else {
        this.passTargetPreviewId = null;
        this.shootChargePreview = 0;
      }

      // Execute player actions
      if (activeHasBall) {
        if (input.shootReleased) {
          executeShot(active, this.ball, input.aimX, input.aimY, Math.max(0.22, input.shootCharge), this.stats, this.events);
          triggerCrowdChance(this.crowd, 0.72);
        } else if (input.passPressed) {
          const target = executePass(active, this.ball, this.players, input.aimX, input.aimY, input.passCharge || 0.2, this.stats, this.events);
          if (target && target.role !== 'GK') {
            this.controlledId = target.id;
          }
        }
      } else {
        if (input.tacklePressed) {
          performTackle(active, this.ball, this.players, this.events);
        } else if (input.passPressed) {
          // Right-click / E off-ball switches smoothly to nearest defender
          const nearest = selectNearestOutfield(this.players, 'home', this.ball.x, this.ball.y, this.controlledId)
            || selectNearestOutfield(this.players, 'home', this.ball.x, this.ball.y);
          if (nearest) this.controlledId = nearest.id;
        }
      }

      // Move active controlled player
      movePlayer(active, input.moveX, input.moveY, input.sprint, this.ball.ownerId === active.id, dt, input.sprint && !activeHasBall);

      // Update AI teammates, opponents, and both goalkeepers
      for (const p of this.players) {
        if (p.role === 'GK') {
          updateGoalkeeperAI(p, this.ball, this.players, dt, this.stats, this.events);
        } else if (p.team === 'home' && p.id !== this.controlledId) {
          updateTeammateAI(p, this.ball, this.players, this.controlledId, this.pressCallTimer, dt);
        }
      }
      updateOpponentAI(this.players, this.ball, dt, this.stats, this.events, this.rng);

      // Update ball & detect goals
      const goalResult = updateBall(this.ball, this.players, dt, this.events);
      resolveBallControlAndCollisions(this.players, this.ball, this.events);

      // If shot is heading fast toward a goal, raise crowd anticipation
      const ballSpeed = Math.hypot(this.ball.vx, this.ball.vy);
      if (this.ball.shotType === 'shot' && ballSpeed > 420) {
        triggerCrowdChance(this.crowd, 0.78);
      }

      if (goalResult) {
        const team = goalResult.scoredBy;
        this.score[team] += 1;
        const scorer = this.ball.lastTouchPlayer && this.ball.lastTouchPlayer.team === team
          ? this.ball.lastTouchPlayer
          : this.players.find((p) => p.team === team && p.role === 'FWD');
        this.lastGoalInfo = {
          team,
          scorerName: scorer ? scorer.name : 'STRIKER',
          scorerNumber: scorer ? scorer.number : 9,
          clockText: formatClock(this.clock),
        };
        this.goalLog.push(this.lastGoalInfo);
        this.phase = PHASE.GOAL;
        this.goalTimer = MATCH_RULES.goalCelebrateSeconds;
        this.bannerFlash = 2.6;
        triggerCrowdGoal(this.crowd, team, this.rng);
        this.events.push({ type: 'goal', team });
      }

      return this.events;
    },
  };

  resetFormation(match.players, 'home');
  resetBallToCenter(match.ball);
  return match;
}

// Deterministic staging for ?shot=kickoff | ?shot=attack | ?shot=fulltime using the live simulation rules.
export function stageMatchShot(match, shotName) {
  match.reset(20261207);

  if (shotName === 'kickoff') {
    for (let i = 0; i < 20; i += 1) {
      updateCrowd(match.crowd, MATCH_RULES.fixedStep);
    }
    return;
  }

  if (shotName === 'attack') {
    // Run live simulation forward with autopilot to build authentic match progression, then stage a rising shot climax
    match.startFromKickoff();
    for (let i = 0; i < 180; i += 1) {
      match.step(MATCH_RULES.fixedStep, computeAutopilotInput(match));
    }
    // Set authentic mid-match state at 00:54 with SOL 2 - 1 COB, then fire a real rising shot via executeShot()
    match.clock = 54;
    match.score.home = 2;
    match.score.away = 1;
    match.stats.home = { shots: 7, passes: 14, possessionTime: 37 };
    match.stats.away = { shots: 4, passes: 11, possessionTime: 29 };
    match.phase = PHASE.PLAYING;

    const findP = (team, role) => match.players.find((p) => p.team === team && p.role === role);
    // Home (Solaris) attacking shape — triangle built down the right channel
    const hGk = findP('home', 'GK');
    const hDef = findP('home', 'DEF');
    const hLwg = findP('home', 'LWG');
    const hRwg = findP('home', 'RWG');
    const hFwd = findP('home', 'FWD');

    hGk.x = 170; hGk.y = 372; hGk.facing = 0; hGk.stamina = 96;
    hDef.x = 535; hDef.y = 398; hDef.facing = -0.15; hDef.stamina = 76;
    hLwg.x = 855; hLwg.y = 228; hLwg.facing = 0.28; hLwg.stamina = 68;
    hRwg.x = 810; hRwg.y = 515; hRwg.facing = -0.35; hRwg.stamina = 62;
    hFwd.x = 928; hFwd.y = 338; hFwd.facing = -0.08; hFwd.stamina = 54;

    // Away (Cobalt) defending & diving keeper
    const aGk = findP('away', 'GK');
    const aDef = findP('away', 'DEF');
    const aLwg = findP('away', 'LWG');
    const aRwg = findP('away', 'RWG');
    const aFwd = findP('away', 'FWD');

    aGk.x = 1138; aGk.y = 356; aGk.facing = Math.PI; aGk.stamina = 92;
    aDef.x = 995; aDef.y = 378; aDef.facing = 2.75; aDef.stamina = 48;
    aLwg.x = 845; aLwg.y = 296; aLwg.facing = 0.4; aLwg.stamina = 58;
    aRwg.x = 885; aRwg.y = 458; aRwg.facing = -0.5; aRwg.stamina = 64;
    aFwd.x = 648; aFwd.y = 344; aFwd.facing = 0.1; aFwd.stamina = 80;

    match.controlledId = hFwd.id;
    match.ball.ownerId = hFwd.id;
    match.ball.trail.length = 0;
    // Fire a genuine rising shot from #9 VERA toward the upper-right corner!
    executeShot(hFwd, match.ball, PITCH.right - hFwd.x, (GOAL.top + 28) - hFwd.y, 0.84, match.stats, match.events);
    aGk.diveTimer = 0.28;
    aGk.diveDirY = -1;
    triggerCrowdChance(match.crowd, 0.92);

    // Step 11 real physics frames so the ball rises cleanly off the grass with trailing ribbon & separated shadow
    for (let f = 0; f < 11; f += 1) {
      updateBall(match.ball, match.players, MATCH_RULES.fixedStep, match.events);
      updateCrowd(match.crowd, MATCH_RULES.fixedStep);
      aGk.y -= 1.8;
      hLwg.x += 2.1;
      aDef.x -= 1.0;
    }
    return;
  }

  if (shotName === 'fulltime') {
    match.startFromKickoff();
    for (let i = 0; i < 240; i += 1) {
      match.step(MATCH_RULES.fixedStep, computeAutopilotInput(match));
    }
    match.clock = 0;
    match.score.home = 3;
    match.score.away = 1;
    match.stats.home = { shots: 11, passes: 24, possessionTime: 69 };
    match.stats.away = { shots: 6, passes: 18, possessionTime: 51 };
    match.phase = PHASE.FULLTIME;
    match.lastGoalInfo = { team: 'home', scorerName: 'VERA', scorerNumber: 9, clockText: '00:14' };

    // Position teams clearly around the pitch (unobstructed by the center result card) with ball in the right net
    const positions = [
      { team: 'home', role: 'GK', x: 185, y: 372, facing: 0 },
      { team: 'home', role: 'DEF', x: 350, y: 295, facing: 0.3 },
      { team: 'home', role: 'LWG', x: 965, y: 215, facing: 0.5 },
      { team: 'home', role: 'RWG', x: 990, y: 510, facing: -0.5 },
      { team: 'home', role: 'FWD', x: 1038, y: 342, facing: -0.2 },
      { team: 'away', role: 'GK', x: 1126, y: 405, facing: Math.PI },
      { team: 'away', role: 'DEF', x: 925, y: 392, facing: 2.9 },
      { team: 'away', role: 'LWG', x: 385, y: 472, facing: -0.4 },
      { team: 'away', role: 'RWG', x: 895, y: 278, facing: 2.6 },
      { team: 'away', role: 'FWD', x: 298, y: 355, facing: 0.1 },
    ];
    for (const pos of positions) {
      const p = match.players.find((pl) => pl.team === pos.team && pl.role === pos.role);
      if (p) {
        p.x = pos.x;
        p.y = pos.y;
        p.facing = pos.facing;
        p.vx = 0;
        p.vy = 0;
        p.stamina = pos.team === 'home' ? 72 : 44;
      }
    }
    match.ball.ownerId = null;
    match.ball.x = PITCH.right + 19;
    match.ball.y = PITCH.centerY - 14;
    match.ball.z = 0;
    match.ball.vx = 0;
    match.ball.vy = 0;
    match.ball.netRipple.right = 0.65;
    match.ball.netRipple.y = match.ball.y;

    triggerCrowdGoal(match.crowd, 'home', match.rng);
    for (let i = 0; i < 18; i += 1) {
      updateCrowd(match.crowd, MATCH_RULES.fixedStep);
    }
  }
}

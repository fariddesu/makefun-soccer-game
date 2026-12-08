// Solstice Derby main loop: fixed-timestep simulation, procedural audio wiring, UI clicks, and ?shot= preview mode.

import { MATCH_RULES } from './config.js';
import { StadiumAudio } from './audio.js';
import { createInput } from './input.js';
import { createMatch, PHASE, stageMatchShot } from './match.js';
import { renderStadium, UI_REGIONS } from './render.js';

function hitTest(rect, x, y) {
  return rect.active && x >= rect.x && x <= rect.x + rect.w && y >= rect.y && y <= rect.y + rect.h;
}

export function bootSolsticeDerby() {
  const canvas = document.getElementById('pitch-canvas');
  const ctx = canvas.getContext('2d');
  const helpModal = document.getElementById('controls-modal');
  const closeHelpBtn = document.getElementById('close-help-btn');

  const params = new URLSearchParams(window.location.search);
  const shotMode = params.get('shot');
  const seedParam = Number(params.get('seed'));
  const seed = Number.isFinite(seedParam) && seedParam > 0 ? seedParam : 20261207;

  const audio = new StadiumAudio();
  const match = createMatch(seed);
  let helpOpen = false;

  function setHelpOpen(open) {
    helpOpen = open;
    helpModal.classList.toggle('hidden', !open);
  }

  closeHelpBtn.addEventListener('click', () => setHelpOpen(false));

  function handleEvents(events) {
    for (const ev of events) {
      if (ev.type === 'pass') audio.playKick(0.35, false);
      else if (ev.type === 'shot') {
        audio.playKick(0.75 + (ev.power || 0.5) * 0.25, true);
        audio.playCrowdSwell(0.58);
      } else if (ev.type === 'post') {
        audio.playPostClang();
        audio.playCrowdSwell(0.66);
      } else if (ev.type === 'save') {
        audio.playKick(0.45, false);
        audio.playCrowdSwell(0.7);
      } else if (ev.type === 'goal') {
        audio.playNetSwish();
        audio.playWhistle('goal');
        audio.playCrowdSwell(1.0);
      } else if (ev.type === 'whistle') {
        audio.playWhistle(ev.kind || 'short');
      }
    }
  }

  const input = createInput(canvas, {
    onAnyInteraction() {
      audio.unlock();
    },
    onToggleMute() {
      match.audioMuted = audio.toggleMute();
    },
    onToggleHelp() {
      setHelpOpen(!helpOpen);
    },
    onRestart() {
      match.reset(seed);
      input.resetCharges();
    },
    onCanvasClick(x, y) {
      if (hitTest(UI_REGIONS.muteBtn, x, y)) {
        match.audioMuted = audio.toggleMute();
        return true;
      }
      if (hitTest(UI_REGIONS.helpBtn, x, y)) {
        setHelpOpen(!helpOpen);
        return true;
      }
      if (hitTest(UI_REGIONS.kickoffBtn, x, y)) {
        match.startFromKickoff();
        return true;
      }
      if (hitTest(UI_REGIONS.playAgainBtn, x, y)) {
        match.reset(seed);
        match.startFromKickoff();
        input.resetCharges();
        return true;
      }
      if (match.phase === PHASE.KICKOFF) {
        match.startFromKickoff();
      }
      return false;
    },
  });

  // Deterministic screenshot preview mode (?shot=kickoff | ?shot=attack | ?shot=fulltime)
  if (shotMode) {
    stageMatchShot(match, shotMode);
    renderStadium(ctx, match);
    return;
  }

  let lastTime = performance.now();
  let accumulator = 0;

  function frame(now) {
    const elapsed = Math.min(0.05, (now - lastTime) / 1000);
    lastTime = now;

    if (!helpOpen) {
      accumulator += elapsed;
      while (accumulator >= MATCH_RULES.fixedStep) {
        const active = match.getControlledPlayer();
        const snapshot = input.sample(active, MATCH_RULES.fixedStep);
        const events = match.step(MATCH_RULES.fixedStep, snapshot);
        handleEvents(events);
        accumulator -= MATCH_RULES.fixedStep;
      }
    }

    renderStadium(ctx, match);
    window.requestAnimationFrame(frame);
  }

  window.requestAnimationFrame(frame);
}

bootSolsticeDerby();

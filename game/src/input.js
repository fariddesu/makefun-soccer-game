// Keyboard + mouse controls: WASD/Arrows move, Space/LMB charged rising shot or tackle, E/RMB pass, Shift sprint.

import { CANVAS } from './config.js';

export function createInput(canvas, callbacks) {
  const keys = new Set();
  const state = {
    mouseX: CANVAS.width * 0.65,
    mouseY: CANVAS.height * 0.5,
    mouseActive: false,
    shootCharging: false,
    shootCharge: 0,
    shootReleased: false,
    passCharging: false,
    passCharge: 0,
    passReleased: false,
    tackleQueued: false,
    switchQueued: false,
    pressCall: false,
  };

  function toCanvasCoords(event) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((event.clientX - rect.left) / rect.width) * CANVAS.width,
      y: ((event.clientY - rect.top) / rect.height) * CANVAS.height,
    };
  }

  window.addEventListener('keydown', (e) => {
    const code = e.code;
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space', 'Tab'].includes(code)) {
      e.preventDefault();
    }
    if (callbacks.onAnyInteraction) callbacks.onAnyInteraction();

    if (code === 'KeyM' && !e.repeat && callbacks.onToggleMute) {
      callbacks.onToggleMute();
      return;
    }
    if (code === 'KeyH' && !e.repeat && callbacks.onToggleHelp) {
      callbacks.onToggleHelp();
      return;
    }
    if (code === 'KeyR' && !e.repeat && callbacks.onRestart) {
      callbacks.onRestart();
      return;
    }
    if ((code === 'KeyQ' || code === 'Tab') && !e.repeat) {
      state.switchQueued = true;
    }
    if (code === 'Space' && !e.repeat) {
      state.shootCharging = true;
      state.shootCharge = 0.08;
      state.tackleQueued = true;
    }
    if (code === 'KeyE' && !e.repeat) {
      state.passCharging = true;
      state.passCharge = 0.05;
    }
    if (code === 'KeyC') {
      state.pressCall = true;
    }
    keys.add(code);
  });

  window.addEventListener('keyup', (e) => {
    const code = e.code;
    keys.delete(code);
    if (code === 'Space' && state.shootCharging) {
      state.shootCharging = false;
      state.shootReleased = true;
    }
    if (code === 'KeyE' && state.passCharging) {
      state.passCharging = false;
      state.passReleased = true;
    }
    if (code === 'KeyC') {
      state.pressCall = false;
    }
  });

  canvas.addEventListener('mousemove', (e) => {
    const pt = toCanvasCoords(e);
    state.mouseX = pt.x;
    state.mouseY = pt.y;
    state.mouseActive = true;
  });

  canvas.addEventListener('mousedown', (e) => {
    if (callbacks.onAnyInteraction) callbacks.onAnyInteraction();
    const pt = toCanvasCoords(e);
    state.mouseX = pt.x;
    state.mouseY = pt.y;
    state.mouseActive = true;

    if (callbacks.onCanvasClick && callbacks.onCanvasClick(pt.x, pt.y)) {
      return;
    }

    if (e.button === 0) {
      state.shootCharging = true;
      state.shootCharge = 0.08;
      state.tackleQueued = true;
    } else if (e.button === 2) {
      state.passCharging = true;
      state.passCharge = 0.05;
    }
  });

  window.addEventListener('mouseup', (e) => {
    if (e.button === 0 && state.shootCharging) {
      state.shootCharging = false;
      state.shootReleased = true;
    } else if (e.button === 2 && state.passCharging) {
      state.passCharging = false;
      state.passReleased = true;
    }
  });

  canvas.addEventListener('contextmenu', (e) => e.preventDefault());

  return {
    sample(activePlayer, dt) {
      let moveX = 0;
      let moveY = 0;
      if (keys.has('KeyA') || keys.has('ArrowLeft')) moveX -= 1;
      if (keys.has('KeyD') || keys.has('ArrowRight')) moveX += 1;
      if (keys.has('KeyW') || keys.has('ArrowUp')) moveY -= 1;
      if (keys.has('KeyS') || keys.has('ArrowDown')) moveY += 1;

      if (state.shootCharging) {
        state.shootCharge = Math.min(1, state.shootCharge + dt * 1.45);
      }
      if (state.passCharging) {
        state.passCharge = Math.min(1, state.passCharge + dt * 1.5);
      }

      let aimX = moveX;
      let aimY = moveY;
      if (state.mouseActive && activePlayer) {
        aimX = state.mouseX - activePlayer.x;
        aimY = state.mouseY - activePlayer.y;
      } else if (aimX === 0 && aimY === 0 && activePlayer) {
        aimX = Math.cos(activePlayer.facing);
        aimY = Math.sin(activePlayer.facing);
      }

      const snapshot = {
        moveX,
        moveY,
        sprint: keys.has('ShiftLeft') || keys.has('ShiftRight'),
        aimX,
        aimY,
        shootCharging: state.shootCharging,
        shootCharge: state.shootCharge,
        shootReleased: state.shootReleased,
        passPressed: state.passReleased,
        passCharge: state.passCharge,
        tacklePressed: state.tackleQueued,
        switchPressed: state.switchQueued,
        pressCall: state.pressCall,
      };

      state.shootReleased = false;
      state.passReleased = false;
      state.tackleQueued = false;
      state.switchQueued = false;
      if (!state.shootCharging) state.shootCharge = 0;
      if (!state.passCharging) state.passCharge = 0;

      return snapshot;
    },
    resetCharges() {
      state.shootCharging = false;
      state.shootCharge = 0;
      state.shootReleased = false;
      state.passCharging = false;
      state.passCharge = 0;
      state.passReleased = false;
      state.tackleQueued = false;
      state.switchQueued = false;
    },
  };
}

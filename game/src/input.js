// Keyboard and mouse control. Held keys and the pointer both steer the
// ship; one-shot presses (start, pause, mute) are latched into a flag
// word and consumed exactly once by the main loop, so a tap between
// frames is never dropped or double-counted.

export const PRESS_START = 1;
export const PRESS_PAUSE = 2;
export const PRESS_MUTE = 4;

// event.code -> which control it drives.
const BINDINGS = {
  ArrowLeft: 'left', KeyA: 'left',
  ArrowRight: 'right', KeyD: 'right',
  ArrowUp: 'up', KeyW: 'up',
  ArrowDown: 'down', KeyS: 'down',
  Space: 'start', Enter: 'start', KeyZ: 'start',
  KeyP: 'pause', Escape: 'pause',
  KeyM: 'mute',
};

export function createInput(canvas, toStageX, toStageY) {
  const held = { left: false, right: false, up: false, down: false, fire: false };
  let queued = 0;
  let pointer = null;

  function clearHeld() {
    held.left = held.right = held.up = held.down = held.fire = false;
  }

  window.addEventListener('keydown', (event) => {
    const role = BINDINGS[event.code];
    if (role === undefined) return;
    event.preventDefault();
    if (role === 'start') {
      held.fire = true;
      if (!event.repeat) queued |= PRESS_START;
    } else if (role === 'pause') {
      if (!event.repeat) queued |= PRESS_PAUSE;
    } else if (role === 'mute') {
      if (!event.repeat) queued |= PRESS_MUTE;
    } else {
      held[role] = true;
    }
  });
  window.addEventListener('keyup', (event) => {
    const role = BINDINGS[event.code];
    if (role === 'start') held.fire = false;
    else if (role === 'left' || role === 'right' || role === 'up' || role === 'down') held[role] = false;
  });
  window.addEventListener('blur', clearHeld);

  canvas.addEventListener('pointermove', (event) => {
    pointer = { x: toStageX(event.clientX), y: toStageY(event.clientY) };
  });
  canvas.addEventListener('pointerdown', (event) => {
    pointer = { x: toStageX(event.clientX), y: toStageY(event.clientY) };
    held.fire = true;
    queued |= PRESS_START;
  });
  window.addEventListener('pointerup', () => {
    held.fire = false;
  });
  canvas.addEventListener('pointerleave', () => {
    pointer = null;
  });

  return {
    /** Steering from the keys: each axis is -1, 0 or 1. */
    axes() {
      return {
        x: (held.right ? 1 : 0) - (held.left ? 1 : 0),
        y: (held.down ? 1 : 0) - (held.up ? 1 : 0),
      };
    },
    firing() {
      return held.fire;
    },
    /** The pointer's stage-space position, or null when it is away. */
    pointerTarget() {
      return pointer;
    },
    takePresses() {
      const taken = queued;
      queued = 0;
      return taken;
    },
  };
}

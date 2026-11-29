// Ember Clash — keyboard input. One clear job: turn key presses into the
// per-fighter input objects the simulation reads. Held keys steer and
// block; punch, kick, special and jump count only on the tick they go down.

export const P1_KEYS = {
  left: 'KeyA',
  right: 'KeyD',
  up: 'KeyW',
  down: 'KeyS',
  punch: 'KeyF',
  kick: 'KeyG',
  special: 'KeyH',
};

export const P2_KEYS = {
  left: 'ArrowLeft',
  right: 'ArrowRight',
  up: 'ArrowUp',
  down: 'ArrowDown',
  punch: 'KeyK',
  kick: 'KeyL',
  special: 'Semicolon',
};

const GAME_CODES = new Set([
  ...Object.values(P1_KEYS),
  ...Object.values(P2_KEYS),
  'Enter',
  'Escape',
  'KeyR',
  'KeyM',
  'Digit1',
  'Digit2',
]);

export function createKeyboard() {
  const down = new Set();
  const pressed = new Set();

  function onKeyDown(event) {
    if (GAME_CODES.has(event.code)) event.preventDefault();
    if (!down.has(event.code)) pressed.add(event.code);
    down.add(event.code);
  }
  function onKeyUp(event) {
    down.delete(event.code);
  }
  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);

  function readFighter(keys) {
    return {
      left: down.has(keys.left),
      right: down.has(keys.right),
      up: pressed.has(keys.up),
      down: down.has(keys.down),
      punch: pressed.has(keys.punch),
      kick: pressed.has(keys.kick),
      special: pressed.has(keys.special),
    };
  }

  return {
    readP1() {
      return readFighter(P1_KEYS);
    },
    readP2() {
      return readFighter(P2_KEYS);
    },
    wasPressed(code) {
      return pressed.has(code);
    },
    endFrame() {
      pressed.clear();
    },
  };
}

export function emptyInput() {
  return {
    left: false,
    right: false,
    up: false,
    down: false,
    punch: false,
    kick: false,
    special: false,
  };
}

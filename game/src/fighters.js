// Ember Clash — the fighters. One clear job: who they are and what their
// moves do. Ember is a heavy fire brawler: slow, wide, crushing. Frost is a
// swift ice striker: fast, light, longer reach on the special. All frame
// counts are ticks at 60 per second.

// A move: how many ticks before it can hit (startup), how long the hitbox
// stays out (active), how long the fighter is stuck after (recovery), how
// far in front of the fighter it reaches, and what a hit does.
function move(startup, active, recovery, reach, damage, hitstun, blockstun, knockback, chip, meter, hitstop) {
  return { startup, active, recovery, reach, damage, hitstun, blockstun, knockback, chip, meter, hitstop };
}

export const FIGHTERS = {
  ember: {
    id: 'ember',
    name: 'Ember',
    title: 'The Cinder Brawler',
    color: '#e8501a',
    dark: '#7a1f0d',
    accent: '#ffb347',
    skin: '#f2a541',
    width: 66,
    height: 122,
    walkSpeed: 3.1,
    jumpSpeed: 14.2,
    // A heavier body is shoved a little less far by hits.
    weight: 1.0,
    moves: {
      punch: move(7, 4, 9, 82, 7, 11, 7, 3.5, 1, 7, 4),
      kick: move(13, 5, 16, 108, 13, 18, 10, 8, 2, 12, 6),
      special: {
        startup: 16, recovery: 20, cost: 50,
        speed: 7.5, damage: 10, hitstun: 13, blockstun: 8, chip: 3, knockback: 5, hitstop: 5,
        width: 30, height: 20, color: '#ff7a1a', core: '#ffe08a', name: 'Cinderball',
      },
    },
  },
  frost: {
    id: 'frost',
    name: 'Frost',
    title: 'The Pale Striker',
    color: '#35c4e8',
    dark: '#0b4d66',
    accent: '#d8f6ff',
    skin: '#bfe9f7',
    width: 58,
    height: 112,
    walkSpeed: 3.9,
    jumpSpeed: 15.0,
    weight: 0.9,
    moves: {
      punch: move(5, 3, 7, 74, 5, 10, 6, 2.5, 1, 7, 3),
      kick: move(10, 4, 13, 96, 10, 15, 9, 6, 2, 10, 5),
      special: {
        startup: 13, recovery: 17, cost: 50,
        speed: 9, damage: 8, hitstun: 12, blockstun: 8, chip: 3, knockback: 4, hitstop: 5,
        width: 34, height: 16, color: '#7fe3ff', core: '#ffffff', name: 'Icelance',
      },
    },
  },
};

export const FIGHTER_IDS = ['ember', 'frost'];

export function fighterDef(id) {
  return FIGHTERS[id] || FIGHTERS.ember;
}

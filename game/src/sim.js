// Ember Clash — the fight simulation. One clear job: the deterministic
// rules of a match. Fixed 60 Hz steps, a seeded generator, no wall clock,
// no Math.random: the same seed and the same inputs always play the same
// match. The renderer only draws this state; it never changes the rules.

import {
  ARENA,
  GRAVITY,
  GROUND_Y,
  INTRO_TICKS,
  ROUND_END_TICKS,
  ROUND_TIME_SECONDS,
  ROUNDS_TO_WIN,
} from './config.js';
import { fighterDef } from './fighters.js';
import { makeRng } from './random.js';

function makeFighter(id, index) {
  const def = fighterDef(id);
  return {
    index,
    def,
    id,
    x: index === 0 ? 420 : 860,
    y: GROUND_Y,
    vx: 0,
    vy: 0,
    facing: index === 0 ? 1 : -1,
    hp: 100,
    meter: 0,
    damageDealt: 0,
    roundsWon: 0,
    // idle | walk | jump | crouch | block | punch | kick | special |
    // hit | blockstun | ko | win
    state: 'idle',
    frame: 0,
    stunFrames: 0,
    blockFrames: 0,
    attack: null,
    attackId: 0,
    onGround: true,
    aiNextThink: 0,
    aiMove: null,
    aiJump: false,
  };
}

export function createMatch(seed, p1Id, p2Id) {
  return {
    seed,
    rng: makeRng(seed),
    tick: 0,
    // intro | fight | roundEnd | matchEnd
    phase: 'intro',
    phaseTick: 0,
    round: 1,
    timer: ROUND_TIME_SECONDS * 60,
    roundWinner: -1,
    roundEndHow: null,
    matchWinner: -1,
    fighters: [makeFighter(p1Id, 0), makeFighter(p2Id, 1)],
    projectiles: [],
    events: [],
    hitstop: 0,
  };
}

// One fixed step. Inputs are {left,right,up,down,punch,kick,special};
// punch, kick, special and up count only on the tick they turn true.
export function stepMatch(match, input1, input2) {
  match.events.length = 0;
  match.tick += 1;
  // Hitstop freezes everything, timer included.
  if (match.hitstop > 0) {
    match.hitstop -= 1;
    return;
  }
  match.phaseTick += 1;
  if (match.phase === 'intro') {
    if (match.phaseTick >= INTRO_TICKS) {
      match.phase = 'fight';
      match.phaseTick = 0;
      match.events.push({ type: 'fight' });
    }
    return;
  }
  if (match.phase === 'roundEnd') {
    if (match.phaseTick >= ROUND_END_TICKS) startNextRound(match);
    return;
  }
  if (match.phase === 'matchEnd') return;

  match.timer -= 1;
  const [a, b] = match.fighters;
  updateFighter(match, a, input1, b);
  updateFighter(match, b, input2, a);
  separateFighters(match);
  updateProjectiles(match);
  if (match.timer <= 0) {
    const winner = a.hp === b.hp ? timeoutWinner(match) : a.hp > b.hp ? 0 : 1;
    endRound(match, winner, 'time');
  } else if (a.hp <= 0 || b.hp <= 0) {
    endRound(match, a.hp <= 0 ? 1 : 0, 'ko');
  }
}

function startAttack(match, f, kind) {
  f.attackId += 1;
  f.attack = { kind, id: f.attackId, hasHit: false };
  f.state = kind;
  f.frame = 0;
  f.vx = 0;
  if (kind === 'special') f.meter -= f.def.moves.special.cost;
}

function updateFighter(match, f, input, foe) {
  const def = f.def;
  if (f.state === 'hit' || f.state === 'blockstun') {
    f.frame += 1;
    const limit = f.state === 'hit' ? f.stunFrames : f.blockFrames;
    if (f.frame >= limit) {
      f.state = 'idle';
      f.frame = 0;
    }
    applyPhysics(match, f);
    return;
  }
  if (f.state === 'ko' || f.state === 'win') {
    applyPhysics(match, f);
    return;
  }
  if (f.attack) {
    const special = f.attack.kind === 'special';
    const move = special ? null : def.moves[f.attack.kind];
    f.frame += 1;
    const total = special
      ? def.moves.special.startup + def.moves.special.recovery
      : move.startup + move.active + move.recovery;
    if (special && f.frame === def.moves.special.startup) spawnProjectile(match, f);
    if (move && f.frame > move.startup && f.frame <= move.startup + move.active && !f.attack.hasHit) {
      tryHit(match, f, foe, move);
    }
    if (f.frame >= total) {
      f.attack = null;
      f.state = 'idle';
      f.frame = 0;
    }
    applyPhysics(match, f);
    return;
  }

  if (f.onGround) f.facing = foe.x >= f.x ? 1 : -1;
  const away = f.facing === 1 ? input.left : input.right;
  const toward = f.facing === 1 ? input.right : input.left;

  if (away && f.onGround) {
    f.state = 'block';
    f.frame = 0;
    f.vx = 0;
    applyPhysics(match, f);
    return;
  }
  if (input.punch) {
    startAttack(match, f, 'punch');
    applyPhysics(match, f);
    return;
  }
  if (input.kick) {
    startAttack(match, f, 'kick');
    applyPhysics(match, f);
    return;
  }
  if (input.special) {
    if (f.meter >= def.moves.special.cost) startAttack(match, f, 'special');
    applyPhysics(match, f);
    return;
  }
  if (input.up && f.onGround) {
    f.vy = -def.jumpSpeed;
    f.onGround = false;
    f.state = 'jump';
    f.frame = 0;
    applyPhysics(match, f);
    return;
  }
  if (input.down && f.onGround) {
    f.state = 'crouch';
    f.frame = 0;
    f.vx = 0;
    applyPhysics(match, f);
    return;
  }
  if ((input.left || input.right) && f.onGround) {
    f.vx = (input.left ? -1 : 1) * def.walkSpeed;
    f.state = 'walk';
    f.frame += 1;
  } else {
    if (!f.onGround && (input.left || input.right)) {
      f.vx = (input.left ? -1 : 1) * def.walkSpeed * 0.8;
    } else {
      f.vx = 0;
    }
    f.state = f.onGround ? 'idle' : 'jump';
    f.frame += 1;
  }
  applyPhysics(match, f);
}

function applyPhysics(match, f) {
  f.x += f.vx;
  if (!f.onGround) {
    f.vy += GRAVITY;
    f.y += f.vy;
    if (f.y >= GROUND_Y) {
      f.y = GROUND_Y;
      f.vy = 0;
      f.onGround = true;
      if (f.state === 'jump') {
        f.state = 'idle';
        f.frame = 0;
      }
    }
  }
  if (f.onGround && f.state !== 'walk') f.vx *= 0.6;
  if (f.x < ARENA.left) f.x = ARENA.left;
  if (f.x > ARENA.right) f.x = ARENA.right;
}

// Fighters cannot walk through each other.
function separateFighters(match) {
  const [a, b] = match.fighters;
  const minGap = ((a.def.width + b.def.width) / 2) * 0.85;
  const overlap = minGap - Math.abs(a.x - b.x);
  if (overlap > 0 && Math.abs(a.y - b.y) < 100) {
    const dir = a.x <= b.x ? -1 : 1;
    a.x += (dir * overlap) / 2;
    b.x -= (dir * overlap) / 2;
    a.x = Math.max(ARENA.left, Math.min(ARENA.right, a.x));
    b.x = Math.max(ARENA.left, Math.min(ARENA.right, b.x));
  }
}

function tryHit(match, atk, foe, move) {
  const front = atk.x + atk.facing * (atk.def.width / 2);
  const hx1 = atk.facing === 1 ? front : front - move.reach;
  const hx2 = atk.facing === 1 ? front + move.reach : front;
  const hy1 = atk.y - 105;
  const hy2 = atk.y - 35;
  const foeHeight = foe.state === 'crouch' ? foe.def.height * 0.68 : foe.def.height;
  const dx1 = foe.x - foe.def.width / 2;
  const dx2 = foe.x + foe.def.width / 2;
  const dy1 = foe.y - foeHeight;
  const dy2 = foe.y;
  if (hx1 < dx2 && hx2 > dx1 && hy1 < dy2 && hy2 > dy1) {
    applyHit(match, atk, foe, {
      damage: move.damage,
      hitstun: move.hitstun,
      blockstun: move.blockstun,
      chip: move.chip,
      knockback: move.knockback,
      hitstop: move.hitstop,
      meter: move.meter,
      x: atk.x + atk.facing * move.reach * 0.7,
      y: atk.y - 70,
      dir: atk.facing,
    });
    atk.attack.hasHit = true;
  }
}

function applyHit(match, atk, foe, hit) {
  const blocking = foe.state === 'block' && foe.facing === -hit.dir;
  if (blocking) {
    foe.hp = Math.max(0, foe.hp - hit.chip);
    atk.damageDealt += hit.chip;
    foe.state = 'blockstun';
    foe.frame = 0;
    foe.blockFrames = hit.blockstun;
    foe.vx = hit.dir * hit.knockback * 0.4;
    atk.meter = Math.min(100, atk.meter + 3);
    foe.meter = Math.min(100, foe.meter + 2);
    match.events.push({ type: 'block', x: hit.x, y: hit.y, by: atk.index });
  } else {
    foe.hp = Math.max(0, foe.hp - hit.damage);
    atk.damageDealt += hit.damage;
    foe.state = 'hit';
    foe.frame = 0;
    foe.stunFrames = hit.hitstun;
    foe.vx = hit.dir * hit.knockback * foe.def.weight;
    foe.vy = 0;
    atk.meter = Math.min(100, atk.meter + hit.meter);
    foe.meter = Math.min(100, foe.meter + hit.damage * 0.5);
    match.hitstop = hit.hitstop;
    match.events.push({ type: 'hit', x: hit.x, y: hit.y, by: atk.index, damage: hit.damage });
  }
}

function spawnProjectile(match, f) {
  const s = f.def.moves.special;
  match.projectiles.push({
    owner: f.index,
    x: f.x + f.facing * (f.def.width / 2 + s.width / 2 + 4),
    y: f.y - 72,
    vx: f.facing * s.speed,
    width: s.width,
    height: s.height,
    damage: s.damage,
    hitstun: s.hitstun,
    blockstun: s.blockstun,
    chip: s.chip,
    knockback: s.knockback,
    hitstop: s.hitstop,
    color: s.color,
    core: s.core,
  });
  match.events.push({ type: 'special', x: f.x, y: f.y - 72, by: f.index });
}

function updateProjectiles(match) {
  for (const p of match.projectiles) {
    p.x += p.vx;
    const foe = match.fighters[1 - p.owner];
    const dx1 = foe.x - foe.def.width / 2;
    const dx2 = foe.x + foe.def.width / 2;
    const dy1 = foe.y - foe.def.height;
    const dy2 = foe.y;
    if (
      p.x + p.width / 2 > dx1 &&
      p.x - p.width / 2 < dx2 &&
      p.y + p.height / 2 > dy1 &&
      p.y - p.height / 2 < dy2 &&
      foe.state !== 'ko'
    ) {
      applyHit(match, match.fighters[p.owner], foe, {
        damage: p.damage,
        hitstun: p.hitstun,
        blockstun: p.blockstun,
        chip: p.chip,
        knockback: p.knockback,
        hitstop: p.hitstop,
        meter: 5,
        x: p.x,
        y: p.y,
        dir: p.vx > 0 ? 1 : -1,
      });
      p.dead = true;
    } else if (p.x < ARENA.left - 60 || p.x > ARENA.right + 60) {
      p.dead = true;
    }
  }
  match.projectiles = match.projectiles.filter((p) => !p.dead);
}

// Timeout with equal health: the round goes to the fighter who dealt more
// damage in it, then the one with the fuller meter, then player 1. A match
// can no longer loop forever on passive draws.
function timeoutWinner(match) {
  const [a, b] = match.fighters;
  if (a.damageDealt !== b.damageDealt) return a.damageDealt > b.damageDealt ? 0 : 1;
  if (a.meter !== b.meter) return a.meter > b.meter ? 0 : 1;
  return 0;
}

function endRound(match, winnerIndex, how) {
  match.phase = 'roundEnd';
  match.phaseTick = 0;
  match.roundWinner = winnerIndex;
  match.roundEndHow = how;
  if (winnerIndex >= 0) {
    match.fighters[winnerIndex].roundsWon += 1;
    match.fighters[winnerIndex].state = 'win';
    match.fighters[winnerIndex].frame = 0;
    match.fighters[winnerIndex].attack = null;
    match.fighters[1 - winnerIndex].state = 'ko';
    match.fighters[1 - winnerIndex].frame = 0;
    match.fighters[1 - winnerIndex].attack = null;
    match.events.push({ type: 'ko', how, by: winnerIndex });
  } else {
    match.events.push({ type: 'draw', how });
  }
  match.projectiles = [];
}

function startNextRound(match) {
  if (
    match.fighters[0].roundsWon >= ROUNDS_TO_WIN ||
    match.fighters[1].roundsWon >= ROUNDS_TO_WIN
  ) {
    match.phase = 'matchEnd';
    match.phaseTick = 0;
    match.matchWinner = match.fighters[0].roundsWon > match.fighters[1].roundsWon ? 0 : 1;
    match.events.push({ type: 'matchEnd', by: match.matchWinner });
    return;
  }
  match.round += 1;
  match.timer = ROUND_TIME_SECONDS * 60;
  match.phase = 'intro';
  match.phaseTick = 0;
  match.roundWinner = -1;
  match.roundEndHow = null;
  match.projectiles = [];
  const spots = [
    [420, 1],
    [860, -1],
  ];
  match.fighters.forEach((f, i) => {
    f.x = spots[i][0];
    f.y = GROUND_Y;
    f.vx = 0;
    f.vy = 0;
    f.facing = spots[i][1];
    f.hp = 100;
    f.damageDealt = 0;
    f.state = 'idle';
    f.frame = 0;
    f.attack = null;
    f.onGround = true;
  });
}

// A CPU opponent. It rethinks every 6 ticks from the seeded generator, so
// its play is fully determined by the match seed. `aggression` makes it
// attack instead of blocking or retreating (used for screenshot scenes).
export function aiInput(match, meIndex, aggression) {
  const me = match.fighters[meIndex];
  const foe = match.fighters[1 - meIndex];
  const rng = match.rng;
  const input = {
    left: false,
    right: false,
    up: false,
    down: false,
    punch: false,
    kick: false,
    special: false,
  };
  if (match.phase !== 'fight') return input;
  if (me.state === 'hit' || me.state === 'blockstun' || me.state === 'ko' || me.attack) {
    return input;
  }
  if (match.tick >= me.aiNextThink) {
    me.aiNextThink = match.tick + 6;
    const dist = Math.abs(foe.x - me.x);
    const toward = foe.x > me.x ? 'right' : 'left';
    const away = toward === 'right' ? 'left' : 'right';
    const foeAttacking = foe.attack !== null;
    const roll = rng();
    let plan = { kind: 'idle' };
    if (foeAttacking && dist < 160 && roll < 0.4) {
      plan = { kind: 'block' };
    } else if (dist > 240) {
      plan = { kind: 'approach', dir: toward };
    } else if (dist > 110) {
      if (roll < 0.45) plan = { kind: 'approach', dir: toward };
      else if (roll < 0.6) plan = { kind: 'kick' };
      else if (roll < 0.7 && me.meter >= 50) plan = { kind: 'special' };
      else plan = { kind: 'approach', dir: toward };
    } else {
      const r = rng();
      if (r < 0.42) plan = { kind: 'punch' };
      else if (r < 0.68) plan = { kind: 'kick' };
      else if (r < 0.78 && me.meter >= 50) plan = { kind: 'special' };
      else if (r < 0.86) plan = { kind: 'block' };
      else plan = { kind: 'retreat', dir: away };
    }
    if (aggression && plan.kind === 'block') plan = { kind: 'punch' };
    if (aggression && plan.kind === 'retreat') plan = { kind: 'approach', dir: toward };
    me.aiMove = plan;
    me.aiJump = rng() < (dist > 200 ? 0.12 : 0.03);
  }
  const plan = me.aiMove || { kind: 'idle' };
  if (plan.kind === 'approach' || plan.kind === 'retreat') input[plan.dir] = true;
  else if (plan.kind === 'block') input[me.facing === 1 ? 'left' : 'right'] = true;
  else if (plan.kind === 'punch') input.punch = true;
  else if (plan.kind === 'kick') input.kick = true;
  else if (plan.kind === 'special') input.special = true;
  if (me.aiJump && me.onGround) {
    input.up = true;
    me.aiJump = false;
  }
  return input;
}

// Seconds left on the round timer, for the HUD.
export function timerSeconds(match) {
  return Math.max(0, Math.ceil(match.timer / 60));
}

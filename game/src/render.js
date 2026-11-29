// Ember Clash — the renderer. One clear job: draw the match on canvas.
// Everything it draws comes from the simulation state and the tick, so a
// frame is a pure picture of a moment in the match. No game logic lives
// here; sparks, shake and the trailing health bars are cosmetic only.

import { GROUND_Y, VIEW } from './config.js';
import { timerSeconds } from './sim.js';

function rr(ctx, x, y, w, h, r, color) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
  ctx.fill();
}

function limb(ctx, x1, y1, x2, y2, width, color) {
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.stroke();
}

function circle(ctx, x, y, r, color) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
}

function text(ctx, str, x, y, size, color, align, weight) {
  ctx.fillStyle = color;
  ctx.font = `${weight || 700} ${size}px "Arial Black", system-ui, sans-serif`;
  ctx.textAlign = align || 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(str, x, y);
}

function outlineText(ctx, str, x, y, size, color, align, weight) {
  ctx.font = `${weight || 900} ${size}px "Arial Black", system-ui, sans-serif`;
  ctx.textAlign = align || 'center';
  ctx.textBaseline = 'middle';
  ctx.lineWidth = 8;
  ctx.strokeStyle = 'rgba(20, 8, 30, 0.85)';
  ctx.strokeText(str, x, y);
  ctx.fillStyle = color;
  ctx.fillText(str, x, y);
}

// The arena behind the fighters: dusk sky, low sun, mountains, pillars,
// stone platform, torches and drifting embers. All motion comes from the
// tick, so the same tick always draws the same frame.
function drawBackground(ctx, tick) {
  const sky = ctx.createLinearGradient(0, 0, 0, VIEW.height);
  sky.addColorStop(0, '#241640');
  sky.addColorStop(0.55, '#6e2a52');
  sky.addColorStop(0.8, '#e8734a');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);

  circle(ctx, 640, 440, 130, 'rgba(255, 179, 71, 0.22)');
  circle(ctx, 640, 440, 92, '#ffb347');

  ctx.fillStyle = '#3a2350';
  ctx.beginPath();
  ctx.moveTo(0, 580);
  ctx.lineTo(180, 420);
  ctx.lineTo(340, 520);
  ctx.lineTo(520, 400);
  ctx.lineTo(700, 530);
  ctx.lineTo(900, 410);
  ctx.lineTo(1080, 520);
  ctx.lineTo(1280, 440);
  ctx.lineTo(1280, 580);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = '#2c1a3e';
  ctx.beginPath();
  ctx.moveTo(0, 580);
  ctx.lineTo(260, 470);
  ctx.lineTo(430, 560);
  ctx.lineTo(640, 460);
  ctx.lineTo(860, 560);
  ctx.lineTo(1040, 480);
  ctx.lineTo(1280, 560);
  ctx.lineTo(1280, 580);
  ctx.closePath();
  ctx.fill();

  // Ruined pillars at both ends of the arena.
  for (const px of [96, 1184]) {
    rr(ctx, px - 26, 330, 52, 250, 4, '#33204a');
    rr(ctx, px - 34, 318, 68, 18, 4, '#43305e');
    rr(ctx, px - 34, 566, 68, 14, 4, '#43305e');
  }

  // Stone platform.
  ctx.fillStyle = '#4a3226';
  ctx.fillRect(0, GROUND_Y, VIEW.width, VIEW.height - GROUND_Y);
  ctx.fillStyle = '#7a5238';
  ctx.fillRect(0, GROUND_Y, VIEW.width, 10);
  ctx.strokeStyle = '#2e1d16';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(300, 596);
  ctx.lineTo(340, 640);
  ctx.lineTo(320, 690);
  ctx.moveTo(900, 592);
  ctx.lineTo(940, 650);
  ctx.lineTo(920, 700);
  ctx.moveTo(640, 600);
  ctx.lineTo(660, 660);
  ctx.stroke();

  // Torches: flame height flickers with the tick.
  for (const [tx, phase] of [
    [140, 0],
    [1140, 2],
  ]) {
    ctx.fillStyle = '#5a3a22';
    ctx.fillRect(tx - 4, 508, 8, 72);
    rr(ctx, tx - 14, 496, 28, 14, 4, '#3a2412');
    const flick = Math.sin(tick * 0.35 + phase) * 3;
    circle(ctx, tx, 492 - flick, 16, 'rgba(255, 157, 0, 0.25)');
    circle(ctx, tx, 490 - flick, 11, '#ff9d00');
    circle(ctx, tx, 493 - flick, 6, '#ffd23f');
  }

  // Drifting embers.
  ctx.fillStyle = 'rgba(255, 179, 71, 0.7)';
  for (let i = 0; i < 22; i += 1) {
    const speed = 0.3 + (i % 5) * 0.12;
    const x = ((i * 97) % 1280) + Math.sin((tick + i * 40) * 0.02) * 12;
    const y = 580 - ((tick * speed + i * 53) % 560);
    ctx.fillRect(x, y, 3, 3);
  }
}

// One fighter, drawn in local space: origin at the feet, facing +x after
// the caller flips for direction. Poses come from state and frame.
function drawFighter(ctx, f, tick) {
  const def = f.def;
  const h = def.height;
  const w = def.width;
  const legH = h * 0.45;
  const torsoH = h * 0.37;
  const headR = h * 0.11;
  const hipY = -legH;
  const shoulderY = -legH - torsoH * 0.72;
  const headY = -legH - torsoH - headR * 0.7;

  ctx.save();
  ctx.translate(f.x, f.y);
  ctx.scale(f.facing, 1);

  // A knocked-out fighter lies flat on the ground, head away from the foe.
  if (f.state === 'ko') ctx.rotate(-Math.PI / 2);

  let bob = 0;
  let lean = 0;
  let squash = 1;
  if (f.state === 'idle' || f.state === 'win') bob = Math.sin(tick * 0.06 + f.index * 2) * 2;
  if (f.state === 'hit') lean = -0.22;
  if (f.state === 'crouch') squash = 0.68;
  if (f.state === 'win') bob = -Math.abs(Math.sin(tick * 0.15)) * 6;
  ctx.translate(0, bob);
  if (lean !== 0) ctx.rotate(lean);

  const hip = { x: 0, y: hipY * squash };
  const shoulder = { x: 0, y: shoulderY * squash };
  const head = { x: lean * -30, y: headY * squash };

  // Legs.
  let footA = { x: -12, y: 0 };
  let footB = { x: 12, y: 0 };
  if (f.state === 'walk') {
    const swing = Math.sin(f.frame * 0.35) * 12;
    footA = { x: -swing, y: 0 };
    footB = { x: swing, y: 0 };
  } else if (f.state === 'jump') {
    footA = { x: -12, y: -24 };
    footB = { x: 12, y: -14 };
  } else if (f.state === 'crouch') {
    footA = { x: -16, y: 0 };
    footB = { x: 16, y: 0 };
  } else if (f.state === 'kick') {
    footA = { x: w * 0.5 + 46, y: -legH * 0.45 };
    footB = { x: -10, y: 0 };
  }
  limb(ctx, hip.x, hip.y, footA.x, footA.y, 12, def.dark);
  limb(ctx, hip.x, hip.y, footB.x, footB.y, 12, def.dark);
  circle(ctx, footA.x, footA.y, 7, def.dark);
  circle(ctx, footB.x, footB.y, 7, def.dark);

  // Torso.
  const torsoHNow = torsoH * squash;
  rr(ctx, -w * 0.4, hip.y - torsoHNow, w * 0.8, torsoHNow, 10, def.color);
  ctx.fillStyle = def.accent;
  ctx.fillRect(-w * 0.4, hip.y - 8, w * 0.8, 5);

  // Shoulders: Ember wears broad pads, Frost stays slim.
  if (f.id === 'ember') {
    circle(ctx, -w * 0.34, shoulder.y, 11, def.dark);
    circle(ctx, w * 0.34, shoulder.y, 11, def.dark);
  }

  // Arms.
  const armBack = { x: -10, y: shoulder.y + 26 };
  const armFront = { x: 10, y: shoulder.y + 26 };
  if (f.state === 'punch') {
    limb(ctx, shoulder.x, shoulder.y, armBack.x, armBack.y, 10, def.dark);
    const reachX = w * 0.5 + 36;
    limb(ctx, shoulder.x, shoulder.y, reachX, shoulder.y + 4, 10, def.color);
    circle(ctx, reachX, shoulder.y + 4, 9, def.accent);
  } else if (f.state === 'kick') {
    limb(ctx, shoulder.x, shoulder.y, armBack.x, armBack.y, 10, def.dark);
    limb(ctx, shoulder.x, shoulder.y, armFront.x, armFront.y, 10, def.dark);
  } else if (f.state === 'block' || f.state === 'blockstun') {
    const shake = f.state === 'blockstun' ? Math.sin(f.frame * 2) * 2 : 0;
    limb(ctx, shoulder.x, shoulder.y, w * 0.42 + shake, shoulder.y + 6, 10, def.dark);
    limb(ctx, shoulder.x, shoulder.y, w * 0.42 + shake, shoulder.y + 22, 10, def.dark);
    ctx.strokeStyle = def.accent;
    ctx.globalAlpha = 0.5;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(w * 0.48, shoulder.y + 14, 26, -Math.PI / 2.4, Math.PI / 2.4);
    ctx.stroke();
    ctx.globalAlpha = 1;
  } else if (f.state === 'special') {
    limb(ctx, shoulder.x, shoulder.y, w * 0.42, shoulder.y + 2, 10, def.dark);
    limb(ctx, shoulder.x, shoulder.y, w * 0.42, shoulder.y + 18, 10, def.dark);
    const orbR = 6 + Math.min(10, f.frame);
    circle(ctx, w * 0.5 + 26, shoulder.y + 10, orbR + 6, def.accent + '55');
    circle(ctx, w * 0.5 + 26, shoulder.y + 10, orbR, def.accent);
  } else if (f.state === 'hit') {
    limb(ctx, shoulder.x, shoulder.y, -14, shoulder.y - 22, 10, def.dark);
    limb(ctx, shoulder.x, shoulder.y, 6, shoulder.y - 26, 10, def.dark);
  } else if (f.state === 'win') {
    limb(ctx, shoulder.x, shoulder.y, armBack.x, armBack.y, 10, def.dark);
    limb(ctx, shoulder.x, shoulder.y, w * 0.2, shoulder.y - 34, 10, def.color);
    circle(ctx, w * 0.2, shoulder.y - 36, 8, def.accent);
  } else {
    limb(ctx, shoulder.x, shoulder.y, armBack.x, armBack.y, 10, def.dark);
    limb(ctx, shoulder.x, shoulder.y, armFront.x, armFront.y, 10, def.dark);
  }

  // Head.
  circle(ctx, head.x, head.y, headR, def.skin);
  if (f.id === 'ember') {
    // Flame hair: three spikes above the head.
    ctx.fillStyle = def.accent;
    ctx.beginPath();
    ctx.moveTo(head.x - headR, head.y - headR * 0.4);
    ctx.lineTo(head.x - headR * 0.4, head.y - headR * 2.1);
    ctx.lineTo(head.x + headR * 0.1, head.y - headR * 0.7);
    ctx.lineTo(head.x + headR * 0.6, head.y - headR * 1.9);
    ctx.lineTo(head.x + headR, head.y - headR * 0.3);
    ctx.closePath();
    ctx.fill();
  } else {
    // Hood over the top of the head, and a scarf trailing behind.
    ctx.fillStyle = def.dark;
    ctx.beginPath();
    ctx.arc(head.x, head.y, headR + 2, Math.PI, 0);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = def.accent;
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(head.x - 4, head.y + headR * 0.5);
    ctx.lineTo(head.x - 26 - Math.sin(tick * 0.12) * 4, head.y + headR * 0.9);
    ctx.stroke();
  }
  // Eyes: two dots facing the foe.
  circle(ctx, head.x + headR * 0.35, head.y - 1, 2.2, '#1a1026');

  // Hit flash: a white veil over the body for the first frames of a hit.
  if (f.state === 'hit' && f.frame < 5) {
    ctx.globalAlpha = (1 - f.frame / 5) * 0.55;
    rr(ctx, -w * 0.5, head.y - headR, w, h, 12, '#ffffff');
    ctx.globalAlpha = 1;
  }
  ctx.restore();
}

function drawProjectile(ctx, p, tick) {
  const wobble = Math.sin(tick * 0.5) * 2;
  ctx.save();
  ctx.shadowColor = p.color;
  ctx.shadowBlur = 18;
  ctx.fillStyle = p.color;
  ctx.beginPath();
  ctx.ellipse(p.x, p.y + wobble, p.width / 2 + 6, p.height / 2 + 4, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.fillStyle = p.core;
  ctx.beginPath();
  ctx.ellipse(p.x, p.y + wobble, p.width / 4, p.height / 4, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawHealthBar(ctx, x, y, width, height, hp, shownHp, flip) {
  rr(ctx, x, y, width, height, 6, 'rgba(10, 6, 18, 0.8)');
  const ghostW = (width * Math.max(0, shownHp)) / 100;
  const fillW = (width * Math.max(0, hp)) / 100;
  if (flip) rr(ctx, x + width - ghostW, y + 2, ghostW, height - 4, 4, '#f5e6d0');
  else rr(ctx, x, y + 2, ghostW, height - 4, 4, '#f5e6d0');
  const color = hp > 50 ? '#58d977' : hp > 25 ? '#ffb347' : '#ff4d4d';
  if (flip) rr(ctx, x + width - fillW, y + 2, fillW, height - 4, 4, color);
  else rr(ctx, x, y + 2, fillW, height - 4, 4, color);
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.35)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(x, y, width, height, 6);
  ctx.stroke();
}

function drawHUD(ctx, match, view) {
  const [a, b] = match.fighters;
  for (let i = 0; i < 2; i += 1) {
    const f = match.fighters[i];
    const diff = f.hp - view.shownHp[i];
    view.shownHp[i] += Math.max(-1.4, Math.min(1.4, diff));
  }
  text(ctx, `P1 · ${a.def.name.toUpperCase()}`, 60, 16, 20, '#ffffff', 'left');
  text(ctx, `${b.def.name.toUpperCase()} · P2`, 1220, 16, 20, '#ffffff', 'right');
  drawHealthBar(ctx, 60, 28, 470, 26, a.hp, view.shownHp[0], true);
  drawHealthBar(ctx, 750, 28, 470, 26, b.hp, view.shownHp[1], false);

  circle(ctx, 640, 41, 32, 'rgba(10, 6, 18, 0.85)');
  ctx.strokeStyle = '#ffb347';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(640, 41, 32, 0, Math.PI * 2);
  ctx.stroke();
  text(ctx, String(timerSeconds(match)), 640, 42, 30, '#ffffff');

  for (let i = 0; i < 2; i += 1) {
    const cx = 60 + i * 24;
    circle(ctx, cx, 68, 8, a.roundsWon > i ? '#ffb347' : 'rgba(255,255,255,0.25)');
    const cx2 = 1220 - i * 24;
    circle(ctx, cx2, 68, 8, b.roundsWon > i ? '#ffb347' : 'rgba(255,255,255,0.25)');
  }

  // Meter bars at the bottom corners.
  for (const [f, x, label] of [
    [a, 60, 'P1 METER'],
    [b, 900, 'P2 METER'],
  ]) {
    text(ctx, label, x, 664, 13, 'rgba(255,255,255,0.6)', 'left');
    rr(ctx, x, 676, 320, 14, 5, 'rgba(10, 6, 18, 0.8)');
    const mw = (320 * f.meter) / 100;
    if (mw > 0) {
      rr(ctx, x, 678, mw, 10, 4, f.meter >= 50 ? f.def.accent : f.def.color);
    }
    if (f.meter >= 50) text(ctx, 'SPECIAL READY', x + 320, 664, 13, f.def.accent, 'right');
  }

  text(
    ctx,
    'P1: A/D move · W jump · F punch · G kick · H special  —  P2: ←/→ · ↑ · K/L/;  —  hold away to block · M mute',
    640,
    706,
    13,
    'rgba(255,255,255,0.5)',
  );
}

function drawAnnouncements(ctx, match) {
  if (match.phase === 'intro') {
    if (match.phaseTick < 55) outlineText(ctx, `ROUND ${match.round}`, 640, 250, 72, '#ffffff');
    else outlineText(ctx, 'FIGHT!', 640, 250, 84, '#ffb347');
  } else if (match.phase === 'roundEnd') {
    if (match.roundWinner >= 0) {
      const winner = match.fighters[match.roundWinner];
      if (match.roundEndHow === 'time') {
        outlineText(ctx, 'TIME UP', 640, 230, 72, '#ffffff');
      } else {
        outlineText(ctx, 'K.O.!', 640, 230, 84, '#ffb347');
      }
      text(ctx, `${winner.def.name.toUpperCase()} TAKES THE ROUND`, 640, 300, 26, '#ffffff');
    } else {
      outlineText(ctx, 'TIME UP', 640, 230, 72, '#ffffff');
      text(ctx, 'DRAW ROUND', 640, 300, 26, '#ffffff');
    }
  } else if (match.phase === 'matchEnd') {
    const winner = match.fighters[match.matchWinner];
    outlineText(ctx, `${winner.def.name.toUpperCase()} WINS!`, 640, 240, 80, '#ffb347');
    text(ctx, 'Press R for a rematch', 640, 310, 24, '#ffffff');
  }
}

export function createView(canvas) {
  const ctx = canvas.getContext('2d');
  const view = { sparks: [], shownHp: [100, 100], shake: 0 };

  function onEvent(event, match) {
    if (event.type === 'hit') {
      view.sparks.push({ x: event.x, y: event.y, tick: match.tick, color: '#ffd23f' });
      view.shake = 5;
    } else if (event.type === 'block') {
      view.sparks.push({ x: event.x, y: event.y, tick: match.tick, color: '#9fd8ff' });
      view.shake = 2;
    } else if (event.type === 'special') {
      view.sparks.push({ x: event.x, y: event.y, tick: match.tick, color: '#ffffff' });
    } else if (event.type === 'ko') {
      view.shake = 8;
    }
  }

  function drawSparks(tick) {
    view.sparks = view.sparks.filter((s) => tick - s.tick <= 14);
    for (const s of view.sparks) {
      const age = tick - s.tick;
      const alpha = 1 - age / 14;
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.strokeStyle = s.color;
      ctx.lineWidth = 3;
      for (let k = 0; k < 8; k += 1) {
        const angle = (k * Math.PI) / 4 + 0.4;
        const len = (14 - age) * 2.4;
        ctx.beginPath();
        ctx.moveTo(s.x, s.y);
        ctx.lineTo(s.x + Math.cos(angle) * len, s.y + Math.sin(angle) * len);
        ctx.stroke();
      }
      circle(ctx, s.x, s.y, Math.max(2, 9 - age * 0.6), s.color);
      ctx.restore();
    }
  }

  // scene: { screen, match, tick, p1sel, p2sel, mode, muted }
  function draw(scene) {
    const { screen, match, tick } = scene;
    ctx.save();
    ctx.clearRect(0, 0, VIEW.width, VIEW.height);
    drawBackground(ctx, tick);
    if (view.shake > 0.3) {
      ctx.translate(Math.sin(tick * 1.7) * view.shake, Math.cos(tick * 1.3) * view.shake * 0.6);
      view.shake *= 0.88;
    }

    if (screen === 'title') {
      drawTitle(ctx, scene);
    } else if (screen === 'select') {
      drawSelect(ctx, scene);
    } else if (match) {
      for (const f of match.fighters) drawFighter(ctx, f, tick);
      for (const p of match.projectiles) drawProjectile(ctx, p, tick);
      drawSparks(tick);
      drawHUD(ctx, match, view);
      drawAnnouncements(ctx, match);
    }
    ctx.restore();
  }

  function drawTitle(ctx, scene) {
    const tick = scene.tick;
    // The two fighters face off on the platform behind the title.
    const ember = {
      def: scene.match.fighters[0].def,
      x: 470,
      y: GROUND_Y,
      facing: 1,
      state: 'idle',
      frame: tick,
      index: 0,
    };
    const frost = {
      def: scene.match.fighters[1].def,
      x: 810,
      y: GROUND_Y,
      facing: -1,
      state: 'idle',
      frame: tick,
      index: 1,
    };
    drawFighter(ctx, ember, tick);
    drawFighter(ctx, frost, tick);
    outlineText(ctx, 'EMBER', 640, 150, 110, '#e8501a');
    outlineText(ctx, 'CLASH', 640, 250, 110, '#35c4e8');
    text(ctx, 'A TWO-PLAYER FIGHTING GAME', 640, 330, 22, '#ffffff');
    rr(ctx, 340, 380, 260, 64, 10, 'rgba(10, 6, 18, 0.75)');
    rr(ctx, 680, 380, 260, 64, 10, 'rgba(10, 6, 18, 0.75)');
    text(ctx, '1 — VS CPU', 470, 412, 24, '#ffb347');
    text(ctx, '2 — TWO PLAYERS', 810, 412, 24, '#35c4e8');
    text(ctx, 'Click a box or press 1 / 2', 640, 470, 16, 'rgba(255,255,255,0.65)');
    text(ctx, 'P1: A/D move · W jump · F punch · G kick · H special', 640, 620, 15, 'rgba(255,255,255,0.55)');
    text(ctx, 'P2: Arrow keys move · K punch · L kick · ; special · hold away to block', 640, 644, 15, 'rgba(255,255,255,0.55)');
    text(ctx, 'Built for make.fun — Ember vs Frost in the Cinder Arena', 640, 690, 13, 'rgba(255,255,255,0.4)');
  }

  function drawSelect(ctx, scene) {
    const tick = scene.tick;
    text(ctx, 'CHOOSE YOUR FIGHTER', 640, 90, 40, '#ffffff');
    const panels = [
      { x: 140, sel: scene.p1sel, label: 'PLAYER 1', keys: 'A / D to switch' },
      { x: 700, sel: scene.p2sel, label: 'PLAYER 2', keys: '← / → to switch' },
    ];
    for (const panel of panels) {
      rr(ctx, panel.x, 130, 440, 420, 14, 'rgba(10, 6, 18, 0.7)');
      ctx.strokeStyle = panel.sel.color;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.roundRect(panel.x, 130, 440, 420, 14);
      ctx.stroke();
      text(ctx, panel.label, panel.x + 220, 160, 20, 'rgba(255,255,255,0.7)');
      text(ctx, panel.sel.name.toUpperCase(), panel.x + 220, 210, 44, panel.sel.color);
      text(ctx, panel.sel.title, panel.x + 220, 246, 18, '#ffffff');
      const preview = {
        def: panel.sel,
        x: panel.x + 220,
        y: 470,
        facing: panel.x < 400 ? 1 : -1,
        state: 'idle',
        frame: tick,
        index: panel.x < 400 ? 0 : 1,
      };
      ctx.save();
      ctx.translate(preview.x, preview.y);
      ctx.scale(1.6, 1.6);
      ctx.translate(-preview.x, -preview.y);
      drawFighter(ctx, preview, tick);
      ctx.restore();
      text(ctx, panel.keys, panel.x + 220, 520, 15, 'rgba(255,255,255,0.6)');
    }
    text(ctx, 'ENTER — FIGHT!    ·    ESC — BACK', 640, 600, 22, '#ffb347');
  }

  return { draw, onEvent, view };
}

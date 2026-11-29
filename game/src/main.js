// Ember Clash — boot and the one loop. Input is read once per frame, the
// simulation advances in fixed 1/60 s steps (several in a slow frame, none
// in a fast one), and the renderer paints what is there. The game moves
// between three screens: title, fighter select, and the fight itself.
//
// ?shot=title|fight|special|ko (with &seed=N) stages one frozen frame of
// that scene for screenshots, then stops: no loop, no input.

import { VIEW } from './config.js';
import { FIGHTER_IDS, fighterDef } from './fighters.js';
import { aiInput, createMatch, stepMatch } from './sim.js';
import { createKeyboard } from './input.js';
import { createView } from './render.js';
import {
  ensureAudio,
  playBlock,
  playHit,
  playKO,
  playRound,
  playSpecial,
  toggleMute,
} from './audio.js';
import { stageShot } from './shots.js';

const canvas = document.getElementById('game');
canvas.width = VIEW.width;
canvas.height = VIEW.height;
const status = document.getElementById('status');
const view = createView(canvas);
const keyboard = createKeyboard();

const params = new URLSearchParams(location.search);
const seed = Number(params.get('seed') || '1') || 1;
const shotName = params.get('shot');

// Shot mode: stage one frozen frame and stop. Screenshots are taken from it.
if (shotName) {
  const { match, screen } = stageShot(shotName, seed);
  view.draw({
    screen,
    match,
    tick: match.tick,
    p1sel: fighterDef('ember'),
    p2sel: fighterDef('frost'),
    mode: 'cpu',
    muted: true,
  });
  status.textContent = `Ember Clash screenshot scene: ${shotName}.`;
} else {
  startInteractive();
}

function startInteractive() {
  let screen = 'title';
  let mode = 'cpu';
  let p1sel = 0;
  let p2sel = 1;
  let matchCount = 0;
  let match = createMatch(7, 'ember', 'frost');
  let tick = 0;
  let last = performance.now();
  let acc = 0;
  let lastPhase = match.phase;
  let lastRound = match.round;

  function startMatch() {
    matchCount += 1;
    match = createMatch(7 + matchCount * 13, FIGHTER_IDS[p1sel], FIGHTER_IDS[p2sel]);
    lastPhase = match.phase;
    lastRound = match.round;
    status.textContent = `Round 1. ${match.fighters[0].def.name} versus ${match.fighters[1].def.name}.`;
  }

  function canvasPoint(event) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((event.clientX - rect.left) / rect.width) * VIEW.width,
      y: ((event.clientY - rect.top) / rect.height) * VIEW.height,
    };
  }

  canvas.addEventListener('click', (event) => {
    ensureAudio();
    const p = canvasPoint(event);
    if (screen === 'title') {
      if (p.y >= 380 && p.y <= 444) {
        if (p.x >= 340 && p.x <= 600) {
          mode = 'cpu';
          screen = 'select';
        } else if (p.x >= 680 && p.x <= 940) {
          mode = '2p';
          screen = 'select';
        }
      }
    } else if (screen === 'select') {
      if (p.y >= 570 && p.y <= 630 && p.x >= 440 && p.x <= 840) {
        startMatch();
        screen = 'fight';
      }
    }
  });
  window.addEventListener('keydown', ensureAudio);
  window.addEventListener('pointerdown', ensureAudio);

  function frame(now) {
    requestAnimationFrame(frame);
    const dt = Math.min(100, now - last);
    last = now;
    tick += 1;

    if (screen === 'title') {
      if (keyboard.wasPressed('Digit1')) {
        mode = 'cpu';
        screen = 'select';
      } else if (keyboard.wasPressed('Digit2')) {
        mode = '2p';
        screen = 'select';
      }
    } else if (screen === 'select') {
      if (keyboard.wasPressed('KeyA')) p1sel = (p1sel + FIGHTER_IDS.length - 1) % FIGHTER_IDS.length;
      if (keyboard.wasPressed('KeyD')) p1sel = (p1sel + 1) % FIGHTER_IDS.length;
      if (keyboard.wasPressed('ArrowLeft')) p2sel = (p2sel + FIGHTER_IDS.length - 1) % FIGHTER_IDS.length;
      if (keyboard.wasPressed('ArrowRight')) p2sel = (p2sel + 1) % FIGHTER_IDS.length;
      if (keyboard.wasPressed('Enter')) {
        startMatch();
        screen = 'fight';
      } else if (keyboard.wasPressed('Escape')) {
        screen = 'title';
      }
    } else if (screen === 'fight') {
      if (keyboard.wasPressed('Escape')) {
        screen = 'title';
        match = createMatch(7, 'ember', 'frost');
      } else if (keyboard.wasPressed('KeyM')) {
        toggleMute();
      } else if (keyboard.wasPressed('KeyR') && match.phase === 'matchEnd') {
        startMatch();
      } else {
        acc += dt;
        const stepMs = 1000 / 60;
        const input1 = keyboard.readP1();
        const input2 = mode === 'cpu' ? aiInput(match, 1, false) : keyboard.readP2();
        let steps = 0;
        while (acc >= stepMs && steps < 5) {
          acc -= stepMs;
          steps += 1;
          stepMatch(match, input1, input2);
          for (const ev of match.events) {
            view.onEvent(ev, match);
            if (ev.type === 'hit') playHit();
            else if (ev.type === 'block') playBlock();
            else if (ev.type === 'special') playSpecial();
            else if (ev.type === 'ko') playKO();
            else if (ev.type === 'fight') playRound();
          }
        }
        if (steps === 5) acc = 0;
        if (match.phase !== lastPhase || match.round !== lastRound) {
          if (match.phase === 'roundEnd' && match.roundWinner >= 0) {
            status.textContent = `${match.fighters[match.roundWinner].def.name} takes round ${match.round}.`;
          } else if (match.phase === 'matchEnd') {
            status.textContent = `${match.fighters[match.matchWinner].def.name} wins the match. Press R for a rematch.`;
          } else if (match.phase === 'intro') {
            status.textContent = `Round ${match.round}.`;
          }
          lastPhase = match.phase;
          lastRound = match.round;
        }
      }
    }

    view.draw({
      screen,
      match,
      tick,
      p1sel: fighterDef(FIGHTER_IDS[p1sel]),
      p2sel: fighterDef(FIGHTER_IDS[p2sel]),
      mode,
      muted: false,
    });
    keyboard.endFrame();
  }
  requestAnimationFrame(frame);
}

// Ember Clash — screenshot scenes behind ?shot=title|fight|special|ko.
// Each scene plays the real rules forward from a fresh match with both
// fighters driven by the seeded CPU, so the frame is what a real match
// looks like and the same seed always gives the same frame.

import { aiInput, createMatch, stepMatch } from './sim.js';
import { emptyInput } from './input.js';

function runCpuTick(match, aggression) {
  stepMatch(match, aiInput(match, 0, aggression), aiInput(match, 1, aggression));
}

function runCpu(match, ticks, aggression) {
  for (let i = 0; i < ticks; i += 1) {
    if (match.phase === 'roundEnd' || match.phase === 'matchEnd') break;
    runCpuTick(match, aggression);
  }
}

// Skip the intro ("ROUND n" / "FIGHT!") so the fight is underway.
function skipIntro(match) {
  for (let i = 0; i < 100; i += 1) stepMatch(match, emptyInput(), emptyInput());
}

export function stageShot(name, seed) {
  const match = createMatch(seed, 'ember', 'frost');
  if (name === 'title') {
    return { match, screen: 'title' };
  }
  skipIntro(match);
  if (name === 'fight') {
    runCpu(match, 420, true);
    if (match.phase === 'roundEnd' || match.phase === 'matchEnd') {
      // A round already ended: stage a shorter, livelier exchange instead.
      const fresh = createMatch(seed, 'ember', 'frost');
      skipIntro(fresh);
      runCpu(fresh, 240, true);
      return { match: fresh, screen: 'fight' };
    }
    return { match, screen: 'fight' };
  }
  if (name === 'special') {
    // Full meters so both fighters throw their special early.
    match.fighters[0].meter = 100;
    match.fighters[1].meter = 100;
    for (let i = 0; i < 900; i += 1) {
      runCpuTick(match, true);
      if (match.projectiles.length > 0) {
        // Let the projectile fly out to mid-arena for the shot.
        for (let j = 0; j < 20; j += 1) runCpuTick(match, true);
        break;
      }
      if (match.phase !== 'fight') break;
    }
    return { match, screen: 'fight' };
  }
  if (name === 'ko') {
    // Play until a round ends by knockout (or timeout as a fallback).
    for (let i = 0; i < 7200; i += 1) {
      runCpuTick(match, true);
      if (match.phase === 'roundEnd' || match.phase === 'matchEnd') break;
    }
    return { match, screen: 'fight' };
  }
  return { match, screen: 'fight' };
}

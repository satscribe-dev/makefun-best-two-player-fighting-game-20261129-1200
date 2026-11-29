// Ember Clash — shared constants. One clear job: the numbers every other
// module reads, so tuning the game means editing this file only.

// The canvas is 1280x720 in game coordinates; CSS scales it to the window.
export const VIEW = { width: 1280, height: 720 };
// The floor line fighters stand on.
export const GROUND_Y = 580;
// How far left and right a fighter may walk.
export const ARENA = { left: 70, right: 1210 };
// Fixed simulation step: 60 ticks a second, always.
export const STEP = 1 / 60;
// A round lasts 60 seconds; first to 2 round wins takes the match.
export const ROUND_TIME_SECONDS = 60;
export const ROUNDS_TO_WIN = 2;
// Downward pull while airborne, in pixels per tick squared.
export const GRAVITY = 0.8;
// Intro: "ROUND n" for 55 ticks, then "FIGHT!" for 45.
export const INTRO_TICKS = 100;
// How long the round-end card stays up before the next round.
export const ROUND_END_TICKS = 150;
// Hitstop freeze, in ticks, is set per move (see fighters.js).

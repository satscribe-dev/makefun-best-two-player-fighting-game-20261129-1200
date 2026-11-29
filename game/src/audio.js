// Ember Clash — sound effects. One clear job: tiny synthesized sounds
// (no audio files, no network). Everything is made with the Web Audio API
// on first use; silence is always safe if audio is unavailable or muted.

let audio = null;
let muted = false;

export function ensureAudio() {
  if (!audio) {
    try {
      const Ctor = window.AudioContext || window.webkitAudioContext;
      audio = Ctor ? new Ctor() : null;
    } catch {
      audio = null;
    }
  }
  if (audio && audio.state === 'suspended') audio.resume();
}

export function toggleMute() {
  muted = !muted;
  return muted;
}

function tone(freq, dur, type, gain, slideTo) {
  if (!audio || muted) return;
  try {
    const t = audio.currentTime;
    const osc = audio.createOscillator();
    const g = audio.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(30, slideTo), t + dur);
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    osc.connect(g);
    g.connect(audio.destination);
    osc.start(t);
    osc.stop(t + dur + 0.02);
  } catch {
    // Sound is garnish: never let it break the game.
  }
}

function noiseBurst(dur, gain, cutoff) {
  if (!audio || muted) return;
  try {
    const t = audio.currentTime;
    const len = Math.max(1, Math.floor(audio.sampleRate * dur));
    const buf = audio.createBuffer(1, len, audio.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = audio.createBufferSource();
    src.buffer = buf;
    const filter = audio.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = cutoff;
    const g = audio.createGain();
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    src.connect(filter);
    filter.connect(g);
    g.connect(audio.destination);
    src.start(t);
  } catch {
    // Sound is garnish: never let it break the game.
  }
}

export function playHit() {
  noiseBurst(0.08, 0.22, 900);
  tone(160, 0.08, 'square', 0.1, 60);
}

export function playBlock() {
  tone(1250, 0.05, 'square', 0.07);
}

export function playSpecial() {
  tone(300, 0.25, 'sawtooth', 0.09, 950);
}

export function playKO() {
  noiseBurst(0.4, 0.28, 420);
  tone(80, 0.4, 'sine', 0.18, 38);
}

export function playRound() {
  tone(660, 0.12, 'square', 0.09);
}

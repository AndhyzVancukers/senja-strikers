// audio.js — every sound is synthesised with WebAudio: no audio files.
// One job: kicks, whistles, bounces and the crowd, all from oscillators and noise.
let ctx = null;
let muted = false;
let crowdGain = null;
let crowdSrc = null;

function ac() {
  if (!ctx) {
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      ctx = new AC();
    } catch { return null; }
  }
  if (ctx.state === 'suspended') ctx.resume().catch(() => {});
  return ctx;
}

/** Call from the first user gesture so the browser allows sound. */
export function unlockAudio() { ac(); startCrowd(); }

export function isMuted() { return muted; }
export function toggleMute() {
  muted = !muted;
  if (crowdGain) crowdGain.gain.value = muted ? 0 : 0.05;
  return muted;
}

function noiseBuffer(c, seconds) {
  const buf = c.createBuffer(1, c.sampleRate * seconds, c.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  return buf;
}

function thump(c, freqFrom, freqTo, dur, vol) {
  const o = c.createOscillator();
  const g = c.createGain();
  o.type = 'sine';
  o.frequency.setValueAtTime(freqFrom, c.currentTime);
  o.frequency.exponentialRampToValueAtTime(Math.max(20, freqTo), c.currentTime + dur);
  g.gain.setValueAtTime(vol, c.currentTime);
  g.gain.exponentialRampToValueAtTime(0.001, c.currentTime + dur);
  o.connect(g).connect(c.destination);
  o.start(); o.stop(c.currentTime + dur + 0.02);
}

function noiseBurst(c, dur, vol, filterFreq) {
  const src = c.createBufferSource();
  src.buffer = noiseBuffer(c, dur);
  const f = c.createBiquadFilter();
  f.type = 'bandpass'; f.frequency.value = filterFreq; f.Q.value = 0.8;
  const g = c.createGain();
  g.gain.setValueAtTime(vol, c.currentTime);
  g.gain.exponentialRampToValueAtTime(0.001, c.currentTime + dur);
  src.connect(f).connect(g).connect(c.destination);
  src.start();
}

/** A kick: low thump plus a short noise snap. `power` 0..1 scales it. */
export function playKick(power = 0.6) {
  if (muted) return;
  const c = ac(); if (!c) return;
  thump(c, 170, 55, 0.14, 0.25 + 0.5 * power);
  noiseBurst(c, 0.05, 0.12 + 0.2 * power, 2400);
}

/** A soft pass: a lighter thump, one octave up from a kick. */
export function playPass() {
  if (muted) return;
  const c = ac(); if (!c) return;
  thump(c, 260, 130, 0.09, 0.22);
}

/** Ball bouncing off a post or the touchline. */
export function playBounce() {
  if (muted) return;
  const c = ac(); if (!c) return;
  thump(c, 320, 180, 0.06, 0.14);
}

/** Referee's whistle: two peeps, the second longer. */
export function playWhistle(long = false) {
  if (muted) return;
  const c = ac(); if (!c) return;
  const peep = (t0, dur) => {
    const o = c.createOscillator();
    const g = c.createGain();
    o.type = 'square';
    o.frequency.setValueAtTime(2150, t0);
    o.frequency.linearRampToValueAtTime(2350, t0 + dur * 0.5);
    o.frequency.linearRampToValueAtTime(2150, t0 + dur);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(0.10, t0 + 0.02);
    g.gain.setValueAtTime(0.10, t0 + dur - 0.03);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(g).connect(c.destination);
    o.start(t0); o.stop(t0 + dur + 0.02);
  };
  const now = c.currentTime;
  peep(now, 0.22);
  peep(now + 0.32, long ? 0.9 : 0.35);
}

/** The crowd erupts: a swelling band of noise, louder for a home goal. */
export function playCheer(big = true) {
  if (muted) return;
  const c = ac(); if (!c) return;
  const dur = big ? 2.2 : 1.2;
  const src = c.createBufferSource();
  src.buffer = noiseBuffer(c, dur);
  const f = c.createBiquadFilter();
  f.type = 'bandpass'; f.frequency.value = 900; f.Q.value = 0.4;
  const g = c.createGain();
  const now = c.currentTime;
  g.gain.setValueAtTime(0.001, now);
  g.gain.exponentialRampToValueAtTime(big ? 0.5 : 0.3, now + 0.18);
  g.gain.exponentialRampToValueAtTime(0.001, now + dur);
  src.connect(f).connect(g).connect(c.destination);
  src.start(now);
  // A few scattered claps on top.
  for (let i = 0; i < 7; i++) {
    setTimeout(() => noiseBurst(c, 0.04, 0.10, 3000), 120 + Math.random() * 900);
  }
}

/** Low crowd murmur under the whole match; starts on first unlock. */
export function startCrowd() {
  const c = ac(); if (!c || crowdSrc) return;
  crowdSrc = c.createBufferSource();
  crowdSrc.buffer = noiseBuffer(c, 2);
  crowdSrc.loop = true;
  const f = c.createBiquadFilter();
  f.type = 'lowpass'; f.frequency.value = 420;
  crowdGain = c.createGain();
  crowdGain.gain.value = muted ? 0 : 0.05;
  crowdSrc.connect(f).connect(crowdGain).connect(c.destination);
  crowdSrc.start();
}

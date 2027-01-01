// Lightweight Web Audio API sound effects + 10 unique 5-second IPL franchise anthems
// (zero copyright risk, instant 0ms playback, ₹0 bandwidth!).
// Optional: drop a custom MP3 at `frontend/public/audio/teams/<code>.mp3` (e.g. `csk.mp3`)
// and it will automatically play that file for 5 seconds instead of the built-in anthem!

let audioCtx = null;
let activeAnthemNodes = [];
let activeAnthemAudio = null;
let activeAnthemTimer = null;

function getCtx() {
  if (typeof window === 'undefined') return null;
  if (!audioCtx) {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return null;
    audioCtx = new AudioCtx();
  }
  if (audioCtx.state === 'suspended') {
    audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

export const TEAM_ANTHEMS = {
  CSK:  { title: 'Whistle Podu',          mood: 'whistle', tempo: 128, notes: [1046.5, 1174.7, 1318.5, 1174.7, 1046.5, 880, 1046.5, 1318.5, 1568, 1318.5] },
  MI:   { title: 'Duniya Hila Denge Hum', mood: 'brass',   tempo: 124, notes: [293.7, 293.7, 349.2, 440, 392, 349.2, 440, 523.3, 440, 587.3] },
  RCB:  { title: 'Play Bold',             mood: 'rock',    tempo: 132, notes: [329.6, 392, 440, 493.9, 523.3, 493.9, 440, 392, 493.9, 659.3] },
  KKR:  { title: 'Korbo Lorbo Jeetbo Re', mood: 'royal',   tempo: 118, notes: [261.6, 311.1, 392, 466.2, 392, 523.3, 466.2, 392, 523.3, 622.3] },
  SRH:  { title: 'Orange Army Anthem',    mood: 'trumpet', tempo: 130, notes: [349.2, 440, 523.3, 698.5, 659.3, 587.3, 523.3, 587.3, 698.5, 784] },
  RR:   { title: 'Halla Bol',             mood: 'march',   tempo: 126, notes: [392, 392, 493.9, 587.3, 659.3, 587.3, 493.9, 587.3, 784, 784] },
  DC:   { title: 'Roar Macha',            mood: 'roar',    tempo: 132, notes: [246.9, 293.7, 370, 440, 370, 493.9, 440, 370, 493.9, 587.3] },
  PBKS: { title: 'Sadda Punjab',          mood: 'bhangra', tempo: 142, notes: [523.3, 587.3, 659.3, 587.3, 784, 659.3, 587.3, 659.3, 880, 784] },
  GT:   { title: 'Aava De',               mood: 'garba',   tempo: 138, notes: [440, 493.9, 554.4, 659.3, 554.4, 493.9, 587.3, 659.3, 740, 880] },
  LSG:  { title: 'Ab Apni Baari Hai',     mood: 'edm',     tempo: 134, notes: [392, 493.9, 587.3, 784, 659.3, 587.3, 493.9, 587.3, 784, 987.8] },
};

export function getTeamAnthemMeta(codeOrId = '') {
  const key = String(codeOrId || '').toUpperCase();
  return TEAM_ANTHEMS[key] || { title: 'Team Anthem!', mood: 'brass', tempo: 128, notes: TEAM_ANTHEMS.CSK.notes };
}

export function stopTeamAnthem() {
  if (activeAnthemTimer) {
    clearTimeout(activeAnthemTimer);
    activeAnthemTimer = null;
  }
  if (activeAnthemAudio) {
    try {
      activeAnthemAudio.pause();
      activeAnthemAudio.currentTime = 0;
    } catch { /* ignore */ }
    activeAnthemAudio = null;
  }
  for (const n of activeAnthemNodes) {
    try { n.stop?.(); } catch { /* ignore */ }
    try { n.disconnect?.(); } catch { /* ignore */ }
  }
  activeAnthemNodes = [];
}

function scheduleKick(ctx, t, vol = 0.28) {
  const osc = ctx.createOscillator();
  const g = ctx.createGain();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(145, t);
  osc.frequency.exponentialRampToValueAtTime(42, t + 0.14);
  g.gain.setValueAtTime(vol, t);
  g.gain.exponentialRampToValueAtTime(0.001, t + 0.22);
  osc.connect(g);
  g.connect(ctx.destination);
  osc.start(t);
  osc.stop(t + 0.23);
  activeAnthemNodes.push(osc, g);
}

function scheduleClap(ctx, noiseBuf, t, vol = 0.08) {
  const src = ctx.createBufferSource();
  src.buffer = noiseBuf;
  const filter = ctx.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.setValueAtTime(1900, t);
  filter.Q.setValueAtTime(1.4, t);
  const g = ctx.createGain();
  g.gain.setValueAtTime(vol, t);
  g.gain.exponentialRampToValueAtTime(0.001, t + 0.11);
  src.connect(filter);
  filter.connect(g);
  g.connect(ctx.destination);
  src.start(t);
  src.stop(t + 0.12);
  activeAnthemNodes.push(src, filter, g);
}

function createNoiseBuffer(ctx, durationSec = 0.2) {
  const sampleCount = Math.floor(ctx.sampleRate * durationSec);
  const buf = ctx.createBuffer(1, sampleCount, ctx.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < sampleCount; i++) {
    data[i] = Math.random() * 2 - 1;
  }
  return buf;
}

function scheduleCrowdCheer(ctx, start, dur = 4.6) {
  const buf = createNoiseBuffer(ctx, Math.min(2.2, dur));
  const src = ctx.createBufferSource();
  src.buffer = buf;
  src.loop = true;
  const filter = ctx.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.setValueAtTime(850, start);
  filter.Q.setValueAtTime(0.65, start);
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.001, start);
  g.gain.linearRampToValueAtTime(0.045, start + 0.25);
  g.gain.setValueAtTime(0.04, start + dur - 0.9);
  g.gain.exponentialRampToValueAtTime(0.001, start + dur);
  src.connect(filter);
  filter.connect(g);
  g.connect(ctx.destination);
  src.start(start);
  src.stop(start + dur + 0.05);
  activeAnthemNodes.push(src, filter, g);
}

function playSynthAnthem(teamCode) {
  const ctx = getCtx();
  if (!ctx) return;

  const meta = getTeamAnthemMeta(teamCode);
  const now = ctx.currentTime;
  const beat = 60 / meta.tempo;
  const noiseBuf = createNoiseBuffer(ctx, 0.14);

  // Opening gavel impact + stadium crowd roar bed (~5.0s)
  scheduleKick(ctx, now, 0.36);
  scheduleCrowdCheer(ctx, now + 0.04, 4.75);

  // Pick lead timbre matching each franchise's signature vibe
  const leadType =
    meta.mood === 'whistle'
      ? 'sine'
      : meta.mood === 'rock' || meta.mood === 'roar'
      ? 'sawtooth'
      : meta.mood === 'edm' || meta.mood === 'bhangra'
      ? 'square'
      : 'triangle';

  // Play energetic 5-second rhythmic drum pattern (dhol / stadium clap!)
  const totalBeats = Math.floor(4.8 / beat);
  for (let i = 0; i < totalBeats; i++) {
    const t = now + 0.12 + i * beat;
    if (t > now + 4.85) break;
    scheduleKick(ctx, t, i % 4 === 0 ? 0.24 : 0.16);
    if (meta.mood === 'bhangra' || meta.mood === 'garba') {
      // Syncopated double-dhol hit
      scheduleKick(ctx, t + beat * 0.5, 0.12);
    }
    if (i % 2 === 1) {
      scheduleClap(ctx, noiseBuf, t, 0.075);
    }
  }

  // Play catchy 10-note franchise anthem melody twice inside 5 seconds
  const noteStep = Math.min(0.42, 4.4 / meta.notes.length);
  meta.notes.forEach((freq, idx) => {
    const start = now + 0.12 + idx * noteStep;
    const dur = idx === meta.notes.length - 1 ? Math.max(0.55, 4.95 - (start - now)) : noteStep * 0.88;

    const osc = ctx.createOscillator();
    const filter = ctx.createBiquadFilter();
    const g = ctx.createGain();

    osc.type = leadType;
    osc.frequency.setValueAtTime(freq, start);
    if (meta.mood === 'whistle') {
      // Iconic stadium whistle vibrato scoop!
      osc.frequency.linearRampToValueAtTime(freq * 1.03, start + dur * 0.4);
      osc.frequency.linearRampToValueAtTime(freq, start + dur * 0.85);
    }

    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(meta.mood === 'whistle' ? 3200 : 1850, start);

    const peak = meta.mood === 'whistle' ? 0.19 : meta.mood === 'edm' ? 0.11 : 0.15;
    g.gain.setValueAtTime(0.001, start);
    g.gain.linearRampToValueAtTime(peak, start + 0.025);
    g.gain.setValueAtTime(peak * 0.85, start + dur * 0.65);
    g.gain.exponentialRampToValueAtTime(0.001, start + dur);

    osc.connect(filter);
    filter.connect(g);
    g.connect(ctx.destination);
    osc.start(start);
    osc.stop(start + dur + 0.04);
    activeAnthemNodes.push(osc, filter, g);

    // Rich harmonic fifth/octave bass chord on strong beats
    if (idx % 2 === 0) {
      const bass = ctx.createOscillator();
      const bg = ctx.createGain();
      bass.type = 'triangle';
      bass.frequency.setValueAtTime(freq / (meta.mood === 'whistle' ? 4 : 2), start);
      bg.gain.setValueAtTime(0.001, start);
      bg.gain.linearRampToValueAtTime(0.09, start + 0.03);
      bg.gain.exponentialRampToValueAtTime(0.001, start + dur * 1.4);
      bass.connect(bg);
      bg.connect(ctx.destination);
      bass.start(start);
      bass.stop(start + dur * 1.45);
      activeAnthemNodes.push(bass, bg);
    }
  });

  activeAnthemTimer = setTimeout(() => {
    stopTeamAnthem();
  }, 5100);
}

const customMp3Availability = new Map(); // code -> true | false

/**
 * Unlocks Web Audio API cleanly on the first user click/tap/keypress so
 * team celebration anthems ALWAYS play loudly right after SOLD on all browsers!
 */
export function unlockAudio() {
  const ctx = getCtx();
  if (ctx && ctx.state === 'suspended') {
    ctx.resume().catch(() => {});
  }
}

/**
 * Play a 5-second franchise celebration anthem whenever a team signs a player!
 * Verifies with HEAD + `content-type: audio/*` before playing `/audio/teams/<code>.mp3`
 * (crucial because SPA fallback returns 200 text/html when no MP3 is uploaded!),
 * then cleanly plays the team's punchy built-in 5-second stadium anthem.
 */
export async function playTeamAnthem(teamCode = '') {
  if (typeof window === 'undefined') return;
  stopTeamAnthem();
  unlockAudio();

  const code = String(teamCode || '').toLowerCase().trim();
  if (!code) {
    playGavelSold();
    return;
  }

  let hasCustomMp3 = customMp3Availability.get(code);
  if (hasCustomMp3 === undefined) {
    try {
      const check = await fetch(`/audio/teams/${code}.mp3`, { method: 'HEAD' });
      const ct = (check.headers.get('content-type') || '').toLowerCase();
      hasCustomMp3 = check.ok && ct.startsWith('audio/');
    } catch {
      hasCustomMp3 = false;
    }
    customMp3Availability.set(code, hasCustomMp3);
  }

  if (hasCustomMp3) {
    try {
      const audio = new Audio(`/audio/teams/${code}.mp3`);
      audio.volume = 0.8;
      activeAnthemAudio = audio;
      await audio.play();
      activeAnthemTimer = setTimeout(() => stopTeamAnthem(), 5000);
      return;
    } catch {
      activeAnthemAudio = null;
    }
  }

  playSynthAnthem(teamCode);
}

export function playBidSound(isUser = false) {
  const ctx = getCtx();
  if (!ctx) return;
  const now = ctx.currentTime;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = 'triangle';
  osc.frequency.setValueAtTime(isUser ? 660 : 490, now);
  osc.frequency.exponentialRampToValueAtTime(isUser ? 880 : 600, now + 0.08);
  gain.gain.setValueAtTime(0.001, now);
  gain.gain.linearRampToValueAtTime(isUser ? 0.14 : 0.08, now + 0.01);
  gain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(now);
  osc.stop(now + 0.2);
}

export function playRaceBeep(isGo = false) {
  const ctx = getCtx();
  if (!ctx) return;
  const now = ctx.currentTime;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = isGo ? 'sawtooth' : 'square';
  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.setValueAtTime(isGo ? 2800 : 1400, now);

  if (isGo) {
    // High bright racing-game GREEN LAUNCH tone!
    osc.frequency.setValueAtTime(880, now);
    osc.frequency.exponentialRampToValueAtTime(1046.5, now + 0.08);
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.14, now + 0.015);
    gain.gain.setValueAtTime(0.12, now + 0.35);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.62);
    osc.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.64);
  } else {
    // Crisp F1 / arcade racing RED LIGHT beep
    osc.frequency.setValueAtTime(440, now);
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.11, now + 0.01);
    gain.gain.setValueAtTime(0.09, now + 0.14);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
    osc.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.24);
  }
}

export function playWarningTick() {
  const ctx = getCtx();
  if (!ctx) return;
  const now = ctx.currentTime;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(980, now);
  gain.gain.setValueAtTime(0.05, now);
  gain.gain.exponentialRampToValueAtTime(0.001, now + 0.06);
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(now);
  osc.stop(now + 0.07);
}

export function playGavelSold() {
  const ctx = getCtx();
  if (!ctx) return;
  const now = ctx.currentTime;

  const thump = ctx.createOscillator();
  const thumpGain = ctx.createGain();
  thump.type = 'sine';
  thump.frequency.setValueAtTime(160, now);
  thump.frequency.exponentialRampToValueAtTime(42, now + 0.14);
  thumpGain.gain.setValueAtTime(0.32, now);
  thumpGain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
  thump.connect(thumpGain);
  thumpGain.connect(ctx.destination);
  thump.start(now);
  thump.stop(now + 0.24);

  [523.25, 659.25, 783.99].forEach((freq, idx) => {
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'triangle';
    const start = now + 0.08 + idx * 0.05;
    osc.frequency.setValueAtTime(freq, start);
    g.gain.setValueAtTime(0.001, start);
    g.gain.linearRampToValueAtTime(0.09, start + 0.02);
    g.gain.exponentialRampToValueAtTime(0.001, start + 0.55);
    osc.connect(g);
    g.connect(ctx.destination);
    osc.start(start);
    osc.stop(start + 0.6);
  });
}

export function playUnsoldSound() {
  const ctx = getCtx();
  if (!ctx) return;
  const now = ctx.currentTime;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = 'sawtooth';
  osc.frequency.setValueAtTime(220, now);
  osc.frequency.linearRampToValueAtTime(140, now + 0.28);
  gain.gain.setValueAtTime(0.05, now);
  gain.gain.exponentialRampToValueAtTime(0.001, now + 0.32);
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(now);
  osc.stop(now + 0.35);
}

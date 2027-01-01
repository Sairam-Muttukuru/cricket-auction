import { useEffect, useMemo, useRef, useState } from 'react';
import { INR_CRORE, formatInr } from '@cricket-auction/shared';

const POSE_LIST = [
  { key: 'idle', src: '/images/auctioneer/idle.jpg', alt: 'Auctioneer ready' },
  { key: 'bidding', src: '/images/auctioneer/bidding.jpg', alt: 'Auctioneer calling bid' },
  { key: 'urgent', src: '/images/auctioneer/urgent.jpg', alt: 'Auctioneer final call' },
  { key: 'sold', src: '/images/auctioneer/sold.jpg', alt: 'Auctioneer hammer down sold' },
];

const POSE_META = {
  idle: { badge: 'ON STAGE', badgeCls: 'border-[#94b3e0]/35 bg-[#060a14]/80 text-[#cbd5e1]', ring: '#dfb462' },
  bidding: { badge: 'BID LIVE', badgeCls: 'border-[#dfb462]/50 bg-[#dfb462]/20 text-[#f6e2b3]', ring: '#dfb462' },
  urgent: { badge: 'FINAL CALL', badgeCls: 'border-rose-400/55 bg-rose-500/20 text-rose-200', ring: '#fb7185' },
  sold: { badge: 'SOLD', badgeCls: 'border-emerald-400/55 bg-emerald-500/20 text-emerald-200', ring: '#10b981' },
};

// Track active Gemini Studio TTS audio element so lines never overlap
let activeTtsAudio = null;
let activeTtsAbort = null;
let geminiTtsAvailable = true; // Auto-flips false if server returns 204 (no GEMINI_API_KEY)
const clientAudioCache = new Map(); // text -> Blob objectURL

function stopAllSpeech() {
  if (activeTtsAbort) {
    try { activeTtsAbort.abort(); } catch { /* ignore */ }
    activeTtsAbort = null;
  }
  if (activeTtsAudio) {
    try {
      activeTtsAudio.pause();
      activeTtsAudio.currentTime = 0;
    } catch { /* ignore */ }
    activeTtsAudio = null;
  }
  try {
    window.speechSynthesis?.cancel();
  } catch { /* ignore */ }
}

/**
 * Picks the most human-sounding neural/online female English voice in the browser
 * as fallback when Gemini Studio TTS key isn't configured yet.
 */
function pickNaturalFemaleVoice() {
  if (typeof window === 'undefined' || !window.speechSynthesis) return null;
  const voices = window.speechSynthesis.getVoices() || [];
  if (!voices.length) return null;

  const scoreVoice = (v) => {
    const name = (v.name || '').toLowerCase();
    const lang = (v.lang || '').toLowerCase();
    if (!lang.startsWith('en')) return -1;

    let score = 0;
    if (name.includes('natural')) score += 65;
    if (name.includes('neural')) score += 60;
    if (name.includes('online')) score += 50;
    if (name.includes('enhanced') || name.includes('premium')) score += 45;
    if (name.includes('google uk english female')) score += 52;
    if (name.includes('google us english')) score += 35;

    if (lang === 'en-in') score += 34;
    else if (lang === 'en-gb') score += 28;
    else if (lang === 'en-au') score += 20;
    else if (lang === 'en-us') score += 16;

    const femaleHints = ['neerja', 'swara', 'sonia', 'libby', 'maisie', 'natasha', 'serena', 'kate', 'aria', 'jenny', 'ava', 'samantha', 'female'];
    if (femaleHints.some((h) => name.includes(h))) score += 26;

    // Heavily avoid legacy robotic voices
    if (name.includes('espeak') || name.includes('david') || name.includes('mark') || name.includes('zira') || name.includes('heera')) score -= 35;

    return score;
  };

  const ranked = voices
    .map((v) => ({ v, score: scoreVoice(v) }))
    .filter((x) => x.score >= 0)
    .sort((a, b) => b.score - a.score);

  return ranked[0]?.v || null;
}

function speakBrowserFallback(text) {
  if (typeof window === 'undefined' || !window.speechSynthesis || !text) return;
  try {
    const utter = new SpeechSynthesisUtterance(text);
    const voice = pickNaturalFemaleVoice();
    if (voice) utter.voice = voice;
    utter.rate = 0.96;
    utter.pitch = 1.0;
    utter.volume = 0.85;
    window.speechSynthesis.speak(utter);
  } catch { /* ignore */ }
}

/**
 * Plays a lifelike human female voice via `/api/tts` (Gemini Studio Voice `Kore`,
 * cached server & client side). If `GEMINI_API_KEY` isn't configured on the server,
 * gracefully falls back to the browser's best Natural/Neural female voice.
 */
async function speakNatural(text) {
  if (typeof window === 'undefined' || !text) return;
  stopAllSpeech();

  // Fast client blob cache hit
  if (clientAudioCache.has(text)) {
    const audio = new Audio(clientAudioCache.get(text));
    audio.volume = 0.9;
    activeTtsAudio = audio;
    audio.play().catch(() => {});
    return;
  }

  if (geminiTtsAvailable) {
    try {
      const controller = new AbortController();
      activeTtsAbort = controller;
      const res = await fetch(`/api/tts?voice=Kore&text=${encodeURIComponent(text)}`, {
        signal: controller.signal,
      });
      if (activeTtsAbort === controller) activeTtsAbort = null;

      if (res.status === 200 && (res.headers.get('content-type') || '').includes('audio')) {
        const blob = await res.blob();
        const objUrl = URL.createObjectURL(blob);
        if (clientAudioCache.size > 40) {
          const oldest = clientAudioCache.keys().next().value;
          URL.revokeObjectURL(clientAudioCache.get(oldest));
          clientAudioCache.delete(oldest);
        }
        clientAudioCache.set(text, objUrl);
        const audio = new Audio(objUrl);
        audio.volume = 0.9;
        activeTtsAudio = audio;
        await audio.play().catch(() => {});
        return;
      }

      if (res.status === 204) {
        // Server has no GEMINI_API_KEY yet — switch smoothly to browser fallback
        geminiTtsAvailable = false;
      }
    } catch (e) {
      if (e?.name === 'AbortError') return;
    }
  }

  speakBrowserFallback(text);
}

function spokenAmount(amount = 0) {
  const cr = Math.floor(amount / INR_CRORE);
  const remLakhs = Math.round((amount % INR_CRORE) / 100000);
  if (cr > 0 && remLakhs > 0) return `${cr} crore ${remLakhs} lakh`;
  if (cr > 0) return `${cr} crore`;
  return `${remLakhs} lakh`;
}

function buildAuctioneerLine({
  mode,
  playerName,
  basePrice,
  currentBid,
  minNextBid,
  teamCode,
  soldPrice,
  timeLeftSec,
  bidCount,
}) {
  if (mode === 'sold') {
    return {
      text: `Sold. ${playerName} to ${teamCode} for ${formatInr(soldPrice)}.`,
      spoken: `Sold! ${playerName} to ${teamCode} for ${spokenAmount(soldPrice)}.`,
      key: `sold-${playerName}-${teamCode}-${soldPrice}`,
    };
  }
  if (mode === 'unsold') {
    return {
      text: `${playerName} remains unsold.`,
      spoken: `Unsold. ${playerName}.`,
      key: `unsold-${playerName}`,
    };
  }
  if (mode === 'urgent') {
    if (timeLeftSec <= 2) {
      return {
        text: `Final call — ${formatInr(currentBid)} with ${teamCode}.`,
        spoken: `Final call. ${spokenAmount(currentBid)} with ${teamCode}.`,
        key: `final-${playerName}-${currentBid}-${teamCode}`,
      };
    }
    return {
      text: `Fair warning. ${formatInr(currentBid)} with ${teamCode}.`,
      spoken: `Fair warning. ${spokenAmount(currentBid)} with ${teamCode}.`,
      key: `warn-${playerName}-${currentBid}-${teamCode}`,
    };
  }
  if (mode === 'bidding') {
    const highWar = currentBid >= 10 * INR_CRORE;
    if (highWar) {
      return {
        text: `${formatInr(currentBid)} with ${teamCode}. Next bid ${formatInr(minNextBid)}.`,
        spoken: `${spokenAmount(currentBid)} with ${teamCode}.`,
        key: `bid-${playerName}-${currentBid}-${teamCode}`,
      };
    }
    const templates = [
      {
        text: `${formatInr(currentBid)}, ${teamCode}. Looking for ${formatInr(minNextBid)}.`,
        spoken: `${spokenAmount(currentBid)}, ${teamCode}.`,
      },
      {
        text: `${formatInr(currentBid)} with ${teamCode}. Moving to ${formatInr(minNextBid)}.`,
        spoken: `${spokenAmount(currentBid)} with ${teamCode}.`,
      },
      {
        text: `${teamCode} holds ${formatInr(currentBid)}. Next is ${formatInr(minNextBid)}.`,
        spoken: `${teamCode} at ${spokenAmount(currentBid)}.`,
      },
    ];
    const pick = templates[Math.max(0, bidCount - 1) % templates.length];
    return {
      text: pick.text,
      spoken: pick.spoken,
      key: `bid-${playerName}-${currentBid}-${teamCode}`,
    };
  }
  return {
    text: `${playerName}. Base price ${formatInr(basePrice)}.`,
    spoken: `${playerName}. Base price ${spokenAmount(basePrice)}.`,
    key: `idle-${playerName}`,
  };
}

/**
 * Composed, broadcast-grade live auctioneer corner inside the player spotlight card.
 * Uses Gemini Studio natural human voice (`/api/tts`) with seamless Edge/Chrome Neural fallback.
 */
export function LiveAuctioneer({
  activePlayer,
  activeLot,
  highestTeam,
  minNextBid,
  timeLeftSec,
  lastResult,
  soundOn = true,
}) {
  const [voiceEnabled, setVoiceEnabled] = useState(true);
  const lastSpokenKeyRef = useRef('');

  useEffect(() => {
    if (typeof window === 'undefined' || !window.speechSynthesis) return;
    window.speechSynthesis.getVoices();
    const onVoices = () => window.speechSynthesis.getVoices();
    window.speechSynthesis.addEventListener?.('voiceschanged', onVoices);
    return () => window.speechSynthesis.removeEventListener?.('voiceschanged', onVoices);
  }, []);

  const mode = useMemo(() => {
    if (!activeLot && lastResult?.type === 'sold') return 'sold';
    if (!activeLot && (lastResult?.type === 'unsold' || lastResult?.type === 'passed')) return 'unsold';
    if (activeLot && highestTeam && timeLeftSec > 0 && timeLeftSec <= 5) return 'urgent';
    if (activeLot && highestTeam) return 'bidding';
    return 'idle';
  }, [activeLot, highestTeam, lastResult, timeLeftSec]);

  const poseKey = mode === 'unsold' ? 'idle' : mode;
  const meta = POSE_META[poseKey] || POSE_META.idle;
  const accent = highestTeam?.color || meta.ring;

  const line = useMemo(() => {
    if (!activeLot && lastResult) {
      return buildAuctioneerLine({
        mode: lastResult.type === 'sold' ? 'sold' : 'unsold',
        playerName: lastResult.playerName || 'this player',
        teamCode: lastResult.teamCode || '',
        soldPrice: lastResult.price || 0,
      });
    }
    return buildAuctioneerLine({
      mode,
      playerName: activePlayer?.name || 'the next player',
      basePrice: activeLot?.basePrice || 0,
      currentBid: activeLot?.currentBid || activeLot?.basePrice || 0,
      minNextBid: minNextBid || 0,
      teamCode: highestTeam?.code || '',
      timeLeftSec: timeLeftSec || 0,
      bidCount: (activeLot?.bids || []).length,
    });
  }, [activeLot, activePlayer?.name, highestTeam?.code, lastResult, minNextBid, mode, timeLeftSec]);

  useEffect(() => {
    if (!soundOn || !voiceEnabled) {
      stopAllSpeech();
      return;
    }
    if (mode === 'sold') {
      // Let the winning team's 5-second anthem play cleanly without speech overlap
      stopAllSpeech();
      return;
    }
    if (line.key && line.key !== lastSpokenKeyRef.current) {
      lastSpokenKeyRef.current = line.key;
      speakNatural(line.spoken);
    }
  }, [line.key, line.spoken, mode, soundOn, voiceEnabled]);

  useEffect(() => () => stopAllSpeech(), []);

  return (
    <div className="relative mx-auto flex w-full max-w-[270px] shrink-0 flex-col items-center lg:mx-0 lg:w-[250px] xl:w-[276px]">
      <div
        className="relative aspect-[3/4] w-full overflow-hidden rounded-3xl border bg-[#060b16] shadow-[0_24px_60px_-18px_rgba(0,0,0,0.9)] transition-all duration-500"
        style={{
          borderColor: `${accent}4a`,
          boxShadow: `0 20px 56px -18px ${accent}42`,
        }}
      >
        {POSE_LIST.map((pose) => {
          const isActive = pose.key === poseKey;
          return (
            <img
              key={pose.key}
              src={pose.src}
              alt={pose.alt}
              loading="eager"
              decoding="async"
              className={`absolute inset-0 h-full w-full object-cover object-top transition-all duration-500 ease-out ${
                isActive ? 'scale-100 opacity-100' : 'scale-[1.03] opacity-0'
              }`}
            />
          );
        })}

        <div className="pointer-events-none absolute inset-x-0 bottom-0 h-28 bg-gradient-to-t from-[#060a14] via-[#060a14]/75 to-transparent" />
        <div className="pointer-events-none absolute inset-x-0 top-0 h-14 bg-gradient-to-b from-[#060a14]/65 to-transparent" />

        <div className="absolute inset-x-2.5 top-2.5 flex items-center justify-between gap-2">
          <span
            className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[9px] font-black uppercase tracking-wider backdrop-blur-md transition-colors duration-300 ${meta.badgeCls}`}
          >
            <span className="h-1.5 w-1.5 rounded-full bg-current" />
            {meta.badge}
          </span>

          <button
            type="button"
            onClick={() => {
              const next = !voiceEnabled;
              setVoiceEnabled(next);
              if (!next) stopAllSpeech();
            }}
            title={voiceEnabled ? 'Mute auctioneer voice' : 'Unmute auctioneer voice'}
            className={`flex h-7 w-7 items-center justify-center rounded-full border text-xs backdrop-blur-md transition ${
              voiceEnabled && soundOn
                ? 'border-emerald-400/45 bg-emerald-500/20 text-emerald-200 hover:bg-emerald-500/30'
                : 'border-white/15 bg-[#060a14]/70 text-slate-400 hover:text-white'
            }`}
          >
            {voiceEnabled && soundOn ? '🎙' : '🔇'}
          </button>
        </div>

        <div className="absolute inset-x-2.5 bottom-2.5">
          <div
            className="rounded-xl border border-white/12 bg-[#060a14]/82 px-3 py-2 backdrop-blur-md transition-colors duration-300"
            style={{ borderLeftWidth: '3px', borderLeftColor: accent }}
          >
            <p className="font-display text-[13px] font-bold leading-snug tracking-wide text-white sm:text-sm">
              {line.text}
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}

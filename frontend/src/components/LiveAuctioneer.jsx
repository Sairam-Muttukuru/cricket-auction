import { useEffect, useMemo, useRef, useState } from 'react';
import { INR_CRORE, formatInr } from '@cricket-auction/shared';

const POSE_LIST = [
  { key: 'idle', src: '/images/auctioneer/idle.jpg', alt: 'Auctioneer ready' },
  { key: 'bidding', src: '/images/auctioneer/bidding.jpg', alt: 'Auctioneer calling bid' },
  { key: 'urgent', src: '/images/auctioneer/urgent.jpg', alt: 'Auctioneer final call' },
  { key: 'sold', src: '/images/auctioneer/sold.jpg', alt: 'Auctioneer hammer down sold' },
];

let activeTtsAudio = null;
let activeTtsAbort = null;
let geminiTtsAvailable = true;
const clientAudioCache = new Map();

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

async function speakNatural(text) {
  if (typeof window === 'undefined' || !text) return;
  stopAllSpeech();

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

function rolePhrase(role = '') {
  if (role === 'wicketkeeper') return 'a wicketkeeper';
  if (role === 'all_rounder') return 'an all-rounder';
  if (role === 'pace_bowler') return 'a fast bowler';
  if (role === 'spin_bowler') return 'a spinner';
  return 'a batter';
}

function buildAuctioneerLine({
  mode,
  playerName,
  playerRole,
  playerCountry,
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
      text: `Sold! ${playerName} goes to ${teamCode} for ${formatInr(soldPrice)}.`,
      spoken: `Sold! ${playerName} to ${teamCode} for ${spokenAmount(soldPrice)}.`,
      key: `sold-${playerName}-${teamCode}-${soldPrice}`,
    };
  }
  if (mode === 'unsold') {
    return {
      text: `No bids for ${playerName}. Remains unsold.`,
      spoken: `Unsold. ${playerName}.`,
      key: `unsold-${playerName}`,
    };
  }
  if (mode === 'urgent') {
    if (timeLeftSec <= 2) {
      return {
        text: `Final call! ${formatInr(currentBid)} with ${teamCode}.`,
        spoken: `Final call. ${spokenAmount(currentBid)} with ${teamCode}.`,
        key: `final-${playerName}-${currentBid}-${teamCode}`,
      };
    }
    return {
      text: `Fair warning — ${formatInr(currentBid)} with ${teamCode}.`,
      spoken: `Fair warning. ${spokenAmount(currentBid)} with ${teamCode}.`,
      key: `warn-${playerName}-${currentBid}-${teamCode}`,
    };
  }
  if (mode === 'bidding') {
    const highWar = currentBid >= 10 * INR_CRORE;
    if (highWar) {
      return {
        text: `${formatInr(currentBid)} with ${teamCode}. Looking for ${formatInr(minNextBid)}.`,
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
        text: `${teamCode} holds ${formatInr(currentBid)}. Next bid ${formatInr(minNextBid)}.`,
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
    text: `Next up, ${rolePhrase(playerRole)} from ${playerCountry || 'IPL'}: ${playerName}! Starting at ${formatInr(basePrice)}.`,
    spoken: `Next up, ${rolePhrase(playerRole)} from ${playerCountry || 'IPL'}, ${playerName}. Starting at ${spokenAmount(basePrice)}.`,
    key: `idle-${playerName}`,
  };
}

/**
 * Compact inline Auctioneer + crisp white pointed speech bubble,
 * placed cleanly right ABOVE the active player's name inside the spotlight card!
 * All 4 poses are preloaded & smoothly crossfade (500ms ease-out, zero flicker).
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
  const accent = highestTeam?.color || (mode === 'urgent' ? '#fb7185' : '#fb923c');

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
      playerRole: activePlayer?.role || 'batter',
      playerCountry: activePlayer?.country || 'India',
      basePrice: activeLot?.basePrice || 0,
      currentBid: activeLot?.currentBid || activeLot?.basePrice || 0,
      minNextBid: minNextBid || 0,
      teamCode: highestTeam?.code || '',
      timeLeftSec: timeLeftSec || 0,
      bidCount: (activeLot?.bids || []).length,
    });
  }, [activeLot, activePlayer?.name, activePlayer?.role, activePlayer?.country, highestTeam?.code, lastResult, minNextBid, mode, timeLeftSec]);

  useEffect(() => {
    if (!soundOn || !voiceEnabled) {
      stopAllSpeech();
      return;
    }
    if (mode === 'sold') {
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
    <div className="flex items-center justify-center gap-3 sm:justify-start">
      {/* Compact studio portrait nestled right above the player's name */}
      <div
        className="relative h-20 w-[72px] shrink-0 overflow-hidden rounded-2xl border-2 bg-[#060912] shadow-xl transition-colors duration-500 sm:h-24 sm:w-[86px]"
        style={{
          borderColor: accent,
          boxShadow: `0 10px 28px -8px ${accent}66`,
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
              className={`absolute inset-0 h-full w-full object-cover object-[center_14%] transition-all duration-500 ease-out ${
                isActive ? 'scale-100 opacity-100' : 'scale-[1.04] opacity-0'
              }`}
            />
          );
        })}
      </div>

      {/* Crisp bright white conversational speech bubble with left pointer tail! */}
      <div className="relative min-w-0 flex-1">
        {/* Left speech-bubble pointer triangle */}
        <span
          className="pointer-events-none absolute -left-2 top-1/2 h-4 w-4 -translate-y-1/2 rotate-45 rounded-[2px] bg-[#fffaf5]"
          aria-hidden="true"
        />
        <div className="relative flex items-start justify-between gap-2 rounded-2xl bg-[#fffaf5] px-4 py-2.5 text-left text-[#111827] shadow-[0_14px_34px_-10px_rgba(0,0,0,0.65)] sm:px-5 sm:py-3">
          <p
            key={line.key}
            className="text-sm font-bold leading-snug text-[#111827] sm:text-[15px]"
          >
            {line.text}
          </p>
          <button
            type="button"
            onClick={() => {
              const next = !voiceEnabled;
              setVoiceEnabled(next);
              if (!next) stopAllSpeech();
            }}
            title={voiceEnabled ? 'Mute auctioneer voice' : 'Unmute auctioneer voice'}
            className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full border text-[11px] transition ${
              voiceEnabled && soundOn
                ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-700 hover:bg-emerald-500/25'
                : 'border-slate-300 bg-slate-100 text-slate-500 hover:text-slate-800'
            }`}
          >
            {voiceEnabled && soundOn ? '🎙' : '🔇'}
          </button>
        </div>
      </div>
    </div>
  );
}

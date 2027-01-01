import { useEffect, useMemo, useRef, useState } from 'react';
import { INR_CRORE, formatInr } from '@cricket-auction/shared';

const POSE_LIST = [
  { key: 'idle', src: '/images/auctioneer/idle.jpg', alt: 'Auctioneer ready' },
  { key: 'bidding', src: '/images/auctioneer/bidding.jpg', alt: 'Auctioneer calling bid' },
  { key: 'urgent', src: '/images/auctioneer/urgent.jpg', alt: 'Auctioneer final call' },
  { key: 'sold', src: '/images/auctioneer/sold.jpg', alt: 'Auctioneer hammer down sold' },
];

const POSE_META = {
  idle: { badge: 'ON STAGE', badgeCls: 'border-orange-300/40 bg-[#090b12]/80 text-orange-200', ring: '#fb923c' },
  bidding: { badge: 'LIVE CALL', badgeCls: 'border-orange-400/55 bg-orange-500/22 text-orange-100', ring: '#fb923c' },
  urgent: { badge: 'FINAL CALL', badgeCls: 'border-rose-400/60 bg-rose-500/25 text-rose-100', ring: '#fb7185' },
  sold: { badge: 'SOLD!', badgeCls: 'border-emerald-400/60 bg-emerald-500/25 text-emerald-100', ring: '#10b981' },
};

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
 * Compact, above-the-fold Live Auctioneer Broadcast Panel.
 * - Automatically clears stale chat lines when a new player enters the block!
 * - Stacked preloaded 4-pose portrait with silky 500ms crossfade
 * - Clean conversational speech bubble matching the Sunset Ember & Crimson stage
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
  const [feed, setFeed] = useState([]);
  const lastSpokenKeyRef = useRef('');
  const prevPlayerIdRef = useRef(null);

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

  // Clear stale calls from the PREVIOUS player immediately when a new lot opens!
  useEffect(() => {
    const curId = activePlayer?.id || null;
    if (curId && curId !== prevPlayerIdRef.current) {
      prevPlayerIdRef.current = curId;
      setFeed([]);
    }
  }, [activePlayer?.id]);

  // Append unique line for the current player (keep max 2 crisp bubbles so card stays compact!)
  useEffect(() => {
    if (!line.key) return;
    setFeed((prev) => {
      if (prev.length > 0 && prev[prev.length - 1].key === line.key) return prev;
      return [...prev.slice(-1), { key: line.key, text: line.text, mode, accent }];
    });
  }, [line.key, line.text, mode, accent]);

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
    <div
      className="flex flex-col overflow-hidden rounded-3xl border bg-gradient-to-b from-[#0e1526]/95 via-[#0a101e]/95 to-[#070b14]/98 shadow-[0_24px_60px_-20px_rgba(0,0,0,0.9)] transition-colors duration-500"
      style={{ borderColor: `${accent}45` }}
    >
      {/* Compact Header */}
      <div className="flex items-center justify-between border-b border-white/[0.08] bg-[#060912]/85 px-4 py-2.5">
        <div className="flex items-center gap-2">
          <span className="h-2 w-2 animate-pulse rounded-full bg-emerald-400" />
          <span className="font-display text-xs font-extrabold uppercase tracking-[0.2em] text-[#fff7ed]">
            Auctioneer Desk
          </span>
        </div>

        <button
          type="button"
          onClick={() => {
            const next = !voiceEnabled;
            setVoiceEnabled(next);
            if (!next) stopAllSpeech();
          }}
          className={`inline-flex items-center gap-1 rounded-lg border px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider transition ${
            voiceEnabled && soundOn
              ? 'border-emerald-400/45 bg-emerald-500/18 text-emerald-200 hover:bg-emerald-500/28'
              : 'border-white/15 bg-white/[0.04] text-slate-400 hover:text-white'
          }`}
        >
          {voiceEnabled && soundOn ? '🎙 On' : '🔇 Off'}
        </button>
      </div>

      {/* Crisp Broadcast Studio Crop — fits comfortably above the fold! */}
      <div className="relative h-[230px] w-full overflow-hidden bg-[#060912] sm:h-[255px]">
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
                isActive ? 'scale-100 opacity-100' : 'scale-[1.03] opacity-0'
              }`}
            />
          );
        })}

        <div className="pointer-events-none absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-[#0a101e] via-[#0a101e]/45 to-transparent" />
        <span
          className={`absolute bottom-2.5 left-3 inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[9px] font-black uppercase tracking-wider backdrop-blur-md transition-colors duration-300 ${meta.badgeCls}`}
        >
          <span className="h-1.5 w-1.5 rounded-full bg-current" />
          {meta.badge}
        </span>
      </div>

      {/* Clean Conversational Message Box (only current player's calls!) */}
      <div className="space-y-2 p-3.5">
        {feed.map((item, idx) => {
          const isLatest = idx === feed.length - 1;
          return (
            <div
              key={item.key}
              className={`rounded-2xl rounded-tl-sm border px-3 py-2 transition-all duration-300 ${
                isLatest
                  ? 'border-white/14 bg-[#121c30] shadow-md'
                  : 'border-white/[0.06] bg-white/[0.025] opacity-55'
              }`}
              style={isLatest ? { borderLeftWidth: '3px', borderLeftColor: accent } : undefined}
            >
              {isLatest && (
                <div className="mb-0.5 text-[9px] font-extrabold uppercase tracking-[0.18em] text-orange-300">
                  Auctioneer
                </div>
              )}
              <p
                className={
                  isLatest
                    ? 'font-display text-[15px] font-extrabold leading-snug tracking-wide text-[#fff7ed]'
                    : 'text-[11px] font-medium text-slate-300'
                }
              >
                {item.text}
              </p>
            </div>
          );
        })}
      </div>
    </div>
  );
}

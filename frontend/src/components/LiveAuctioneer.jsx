import { useEffect, useMemo, useRef, useState } from 'react';
import { INR_CRORE, formatInr } from '@cricket-auction/shared';

const POSE_IMAGES = {
  idle: '/images/auctioneer/idle.jpg',
  bidding: '/images/auctioneer/bidding.jpg',
  urgent: '/images/auctioneer/urgent.jpg',
  sold: '/images/auctioneer/sold.jpg',
};

const POSE_META = {
  idle: { badge: 'ON STAGE', badgeCls: 'border-sky-400/40 bg-sky-500/15 text-sky-200', ring: '#38bdf8' },
  bidding: { badge: 'CALLING BID', badgeCls: 'border-[#dfb462]/50 bg-[#dfb462]/18 text-[#f6e2b3]', ring: '#dfb462' },
  urgent: { badge: 'FINAL CALL!', badgeCls: 'border-rose-400/55 bg-rose-500/20 text-rose-200 animate-pulse', ring: '#fb7185' },
  sold: { badge: 'SOLD!', badgeCls: 'border-emerald-400/55 bg-emerald-500/20 text-emerald-200', ring: '#10b981' },
};

function pickFemaleEnglishVoice() {
  if (typeof window === 'undefined' || !window.speechSynthesis) return null;
  const voices = window.speechSynthesis.getVoices() || [];
  const preferredHints = ['neerja', 'heera', 'veena', 'india', 'serena', 'kate', 'samantha', 'zira', 'hazel', 'aria', 'jenny', 'female'];
  const langOrder = ['en-IN', 'en-GB', 'en-US', 'en'];

  for (const lang of langOrder) {
    const matching = voices.filter((v) => v.lang?.toLowerCase().startsWith(lang.toLowerCase()));
    const hinted = matching.find((v) =>
      preferredHints.some((h) => v.name?.toLowerCase().includes(h))
    );
    if (hinted) return hinted;
    if (matching.length > 0 && lang === 'en-IN') return matching[0];
  }
  return voices.find((v) => v.lang?.toLowerCase().startsWith('en')) || null;
}

function speakLine(text) {
  if (typeof window === 'undefined' || !window.speechSynthesis || !text) return;
  try {
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(text);
    const voice = pickFemaleEnglishVoice();
    if (voice) utter.voice = voice;
    utter.rate = 1.09;
    utter.pitch = 1.04;
    utter.volume = 0.88;
    window.speechSynthesis.speak(utter);
  } catch {
    // ignore speech synthesis restrictions
  }
}

function cancelSpeech() {
  try {
    window.speechSynthesis?.cancel();
  } catch {
    // ignore
  }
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
    const spoken = `Sold! ${playerName} goes to ${teamCode} for ${formatInr(soldPrice)}. Congratulations!`;
    return {
      text: `SOLD! ${playerName} goes to ${teamCode} for ${formatInr(soldPrice)}! Hammer down!`,
      spoken,
      key: `sold-${playerName}-${teamCode}-${soldPrice}`,
    };
  }
  if (mode === 'unsold') {
    return {
      text: `No takers for ${playerName} this round. Moving to the next lot!`,
      spoken: `Unsold. ${playerName}. Next player please.`,
      key: `unsold-${playerName}`,
    };
  }
  if (mode === 'urgent') {
    if (timeLeftSec <= 2) {
      return {
        text: `Going twice at ${formatInr(currentBid)} to ${teamCode}… Last chance! Any more bids?`,
        spoken: `Going twice! ${formatInr(currentBid)} to ${teamCode}!`,
        key: `twice-${playerName}-${currentBid}-${teamCode}`,
      };
    }
    return {
      text: `Going once at ${formatInr(currentBid)} to ${teamCode}! Do I hear ${formatInr(minNextBid)}?`,
      spoken: `Going once at ${formatInr(currentBid)} to ${teamCode}!`,
      key: `once-${playerName}-${currentBid}-${teamCode}`,
    };
  }
  if (mode === 'bidding') {
    const highWar = currentBid >= 10 * INR_CRORE;
    const text = highWar
      ? `Huge bid! ${formatInr(currentBid)} from ${teamCode}! Anybody else at ${formatInr(minNextBid)}?`
      : bidCount === 1
      ? `${formatInr(currentBid)} from ${teamCode}! Great start — do I hear ${formatInr(minNextBid)}?`
      : `${formatInr(currentBid)} from ${teamCode}! Anybody else with ${formatInr(minNextBid)}?`;
    return {
      text,
      spoken: `${formatInr(currentBid)} from ${teamCode}! Anybody else?`,
      key: `bid-${playerName}-${currentBid}-${teamCode}`,
    };
  }
  return {
    text: `Next up, ${playerName}! Opening bid at ${formatInr(basePrice)}. Who wants to start?`,
    spoken: `Next up, ${playerName}. Opening bid ${formatInr(basePrice)}.`,
    key: `idle-${playerName}`,
  };
}

/**
 * Interactive live auctioneer desk card with 4 cohesive poses, real-time banter,
 * and optional free spoken commentary via Web Speech API.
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

  const mode = useMemo(() => {
    if (!activeLot && lastResult?.type === 'sold') return 'sold';
    if (!activeLot && (lastResult?.type === 'unsold' || lastResult?.type === 'passed')) return 'unsold';
    if (activeLot && highestTeam && timeLeftSec > 0 && timeLeftSec <= 5) return 'urgent';
    if (activeLot && highestTeam) return 'bidding';
    return 'idle';
  }, [activeLot, highestTeam, lastResult, timeLeftSec]);

  const poseKey = mode === 'unsold' ? 'idle' : mode;
  const meta = POSE_META[poseKey] || POSE_META.idle;
  const teamAccent = highestTeam?.color || meta.ring;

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

  // Speak line once per unique event (never spams, never runs on SOLD so team anthem shines!)
  useEffect(() => {
    if (!soundOn || !voiceEnabled) {
      cancelSpeech();
      return;
    }
    if (mode === 'sold') {
      // Let the winning team's 5-second anthem own the audio stage cleanly!
      cancelSpeech();
      return;
    }
    if (line.key && line.key !== lastSpokenKeyRef.current) {
      lastSpokenKeyRef.current = line.key;
      speakLine(line.spoken);
    }
  }, [line.key, line.spoken, mode, soundOn, voiceEnabled]);

  useEffect(() => () => cancelSpeech(), []);

  return (
    <div
      className="relative flex flex-col gap-3 overflow-hidden rounded-3xl border bg-gradient-to-br from-[#0e192e]/95 via-[#091122]/95 to-[#060a14]/98 p-4 shadow-[0_20px_56px_-18px_rgba(0,0,0,0.85)] sm:flex-row sm:items-center sm:gap-5 sm:p-5"
      style={{
        borderColor: `${teamAccent}44`,
      }}
    >
      {/* Subtle spotlight wash behind the host */}
      <div
        className="pointer-events-none absolute -left-10 top-0 h-40 w-40 rounded-full opacity-20 blur-3xl transition-colors duration-300"
        style={{ backgroundColor: teamAccent }}
      />

      {/* Dynamic Pose Auctioneer Portrait */}
      <div
        key={poseKey}
        className={`relative mx-auto h-40 w-32 shrink-0 overflow-hidden rounded-2xl border-2 bg-[#060a14] shadow-2xl transition-all duration-300 sm:mx-0 sm:h-44 sm:w-36 ${
          mode === 'sold' ? 'scale-[1.03]' : mode === 'urgent' ? 'animate-pulse' : ''
        }`}
        style={{
          borderColor: teamAccent,
          boxShadow: `0 0 28px -6px ${teamAccent}66`,
        }}
      >
        <img
          src={POSE_IMAGES[poseKey]}
          alt="Live Auctioneer"
          className="h-full w-full object-cover object-top"
        />
        <div className="pointer-events-none absolute inset-x-0 bottom-0 h-12 bg-gradient-to-t from-[#060a14]/90 to-transparent" />
        <span
          className={`absolute bottom-1.5 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-md border px-2 py-0.5 text-[9px] font-black uppercase tracking-wider backdrop-blur-sm ${meta.badgeCls}`}
        >
          {meta.badge}
        </span>
      </div>

      {/* Speaking Bubble + Controls */}
      <div className="relative flex-1 text-center sm:text-left">
        <div className="flex flex-wrap items-center justify-center gap-2 sm:justify-between">
          <div className="inline-flex items-center gap-2">
            <span className="inline-flex h-2 w-2 rounded-full bg-emerald-400 animate-pulse" />
            <span className="text-[11px] font-extrabold uppercase tracking-[0.22em] text-[#f6e2b3]">
              Live Auctioneer
            </span>
          </div>

          <button
            type="button"
            onClick={() => {
              const next = !voiceEnabled;
              setVoiceEnabled(next);
              if (!next) cancelSpeech();
            }}
            className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider transition ${
              voiceEnabled && soundOn
                ? 'border-emerald-400/40 bg-emerald-500/15 text-emerald-200 hover:bg-emerald-500/25'
                : 'border-white/15 bg-white/[0.04] text-slate-400 hover:text-white'
            }`}
          >
            {voiceEnabled && soundOn ? '🎙 Voice On' : '🔇 Voice Off'}
          </button>
        </div>

        {/* Speech Bubble */}
        <div
          key={line.key}
          className="relative mt-2.5 rounded-2xl border border-white/12 bg-[#060a14]/85 px-4 py-3.5 text-left shadow-inner backdrop-blur-sm"
          style={{ borderLeftWidth: '4px', borderLeftColor: teamAccent }}
        >
          <p className="font-display text-lg font-extrabold leading-snug tracking-wide text-white sm:text-xl">
            “{line.text}”
          </p>
        </div>

        {mode === 'bidding' && highestTeam && (
          <div className="mt-2.5 flex flex-wrap items-center justify-center gap-2 text-[11px] text-[#9fb2cc] sm:justify-start">
            <span className="rounded-md bg-white/[0.06] px-2 py-0.5 font-semibold text-white">
              Leading: {highestTeam.code}
            </span>
            <span>•</span>
            <span>Next ask: <strong className="text-[#f6e2b3]">{formatInr(minNextBid)}</strong></span>
            <span>•</span>
            <span>Clock: <strong className={timeLeftSec <= 5 ? 'text-rose-300' : 'text-white'}>{timeLeftSec}s</strong></span>
          </div>
        )}
      </div>
    </div>
  );
}

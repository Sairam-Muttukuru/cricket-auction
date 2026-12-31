import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  INR_CRORE,
  INR_LAKH,
  PLAYER_ROLE_LABELS,
  formatInr,
  getPlayerProfileTags,
  getTeamNeeds,
  rankTeams,
} from '@cricket-auction/shared';
import {
  getParticipantId,
  getSavedDisplayName,
  saveDisplayName,
} from '../utils/identity.js';
import { useVoiceChat } from '../hooks/useVoiceChat.js';
import {
  playBidSound,
  playGavelSold,
  playUnsoldSound,
  playWarningTick,
} from '../utils/sound.js';
import { TeamLogo } from '../components/TeamLogo.jsx';
import { UnsoldInterestPanel } from '../components/UnsoldInterestPanel.jsx';
import { LineupBuilder } from '../components/LineupBuilder.jsx';
import { RankingsPanel } from '../components/RankingsPanel.jsx';

const REACTION_EMOJIS = ['🔥', '🔨', '💰', '😱', '👏', '🏏', '😂', '💎'];

function formatMiniStat(player) {
  const s = player?.stats;
  if (!s || !s.matches) return player?.country || '';
  if (player.role === 'pace_bowler' || player.role === 'spin_bowler') {
    return `${s.matches}M • ${s.wickets}W • ${s.economy} Econ`;
  }
  if (player.role === 'all_rounder') {
    return `${s.matches}M • ${Number(s.runs).toLocaleString('en-IN')}R • ${s.wickets}W`;
  }
  return `${s.matches}M • ${Number(s.runs).toLocaleString('en-IN')}R • SR ${s.strikeRate}`;
}

function PlayerProfilePills({ player, size = 'sm', className = '' }) {
  const { positionLabel, handLabel, bowlingLabel } = getPlayerProfileTags(player);
  const pad =
    size === 'md'
      ? 'px-3 py-1 text-xs'
      : size === 'sm'
      ? 'px-2 py-0.5 text-[10px]'
      : 'px-1.5 py-0.5 text-[9px]';

  return (
    <div className={`flex flex-wrap items-center gap-1.5 ${className}`}>
      <span
        className={`inline-flex items-center rounded-lg border border-[#dfb462]/35 bg-[#dfb462]/12 font-bold tracking-wide text-[#f6e2b3] ${pad}`}
      >
        {positionLabel}
      </span>
      <span
        className={`inline-flex items-center rounded-lg border border-[#94b3e0]/25 bg-[#111b30] font-semibold text-[#dce7f7] ${pad}`}
      >
        {handLabel}
      </span>
      {bowlingLabel && (
        <span
          className={`inline-flex items-center rounded-lg border border-sky-400/25 bg-sky-500/12 font-semibold text-sky-200 ${pad}`}
        >
          {bowlingLabel}
        </span>
      )}
    </div>
  );
}

function PlayerThumb({ player, size = 'sm' }) {
  const dims =
    size === 'lg'
      ? 'h-12 w-12 rounded-xl'
      : size === 'md'
      ? 'h-10 w-10 rounded-xl'
      : 'h-8 w-8 rounded-lg';
  return (
    <div className={`relative shrink-0 overflow-hidden border border-[#94b3e0]/22 bg-[#0b1221] shadow-md ${dims}`}>
      {player?.photo ? (
        <img
          src={player.photo}
          alt={player.name}
          loading="lazy"
          className="h-full w-full object-cover object-top"
        />
      ) : (
        <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-[#142342] to-[#080e1d] text-xs font-black text-[#ebd094]">
          {getInitials(player?.name)}
        </div>
      )}
    </div>
  );
}

// Deterministic confetti particles colored to match the winning IPL franchise!
const CONFETTI_SEEDS = Array.from({ length: 24 }, (_, i) => ({
  id: i,
  left: 6 + ((i * 37) % 88),
  x: ((i % 2 === 0 ? 1 : -1) * (18 + (i * 19) % 75)),
  y: 170 + ((i * 29) % 160),
  rot: (i % 2 === 0 ? 1 : -1) * (280 + ((i * 53) % 420)),
  delay: (i % 6) * 0.08,
  dur: 1.9 + (i % 4) * 0.25,
  size: i % 3 === 0 ? 'h-2.5 w-2.5 rounded-full' : 'h-2 w-3.5 rounded-[2px]',
}));

function SoldCelebrationCard({ result, player, team, config, nextInSec, isAdmin, onNextNow, unsoldCount, onReauction }) {
  const accent = result.teamColor || team?.color || '#dfb462';
  const needs = team ? getTeamNeeds(team, config) : null;

  return (
    <div
      className="anim-sold-burst relative overflow-hidden rounded-2xl border p-6 text-center sm:p-8"
      style={{
        borderColor: `${accent}88`,
        background: `radial-gradient(ellipse 80% 65% at 50% 25%, ${accent}30, rgba(9,16,31,0.96) 68%)`,
        boxShadow: `0 0 60px -18px ${accent}80`,
      }}
    >
      {/* Team-colored confetti burst */}
      <div className="pointer-events-none absolute inset-0 overflow-hidden">
        {CONFETTI_SEEDS.map((c) => (
          <span
            key={c.id}
            className={`anim-confetti absolute top-4 ${c.size}`}
            style={{
              left: `${c.left}%`,
              backgroundColor: c.id % 3 === 0 ? '#ffffff' : c.id % 3 === 1 ? accent : '#ebd094',
              '--cf-x': `${c.x}px`,
              '--cf-y': `${c.y}px`,
              '--cf-rot': `${c.rot}deg`,
              '--cf-delay': `${c.delay}s`,
              '--cf-dur': `${c.dur}s`,
            }}
          />
        ))}
      </div>

      <div className="relative z-10 flex flex-col items-center">
        <span
          className="inline-flex items-center gap-2 rounded-full border px-3.5 py-1 text-[11px] font-black uppercase tracking-[0.24em]"
          style={{
            borderColor: `${accent}80`,
            backgroundColor: `${accent}22`,
            color: '#fff',
          }}
        >
          SOLD • HAMMER DOWN
        </span>

        {/* Player Photo + Winning Team Logo Lockup */}
        <div className="mt-6 flex items-center justify-center gap-4 sm:gap-6">
          <div
            className="relative h-28 w-24 overflow-hidden rounded-2xl border-2 bg-[#060a14] shadow-2xl sm:h-32 sm:w-28"
            style={{ borderColor: accent }}
          >
            {player?.photo ? (
              <img
                src={player.photo}
                alt={result.playerName}
                className="h-full w-full object-cover object-top"
              />
            ) : (
              <div className="flex h-full w-full items-center justify-center font-display text-3xl font-black text-[#ebd094]">
                {getInitials(result.playerName)}
              </div>
            )}
          </div>

          <div
            className="flex h-10 w-10 items-center justify-center rounded-full text-lg font-black text-white"
            style={{ backgroundColor: `${accent}35` }}
          >
            →
          </div>

          <div className="relative">
            <div
              className="anim-halo-pulse pointer-events-none absolute -inset-3 rounded-3xl blur-xl"
              style={{ backgroundColor: accent }}
            />
            <TeamLogo
              team={team}
              teamId={result.teamId}
              code={result.teamCode}
              color={accent}
              size="xl"
              className="relative scale-110"
            />
          </div>
        </div>

        <h2 className="mt-5 font-display text-3xl font-black tracking-tight text-white sm:text-4xl">
          {result.playerName}
        </h2>
        <div className="mt-1 text-sm font-semibold" style={{ color: accent }}>
          Acquired by {result.teamName || team?.name || result.teamCode}
        </div>

        <div
          className="mt-4 inline-flex items-baseline gap-2 rounded-2xl border px-6 py-2.5 font-display text-3xl font-black tabular-nums text-white shadow-xl"
          style={{
            borderColor: `${accent}70`,
            backgroundColor: 'rgba(6,10,20,0.75)',
          }}
        >
          {formatInr(result.price)}
        </div>

        {/* Instant Post-Buy Indian / Overseas / Remaining Squad Needs! */}
        {needs && (
          <div className="mt-4 flex flex-wrap items-center justify-center gap-2 rounded-2xl border border-white/15 bg-[#060a14]/75 px-4 py-2.5 text-xs font-bold backdrop-blur-md">
            <span className="text-white">{team.code}:</span>
            {needs.totalNeeded > 0 ? (
              <span className="rounded-lg border border-amber-400/35 bg-amber-400/12 px-2.5 py-0.5 text-amber-200">
                Buy {needs.totalNeeded} more player{needs.totalNeeded === 1 ? '' : 's'}
              </span>
            ) : (
              <span className="rounded-lg border border-emerald-400/35 bg-emerald-500/15 px-2.5 py-0.5 text-emerald-200">
                ✓ Min squad met ({needs.squadCount})
              </span>
            )}
            <span className="rounded-lg border border-[#dfb462]/30 bg-[#dfb462]/10 px-2.5 py-0.5 text-[#f6e2b3]">
              {needs.indianNeeded > 0 ? `Need ≥${needs.indianNeeded} Indian` : `IN ${needs.indianCount} ✓`}
            </span>
            <span className="rounded-lg border border-sky-400/30 bg-sky-500/12 px-2.5 py-0.5 text-sky-200">
              {needs.overseasSlotsLeft > 0 ? `Up to ${needs.overseasSlotsLeft} Overseas left` : `OS cap full (${needs.overseasCount})`}
            </span>
          </div>
        )}

        <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
          {nextInSec > 0 && (
            <span className="inline-flex items-center gap-2 rounded-full border border-[#94b3e0]/20 bg-[#060a14]/70 px-4 py-1.5 text-xs font-semibold text-[#cbd5e1]">
              <span
                className="h-2 w-2 animate-pulse rounded-full"
                style={{ backgroundColor: accent }}
              />
              Next player in {nextInSec}s…
            </span>
          )}
          {isAdmin && (
            <button
              type="button"
              onClick={onNextNow}
              className="rounded-xl border border-white/20 bg-white/10 px-4 py-2 text-xs font-bold uppercase tracking-wider text-white transition hover:bg-white/20"
            >
              Skip Wait →
            </button>
          )}
          {isAdmin && unsoldCount > 0 && nextInSec === 0 && (
            <button
              type="button"
              onClick={onReauction}
              className="rounded-xl border border-[#dfb462]/40 bg-[#dfb462]/15 px-4 py-2 text-xs font-bold text-[#f6e2b3]"
            >
              Re-Auction Unsold ({unsoldCount})
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

// Crisp monochrome inline SVG icons for the professional Admin Control Deck
function Icon({ name }) {
  const cls = 'h-3.5 w-3.5 shrink-0';
  switch (name) {
    case 'gavel':
      return (
        <svg viewBox="0 0 24 24" className={cls} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M14 5l5 5" /><path d="M11 8l5 5" /><path d="M9.5 14.5L4 20" /><path d="M12.5 6.5l5 5-3 3-5-5 3-3z" />
        </svg>
      );
    case 'skip':
      return (
        <svg viewBox="0 0 24 24" className={cls} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <polygon points="5 4 15 12 5 20 5 4" /><line x1="19" y1="5" x2="19" y2="19" />
        </svg>
      );
    case 'fastforward':
      return (
        <svg viewBox="0 0 24 24" className={cls} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <polygon points="13 19 22 12 13 5 13 19" /><polygon points="2 19 11 12 2 5 2 19" />
        </svg>
      );
    case 'undo':
      return (
        <svg viewBox="0 0 24 24" className={cls} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M3 7v6h6" /><path d="M21 17a9 9 0 0 0-9-9 9 9 0 0 0-6 2.3L3 13" />
        </svg>
      );
    case 'pause':
      return (
        <svg viewBox="0 0 24 24" className={cls} fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round">
          <line x1="8" y1="5" x2="8" y2="19" /><line x1="16" y1="5" x2="16" y2="19" />
        </svg>
      );
    case 'play':
      return (
        <svg viewBox="0 0 24 24" className={cls} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <polygon points="6 4 20 12 6 20 6 4" />
        </svg>
      );
    case 'refresh':
      return (
        <svg viewBox="0 0 24 24" className={cls} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M21 12a9 9 0 1 1-2.64-6.36" /><polyline points="21 3 21 9 15 9" />
        </svg>
      );
    case 'sparkles':
      return (
        <svg viewBox="0 0 24 24" className={cls} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8L12 3z" />
        </svg>
      );
    case 'flag':
      return (
        <svg viewBox="0 0 24 24" className={cls} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M4 22V4h11l-1 4h6v9h-8l1-4H4" />
        </svg>
      );
    default:
      return null;
  }
}

function StatPill({ label, value, highlight = false }) {
  return (
    <div className="rounded-xl border border-[#94b3e0]/16 bg-[#060a14]/80 px-2.5 py-2.5 text-center">
      <div className="text-[10px] font-bold uppercase tracking-[0.16em] text-[#8da3c4]">
        {label}
      </div>
      <div
        className={`mt-1 font-mono text-sm font-extrabold tabular-nums sm:text-base ${
          highlight ? 'text-[#ebd094]' : 'text-white'
        }`}
      >
        {value}
      </div>
    </div>
  );
}

function getInitials(name) {
  return String(name || '?')
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0])
    .join('')
    .toUpperCase();
}

function downloadSquadsCsv(room) {
  const rows = [['Team Code', 'Team Name', 'Player', 'Role', 'Country', 'Overseas', 'Price (INR)']];
  for (const t of room.teams) {
    for (const p of t.squad) {
      rows.push([
        t.code,
        t.name,
        p.name,
        PLAYER_ROLE_LABELS[p.role] || p.role,
        p.country,
        p.overseas ? 'Yes' : 'No',
        String(p.price),
      ]);
    }
  }
  const csv = rows
    .map((r) => r.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(','))
    .join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `cricket-auction-${room.code}-squads.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

export function RoomPage() {
  const { code: rawCode } = useParams();
  const navigate = useNavigate();
  const roomCode = (rawCode || '').toUpperCase();

  const selfId = useMemo(() => getParticipantId(), []);
  const [nameInput, setNameInput] = useState(getSavedDisplayName());
  const [joinedName, setJoinedName] = useState(getSavedDisplayName());

  const [room, setRoom] = useState(null);
  const [wsStatus, setWsStatus] = useState('connecting'); // 'connecting' | 'open' | 'closed'
  const [toast, setToast] = useState(null); // { type, message }
  const [timeLeftSec, setTimeLeftSec] = useState(0);
  const [nextInSec, setNextInSec] = useState(0);
  const [countdownSec, setCountdownSec] = useState(0);
  const [serverOffsetMs, setServerOffsetMs] = useState(0);
  const [showRenameModal, setShowRenameModal] = useState(false);
  const [renameValue, setRenameValue] = useState(getSavedDisplayName());
  const [showEndConfirm, setShowEndConfirm] = useState(false);
  const prevCountdownRef = useRef(0);

  const [activeTab, setActiveTab] = useState('teams'); // 'teams' | 'chat' | 'voice' | 'sets'
  const [chatInput, setChatInput] = useState('');
  const [showSquads, setShowSquads] = useState(false);
  const [soundOn, setSoundOn] = useState(true);
  const [copied, setCopied] = useState(false);
  const [flashKey, setFlashKey] = useState(0);
  const [reactions, setReactions] = useState([]); // floating emoji bursts
  const [expandedTeamId, setExpandedTeamId] = useState(null);

  const wsRef = useRef(null);
  const soundRef = useRef(true);
  const prevTickRef = useRef(999);
  const chatEndRef = useRef(null);
  const voiceHandlerRef = useRef(null);

  useEffect(() => {
    soundRef.current = soundOn;
  }, [soundOn]);

  const showToast = useCallback((type, message) => {
    setToast({ type, message, id: Date.now() });
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 4000);
    return () => clearTimeout(t);
  }, [toast]);

  const sendWs = useCallback((payload) => {
    const ws = wsRef.current;
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify(payload));
      return true;
    }
    return false;
  }, []);

  const voice = useVoiceChat({ selfId, sendWs });

  useEffect(() => {
    voiceHandlerRef.current = voice.handleSignal;
  }, [voice.handleSignal]);

  // Connect WebSocket once user has a display name
  useEffect(() => {
    if (!joinedName || !roomCode) return;

    let cancelled = false;
    let reconnectTimer = null;

    const connect = () => {
      if (cancelled) return;
      setWsStatus('connecting');
      const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const url = `${proto}//${window.location.host}/ws/rooms/${encodeURIComponent(
        roomCode
      )}?pid=${encodeURIComponent(selfId)}&name=${encodeURIComponent(joinedName)}`;

      const ws = new WebSocket(url);
      wsRef.current = ws;

      ws.onopen = () => {
        if (!cancelled) setWsStatus('open');
      };

      ws.onmessage = (event) => {
        let msg;
        try {
          msg = JSON.parse(event.data);
        } catch {
          return;
        }

        if (msg.type === 'room:state' && msg.state) {
          setRoom(msg.state);
          if (typeof msg.state.serverTimeMs === 'number') {
            setServerOffsetMs(msg.state.serverTimeMs - Date.now());
          }
          return;
        }

        if (msg.type === 'bid:accepted') {
          setFlashKey((k) => k + 1);
          if (soundRef.current) playBidSound(msg.bid?.bidderId === selfId);
          return;
        }

        if (msg.type === 'bid:rejected') {
          showToast('warn', msg.message || 'Bid was rejected.');
          return;
        }

        if (msg.type === 'action:error') {
          showToast('error', msg.message || 'Action not allowed.');
          return;
        }

        if (msg.type === 'lot:result' && msg.result) {
          if (msg.result.type === 'auto_filled') {
            showToast(
              'success',
              `🤖 Smart Auto-Fill assigned ${msg.result.assignedCount} player${msg.result.assignedCount === 1 ? '' : 's'} to teams below minimum.`
            );
          } else if (msg.result.type === 'sold') {
            if (soundRef.current) playGavelSold();
            showToast(
              'success',
              `SOLD! ${msg.result.playerName} → ${msg.result.teamCode} for ${formatInr(msg.result.price)}`
            );
          } else {
            if (soundRef.current) playUnsoldSound();
            showToast(
              'info',
              `${msg.result.type === 'passed' ? 'PASSED' : 'UNSOLD'}: ${msg.result.playerName}`
            );
          }
          return;
        }

        if (msg.type === 'chat:message' && msg.message) {
          setRoom((prev) =>
            prev
              ? { ...prev, chat: [...prev.chat.slice(-99), msg.message] }
              : prev
          );
          return;
        }

        if (msg.type === 'reaction:burst' && msg.reaction) {
          const rx = {
            ...msg.reaction,
            leftPct: 12 + Math.random() * 72,
            driftPx: Math.round((Math.random() - 0.5) * 44),
          };
          setReactions((prev) => [...prev.slice(-14), rx]);
          setTimeout(() => {
            setReactions((prev) => prev.filter((item) => item.id !== rx.id));
          }, 2500);
          return;
        }

        if (msg.type === 'voice:peers') {
          setRoom((prev) =>
            prev ? { ...prev, voicePeers: msg.voicePeers || [] } : prev
          );
          voiceHandlerRef.current?.(msg);
          return;
        }

        if (msg.type === 'rtc:offer' || msg.type === 'rtc:answer' || msg.type === 'rtc:ice') {
          voiceHandlerRef.current?.(msg);
          return;
        }

        if (msg.type === 'kicked') {
          showToast('error', msg.message || 'You were removed from the room.');
          cancelled = true;
          ws.close();
          setTimeout(() => navigate('/dashboard'), 1200);
        }
      };

      ws.onclose = (ev) => {
        if (cancelled) return;
        setWsStatus('closed');
        if (ev.code === 1000 || ev.code === 1006) {
          reconnectTimer = setTimeout(connect, 2200);
        }
      };

      ws.onerror = () => {
        ws.close();
      };
    };

    connect();

    return () => {
      cancelled = true;
      if (reconnectTimer) clearTimeout(reconnectTimer);
      if (wsRef.current) {
        wsRef.current.close();
        wsRef.current = null;
      }
    };
  }, [joinedName, roomCode, selfId, navigate, showToast]);

  // Smooth server-synced countdown timer (for active lot AND auto-next countdown!)
  useEffect(() => {
    if (!room) {
      setTimeLeftSec(0);
      setNextInSec(0);
      setCountdownSec(0);
      return;
    }

    const updateClock = () => {
      const serverNow = Date.now() + serverOffsetMs;

      if (room.status === 'countdown' && typeof room.countdownEndsAtMs === 'number') {
        const ms = Math.max(0, room.countdownEndsAtMs - serverNow);
        const secs = Math.ceil(ms / 1000);
        setCountdownSec(secs);
        if (secs > 0 && secs !== prevCountdownRef.current && soundRef.current) {
          playWarningTick();
        }
        prevCountdownRef.current = secs;
        return;
      } else {
        setCountdownSec(0);
        prevCountdownRef.current = 0;
      }

      if (room.status === 'live' && room.currentLot) {
        const ms = Math.max(0, room.currentLot.deadlineAtMs - serverNow);
        const secs = Math.ceil(ms / 1000);
        setTimeLeftSec(secs);
        setNextInSec(0);
        if (secs > 0 && secs <= 3 && secs < prevTickRef.current && soundRef.current) {
          playWarningTick();
        }
        prevTickRef.current = secs;
      } else {
        setTimeLeftSec(
          room.currentLot?.pausedRemainingMs
            ? Math.ceil(room.currentLot.pausedRemainingMs / 1000)
            : 0
        );
        if (room.status === 'live' && typeof room.nextPlayerAtMs === 'number') {
          setNextInSec(Math.max(0, Math.ceil((room.nextPlayerAtMs - serverNow) / 1000)));
        } else {
          setNextInSec(0);
        }
      }
    };

    updateClock();
    const id = setInterval(updateClock, 200);
    return () => clearInterval(id);
  }, [room, serverOffsetMs]);

  useEffect(() => {
    if (activeTab === 'chat') {
      chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [room?.chat?.length, activeTab]);

  // Ask name if a friend clicked a shared link directly (ZERO login!)
  if (!joinedName) {
    return (
      <div className="arena-grid flex flex-1 items-center justify-center px-4 py-16">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const clean = nameInput.trim();
            if (!clean) return;
            saveDisplayName(clean);
            setJoinedName(clean);
          }}
          className="w-full max-w-md rounded-3xl border border-[#dfb462]/30 bg-[#0b1221]/90 p-7 shadow-2xl backdrop-blur-xl"
        >
          <span className="text-[10px] font-bold uppercase tracking-[0.2em] text-[#ebd094]">
            Join Room • {roomCode}
          </span>
          <h1 className="mt-2 font-display text-2xl font-extrabold text-white">
            What should we call you?
          </h1>
          <p className="mt-1.5 text-sm text-[#9fb2cc]">
            No account needed — enter your name and pick one of the 11 IPL teams.
          </p>
          <input
            type="text"
            autoFocus
            required
            maxLength={30}
            value={nameInput}
            onChange={(e) => setNameInput(e.target.value)}
            placeholder="Your display name"
            className="mt-5 w-full rounded-xl border border-[#94b3e0]/25 bg-[#060a14] px-4 py-3 text-sm text-white focus:border-[#dfb462] focus:outline-none"
          />
          <button
            type="submit"
            className="btn-sheen mt-4 w-full rounded-xl bg-gradient-to-r from-[#f6e2b3] via-[#dfb462] to-[#c8963e] py-3 text-sm font-extrabold uppercase tracking-[0.1em] text-[#0b1221]"
          >
            Enter Room {roomCode} →
          </button>
        </form>
      </div>
    );
  }

  if (!room) {
    return (
      <div className="arena-grid flex flex-1 flex-col items-center justify-center gap-3 px-4 py-20 text-center">
        <div className="h-9 w-9 animate-spin rounded-full border-2 border-[#94b3e0]/20 border-t-[#dfb462]" />
        <p className="text-sm font-medium text-[#cbd5e1]">
          {wsStatus === 'closed'
            ? `Could not connect to room ${roomCode}. Check the room code or backend server.`
            : `Connecting to Auction Room ${roomCode}...`}
        </p>
        <button
          type="button"
          onClick={() => navigate('/dashboard')}
          className="mt-2 text-xs text-[#ebd094] hover:underline"
        >
          ← Back to Room Hub
        </button>
      </div>
    );
  }

  const isAdmin = room.adminId === selfId;
  const myTeam = room.teams.find((t) => t.ownerId === selfId) || null;
  const myRemainingPurse = myTeam ? myTeam.initialPurse - myTeam.spentAmount : 0;
  const activeLot = room.currentLot;
  const activePlayer = activeLot
    ? room.players.find((p) => p.id === activeLot.playerId) || null
    : null;
  const currentSet = room.sets.find((s) => s.id === room.currentSetId) || room.sets[0];
  const highestTeam = activeLot?.highestTeamId
    ? room.teams.find((t) => t.id === activeLot.highestTeamId) || null
    : null;

  const minNextBid = activeLot
    ? activeLot.highestTeamId
      ? activeLot.currentBid + room.config.bidIncrement
      : activeLot.basePrice
    : 0;
  const jump50Amount = activeLot
    ? (activeLot.highestTeamId ? activeLot.currentBid : activeLot.basePrice) + 50 * INR_LAKH
    : 0;
  const jump1CrAmount = activeLot
    ? (activeLot.highestTeamId ? activeLot.currentBid : activeLot.basePrice) + 1 * INR_CRORE
    : 0;

  const myTeamNeeds = myTeam ? getTeamNeeds(myTeam, room.config) : null;
  const myOverseasCount = myTeamNeeds?.overseasCount ?? 0;
  const overseasCap = room.config.maxOverseasInSquad ?? 8;
  const canBid = (amount) =>
    room.status === 'live' &&
    Boolean(activeLot) &&
    Boolean(myTeam) &&
    activeLot.highestTeamId !== myTeam.id &&
    myTeam.squad.length < room.config.maxSquadSize &&
    !(activePlayer?.overseas && myOverseasCount >= overseasCap) &&
    myRemainingPurse >= amount &&
    timeLeftSec > 0;
  const participatingTeams = room.teams.filter((t) => Boolean(t.ownerId));

  const copyInvite = () => {
    const shareUrl = `${window.location.origin}/room/${room.code}`;
    navigator.clipboard?.writeText(shareUrl).catch(() => {});
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleChatSubmit = (e) => {
    e.preventDefault();
    const txt = chatInput.trim();
    if (!txt) return;
    if (sendWs({ type: 'chat:send', text: txt })) {
      setChatInput('');
    }
  };

  const timerPct =
    room.currentLot && room.config.bidTimerSeconds
      ? Math.min(100, (timeLeftSec / room.config.bidTimerSeconds) * 100)
      : 0;
  const isUrgent = room.status === 'live' && activeLot && timeLeftSec > 0 && timeLeftSec <= 4;

  const voicePeerMap = new Map((room.voicePeers || []).map((p) => [p.id, p]));
  const unsoldOrPassedCount = room.players.filter(
    (p) => p.status === 'unsold' || p.status === 'passed'
  ).length;
  const upcomingCount = room.players.filter((p) => p.status === 'upcoming').length;

  return (
    <div className="arena-grid flex-1 px-3 py-4 sm:px-5 sm:py-5">
      <div className="mx-auto max-w-[1440px] space-y-4">
        {/* Top Live Room Control Strip */}
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#94b3e0]/15 bg-[#0b1221]/85 px-4 py-3 backdrop-blur-xl">
          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-2">
              <span
                className={`h-2 w-2 rounded-full ${
                  wsStatus === 'open'
                    ? 'bg-emerald-400 animate-pulse'
                    : 'bg-rose-400 animate-ping'
                }`}
              />
              <span className="font-display text-sm font-extrabold text-white sm:text-base">
                {room.name}
              </span>
            </div>

            <button
              type="button"
              onClick={copyInvite}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#dfb462]/35 bg-[#dfb462]/10 px-2.5 py-1 font-mono text-xs font-bold tracking-widest text-[#ebd094] transition hover:bg-[#dfb462]/20"
            >
              {copied ? '✓ LINK COPIED' : `CODE: ${room.code} 📋`}
            </button>

            <span className="rounded-lg border border-[#94b3e0]/15 bg-[#060a14] px-2.5 py-1 text-[11px] font-semibold uppercase tracking-wider text-[#b6c3d8]">
              {room.status === 'lobby'
                ? 'Lobby'
                : room.status === 'live'
                ? `LIVE • ${currentSet?.shortName}`
                : room.status === 'countdown'
                ? 'STARTING…'
                : room.status === 'paused'
                ? 'PAUSED'
                : room.status === 'unsold_ready'
                ? 'UNSOLD PICK'
                : room.status === 'lineup'
                ? 'XI BUILDER'
                : 'RANKINGS'}
            </span>

            {/* Change Display Name Button (Anytime!) */}
            <button
              type="button"
              onClick={() => {
                setRenameValue(joinedName);
                setShowRenameModal(true);
              }}
              title="Change your display name"
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#94b3e0]/20 bg-[#060a14] px-2.5 py-1 text-[11px] font-semibold text-[#e2e8f0] transition hover:border-[#dfb462]/45 hover:text-[#f6e2b3]"
            >
              <span>✏️</span>
              <span className="max-w-[110px] truncate">{joinedName}</span>
            </button>

            {isAdmin && (
              <span className="rounded-lg border border-[#dfb462]/40 bg-[#dfb462]/15 px-2.5 py-1 text-[10px] font-extrabold uppercase tracking-wider text-[#f6e2b3]">
                👑 Admin
              </span>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Quick Voice Chat Control */}
            {voice.joined ? (
              <>
                <button
                  type="button"
                  onClick={voice.toggleMute}
                  className={`rounded-lg border px-3 py-1.5 text-xs font-bold transition ${
                    voice.muted
                      ? 'border-rose-400/40 bg-rose-500/15 text-rose-200'
                      : 'border-emerald-400/40 bg-emerald-500/15 text-emerald-200'
                  }`}
                >
                  {voice.muted ? '🔇 Muted' : '🎙 Mic Live'}
                </button>
                <button
                  type="button"
                  onClick={voice.leaveVoice}
                  className="rounded-lg border border-[#94b3e0]/20 bg-[#060a14] px-2.5 py-1.5 text-xs font-semibold text-[#cbd5e1] hover:bg-white/10"
                >
                  Leave Voice
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={voice.joinVoice}
                className="rounded-lg border border-[#dfb462]/35 bg-[#dfb462]/10 px-3 py-1.5 text-xs font-bold text-[#ebd094] transition hover:bg-[#dfb462]/20"
              >
                🎧 Join Voice ({room.voicePeers?.length || 0})
              </button>
            )}

            <button
              type="button"
              onClick={() => setSoundOn((s) => !s)}
              className="rounded-lg border border-[#94b3e0]/20 bg-[#060a14] px-2.5 py-1.5 text-xs font-semibold text-[#cbd5e1]"
            >
              {soundOn ? '🔊' : '🔇'}
            </button>

            <button
              type="button"
              onClick={() => setShowSquads(true)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#dfb462]/35 bg-[#111b30] px-3.5 py-1.5 text-xs font-bold text-[#f6e2b3] transition hover:border-[#dfb462]/60 hover:bg-[#182644]"
            >
              All Franchises
            </button>
          </div>
        </div>

        {/* Toast feedback */}
        {toast && (
          <div
            className={`rounded-xl border px-4 py-2.5 text-sm font-semibold backdrop-blur ${
              toast.type === 'success'
                ? 'border-[#dfb462]/45 bg-[#dfb462]/15 text-[#f6e2b3]'
                : toast.type === 'error'
                ? 'border-rose-500/45 bg-rose-500/15 text-rose-200'
                : toast.type === 'warn'
                ? 'border-amber-400/45 bg-amber-500/15 text-amber-200'
                : 'border-[#94b3e0]/30 bg-[#111b30]/90 text-[#e2e8f0]'
            }`}
          >
            {toast.message}
          </div>
        )}

        {/* Voice error if mic denied */}
        {voice.error && (
          <div className="rounded-xl border border-rose-500/35 bg-rose-500/10 px-4 py-2 text-xs text-rose-200">
            {voice.error}
          </div>
        )}

        {/* ================== LOBBY VIEW (Pick 1 of 10 Official IPL Franchises) ================== */}
        {room.status === 'lobby' ? (
          <div className="grid gap-5 lg:grid-cols-12">
            <div className="space-y-5 lg:col-span-8">
              <div className="relative overflow-hidden rounded-3xl border border-[#dfb462]/28 bg-gradient-to-br from-[#0e1930]/95 via-[#091122]/95 to-[#060a14]/98 p-6 shadow-[0_24px_80px_-20px_rgba(0,0,0,0.85)] backdrop-blur-xl sm:p-7">
                {/* Subtle ambient top corner glows */}
                <div className="pointer-events-none absolute -left-20 -top-20 h-60 w-60 rounded-full bg-[#dfb462]/10 blur-[90px]" />
                <div className="pointer-events-none absolute -right-20 -top-16 h-56 w-56 rounded-full bg-sky-500/10 blur-[90px]" />

                <div className="relative flex flex-wrap items-center justify-between gap-4">
                  <div>
                    <div className="inline-flex items-center gap-2 rounded-full border border-[#dfb462]/30 bg-[#dfb462]/10 px-3 py-0.5 text-[10px] font-bold uppercase tracking-[0.22em] text-[#f6e2b3]">
                      <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-400" />
                      IPL Draft Lobby • {participatingTeams.length}/10 Claimed
                    </div>
                    <h2 className="mt-2 font-display text-3xl font-extrabold uppercase tracking-wide text-white sm:text-4xl">
                      Choose Your Franchise
                    </h2>
                    <p className="mt-1 text-sm text-[#a6bad4]">
                      Min <strong className="text-[#f6e2b3]">2 teams</strong>, max <strong className="text-[#f6e2b3]">10 teams</strong> to begin • Share room code{' '}
                      <span className="rounded bg-[#dfb462]/15 px-1.5 py-0.5 font-mono font-bold text-[#f6e2b3]">{room.code}</span> with friends.
                    </p>
                  </div>
                  {isAdmin && (
                    <button
                      type="button"
                      disabled={participatingTeams.length < 2}
                      onClick={() => sendWs({ type: 'admin:start' })}
                      className="btn-sheen rounded-xl bg-gradient-to-r from-[#fff0ca] via-[#dfb462] to-[#c8963e] px-6 py-3.5 text-sm font-extrabold uppercase tracking-wider text-[#070d1a] shadow-[0_12px_32px_-8px_rgba(223,180,98,0.5)] transition hover:scale-[1.02] disabled:cursor-not-allowed disabled:opacity-45"
                    >
                      {participatingTeams.length < 2
                        ? `Need ${2 - participatingTeams.length} More Team`
                        : 'Start T20 Auction →'}
                    </button>
                  )}
                </div>

                {/* T20 Squad Rules Summary / Admin Live Config */}
                <div className="relative mt-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-white/[0.09] bg-[#060a14]/75 px-4 py-3">
                  <div className="flex flex-wrap items-center gap-3 text-xs">
                    <span className="font-bold uppercase tracking-wider text-[#ebd094]">
                      T20 Rules:
                    </span>
                    <span className="rounded-lg border border-[#94b3e0]/15 bg-[#111b30] px-2.5 py-1 font-semibold text-white">
                      Squad: {room.config.minSquadSize}–{room.config.maxSquadSize}
                    </span>
                    <span className="rounded-lg border border-[#94b3e0]/15 bg-[#111b30] px-2.5 py-1 font-semibold text-white">
                      Foreign Max: {room.config.maxOverseasInSquad ?? 6} ({room.config.maxOverseasInXi} in XI)
                    </span>
                    <span className="rounded-lg border border-[#94b3e0]/15 bg-[#111b30] px-2.5 py-1 font-semibold text-white">
                      Subs: {room.config.maxSubstitutes ?? 4}
                    </span>
                    <span className="rounded-lg border border-[#94b3e0]/15 bg-[#111b30] px-2.5 py-1 font-semibold text-[#ebd094]">
                      Purse: {formatInr(room.config.startingPurse)}
                    </span>
                  </div>

                  {isAdmin && (
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <select
                        aria-label="Minimum players per team"
                        value={room.config.minSquadSize}
                        onChange={(e) =>
                          sendWs({
                            type: 'admin:update_rules',
                            rules: { minSquadSize: Number(e.target.value) },
                          })
                        }
                        className="rounded-lg border border-[#94b3e0]/20 bg-[#0b1221] px-2 py-1 text-xs font-semibold text-white focus:border-[#dfb462] focus:outline-none"
                      >
                        {[8, 10, 11, 12, 13, 14, 15]
                          .filter((n) => n <= room.config.maxSquadSize)
                          .map((n) => (
                            <option key={n} value={n}>
                              Min {n}
                            </option>
                          ))}
                      </select>
                      <span className="text-[10px] font-bold uppercase tracking-wider text-[#8da3c4]">
                        Max:
                      </span>
                      {[15, 20].map((size) => (
                        <button
                          key={size}
                          type="button"
                          onClick={() =>
                            sendWs({
                              type: 'admin:update_rules',
                              rules: { maxSquadSize: size },
                            })
                          }
                          className={`rounded-lg border px-2.5 py-1 font-bold transition ${
                            room.config.maxSquadSize === size
                              ? 'border-[#dfb462] bg-[#dfb462]/20 text-[#f6e2b3]'
                              : 'border-[#94b3e0]/20 bg-[#0b1221] text-[#9fb2cc] hover:text-white'
                          }`}
                        >
                          {size}
                        </button>
                      ))}
                      <select
                        value={room.config.maxOverseasInSquad ?? 6}
                        onChange={(e) =>
                          sendWs({
                            type: 'admin:update_rules',
                            rules: { maxOverseasInSquad: Number(e.target.value) },
                          })
                        }
                        className="rounded-lg border border-[#94b3e0]/20 bg-[#0b1221] px-2 py-1 text-xs font-semibold text-white focus:border-[#dfb462] focus:outline-none"
                      >
                        <option value={4}>4 Foreign</option>
                        <option value={6}>6 Foreign</option>
                        <option value={8}>8 Foreign</option>
                      </select>
                      <select
                        value={room.config.maxSubstitutes ?? 4}
                        onChange={(e) =>
                          sendWs({
                            type: 'admin:update_rules',
                            rules: { maxSubstitutes: Number(e.target.value) },
                          })
                        }
                        className="rounded-lg border border-[#94b3e0]/20 bg-[#0b1221] px-2 py-1 text-xs font-semibold text-white focus:border-[#dfb462] focus:outline-none"
                      >
                        <option value={0}>0 Subs</option>
                        <option value={2}>2 Subs</option>
                        <option value={3}>3 Subs</option>
                        <option value={4}>4 Subs</option>
                      </select>
                    </div>
                  )}
                </div>

                {/* All 10 Official IPL Franchises Grid — Balanced 2x5 Symmetry! */}
                <div className="relative mt-6 grid grid-cols-2 gap-3.5 sm:grid-cols-3 md:grid-cols-5">
                  {room.teams.map((t) => {
                    const isMine = t.ownerId === selfId;
                    const takenByOther = t.ownerId && !isMine;
                    const teamColor = t.color || '#dfb462';
                    return (
                      <button
                        key={t.id}
                        type="button"
                        disabled={takenByOther}
                        onClick={() => sendWs({ type: 'team:claim', teamId: t.id })}
                        className={`group relative flex flex-col items-center overflow-hidden rounded-2xl border px-3 pb-4 pt-5 text-center transition-all duration-300 ${
                          isMine
                            ? 'scale-[1.02] bg-[#0e192f] shadow-[0_18px_40px_-14px_rgba(0,0,0,0.85)]'
                            : takenByOther
                            ? 'cursor-not-allowed border-white/[0.08] bg-[#060a14]/65 opacity-60'
                            : 'border-white/[0.12] bg-[#070e1c]/85 hover:-translate-y-1 hover:bg-[#0d182d] hover:shadow-[0_18px_38px_-14px_rgba(0,0,0,0.8)]'
                        }`}
                        style={
                          isMine
                            ? {
                                borderColor: teamColor,
                                boxShadow: `0 0 0 1px ${teamColor}66, 0 18px 42px -14px ${teamColor}55`,
                              }
                            : undefined
                        }
                      >
                        {/* Signature Franchise-Color Top Bar */}
                        <div
                          className="absolute inset-x-0 top-0 h-1 transition-all duration-300 group-hover:h-1.5"
                          style={{ backgroundColor: teamColor }}
                        />
                        {/* Soft Radial Team Glow */}
                        <div
                          className="pointer-events-none absolute left-1/2 top-4 h-24 w-24 -translate-x-1/2 rounded-full opacity-20 blur-2xl transition-opacity duration-300 group-hover:opacity-40"
                          style={{ backgroundColor: teamColor }}
                        />

                        <div className="relative">
                          <TeamLogo
                            team={t}
                            size="xl"
                            className="shadow-xl transition-transform duration-300 group-hover:scale-105"
                          />
                        </div>

                        <div className="relative mt-3 font-display text-2xl font-black uppercase leading-none tracking-wide text-white">
                          {t.code}
                        </div>
                        <div className="relative mt-1 truncate text-[11px] font-medium text-[#9fb2cc]">
                          {t.shortName}
                        </div>

                        <div className="relative mt-3 w-full">
                          {isMine ? (
                            <span
                              className="inline-flex w-full items-center justify-center rounded-lg px-2 py-1 text-[10px] font-black uppercase tracking-wider text-[#060a14]"
                              style={{ backgroundColor: teamColor }}
                            >
                              ✓ Your Team
                            </span>
                          ) : takenByOther ? (
                            <span className="inline-flex w-full items-center justify-center truncate rounded-lg border border-white/10 bg-white/[0.04] px-2 py-1 text-[10px] font-semibold text-slate-300">
                              {t.ownerName}
                            </span>
                          ) : (
                            <span className="inline-flex w-full items-center justify-center rounded-lg border border-white/15 bg-white/[0.05] px-2 py-1 text-[10px] font-bold uppercase tracking-wider text-slate-200 transition group-hover:border-[#dfb462]/50 group-hover:bg-[#dfb462]/15 group-hover:text-[#f6e2b3]">
                              Claim Team
                            </span>
                          )}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Connected Friends */}
              <div className="rounded-2xl border border-[#94b3e0]/15 bg-[#0b1221]/80 p-5">
                <h3 className="text-xs font-bold uppercase tracking-[0.18em] text-[#9fb2cc]">
                  Connected Participants ({room.participants.length})
                </h3>
                <div className="mt-3 flex flex-wrap gap-2.5">
                  {room.participants.map((p) => {
                    const pTeam = room.teams.find((t) => t.id === p.teamId);
                    const inVoice = voicePeerMap.has(p.id);
                    return (
                      <div
                        key={p.id}
                        className="inline-flex items-center gap-2 rounded-xl border border-[#94b3e0]/15 bg-[#060a14]/80 px-3 py-2 text-xs"
                      >
                        <span
                          className={`h-2 w-2 rounded-full ${
                            p.online ? 'bg-emerald-400' : 'bg-slate-600'
                          }`}
                        />
                        <span className="font-bold text-white">{p.name}</span>
                        {p.id === room.adminId && <span title="Room Admin">👑</span>}
                        {pTeam && <TeamLogo team={pTeam} size="xs" />}
                        {inVoice && (
                          <span title="In Voice Chat" className="text-emerald-300">
                            {voicePeerMap.get(p.id)?.muted ? '🔇' : '🎙'}
                          </span>
                        )}
                        {isAdmin && p.id !== selfId && (
                          <button
                            type="button"
                            onClick={() => sendWs({ type: 'admin:kick', targetId: p.id })}
                            className="ml-1 text-rose-400 hover:text-rose-300"
                            title="Remove participant"
                          >
                            ×
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Right Sidebar works in Lobby too (Chat + Voice!) */}
            <div className="lg:col-span-4">
              <RoomSidebar
                room={room}
                selfId={selfId}
                isAdmin={isAdmin}
                activeTab={activeTab === 'teams' ? 'chat' : activeTab}
                setActiveTab={setActiveTab}
                chatInput={chatInput}
                setChatInput={setChatInput}
                handleChatSubmit={handleChatSubmit}
                chatEndRef={chatEndRef}
                voice={voice}
                voicePeerMap={voicePeerMap}
                sendWs={sendWs}
              />
            </div>
          </div>
        ) : room.status === 'unsold_ready' ? (
          <UnsoldInterestPanel
            room={room}
            myTeam={myTeam}
            isAdmin={isAdmin}
            sendWs={sendWs}
          />
        ) : room.status === 'lineup' ? (
          <LineupBuilder
            room={room}
            myTeam={myTeam}
            isAdmin={isAdmin}
            sendWs={sendWs}
          />
        ) : room.status === 'completed' ? (
          <RankingsPanel
            room={room}
            rankings={
              room.rankings && room.rankings.length > 0
                ? room.rankings
                : rankTeams({
                    teams: room.teams,
                    players: room.players,
                    config: room.config,
                  })
            }
            onOpenSquads={() => setShowSquads(true)}
          />
        ) : (
          /* ================== LIVE / PAUSED AUCTION VIEW ================== */
          <div className="grid gap-4 lg:grid-cols-12">
            {/* Center Stage */}
            <div className="space-y-4 lg:col-span-8">
              {/* Active Player Spotlight Card */}
              <div className="relative overflow-hidden rounded-3xl border border-[#dfb462]/30 bg-gradient-to-br from-[#0e172a] via-[#09101f] to-[#060a14] p-5 shadow-2xl sm:p-7">
                {/* Live floating emoji reactions overlay */}
                <div className="pointer-events-none absolute inset-0 z-20 overflow-hidden">
                  {reactions.map((rx) => (
                    <div
                      key={rx.id}
                      className="anim-reaction-float absolute bottom-16 inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-[#060a14]/80 px-2.5 py-1 shadow-lg backdrop-blur-sm"
                      style={{
                        left: `${rx.leftPct}%`,
                        '--rx-drift': `${rx.driftPx}px`,
                      }}
                    >
                      <span className="text-lg">{rx.emoji}</span>
                      {rx.teamCode && (
                        <span
                          className="text-[10px] font-black"
                          style={{ color: rx.teamColor }}
                        >
                          {rx.teamCode}
                        </span>
                      )}
                    </div>
                  ))}
                </div>
                {room.status === 'completed' ? (
                  <div className="py-16 text-center">
                    <div className="text-xs font-bold uppercase tracking-[0.22em] text-[#ebd094]">
                      T20 Auction Complete
                    </div>
                    <h2 className="mt-3 font-display text-3xl font-extrabold text-white">
                      All Squads Are Finalized!
                    </h2>
                    <p className="mx-auto mt-2 max-w-md text-sm text-[#9fb2cc]">
                      Review every franchise's purchases, remaining purse, and export the complete auction summary as CSV.
                    </p>
                    <div className="mt-6 flex flex-wrap justify-center gap-3">
                      <button
                        type="button"
                        onClick={() => setShowSquads(true)}
                        className="rounded-xl bg-gradient-to-r from-[#f6e2b3] via-[#dfb462] to-[#c8963e] px-6 py-3 text-sm font-extrabold uppercase tracking-wider text-[#0b1221]"
                      >
                        View All 11 Squads
                      </button>
                      <button
                        type="button"
                        onClick={() => downloadSquadsCsv(room)}
                        className="rounded-xl border border-[#94b3e0]/25 bg-[#111b30] px-6 py-3 text-sm font-bold text-white"
                      >
                        Download CSV
                      </button>
                    </div>
                  </div>
                ) : activePlayer && activeLot ? (
                  <>
                    {/* Top row: Set + Status + Countdown */}
                    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#94b3e0]/12 pb-4">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="rounded-full border border-[#dfb462]/35 bg-[#dfb462]/12 px-3 py-1 text-[10px] font-bold uppercase tracking-[0.18em] text-[#ebd094]">
                          {currentSet?.name} • Round {room.round}
                        </span>
                        {room.status === 'paused' && (
                          <span className="rounded-full border border-amber-400/50 bg-amber-500/15 px-3 py-1 text-[10px] font-bold uppercase tracking-wider text-amber-200">
                            Paused
                          </span>
                        )}
                        {isAdmin && (
                          <>
                            <button
                              type="button"
                              onClick={() => sendWs({ type: 'admin:pass_player' })}
                              className="inline-flex items-center gap-1 rounded-full border border-[#94b3e0]/25 bg-[#111b30] px-2.5 py-1 text-[10px] font-bold text-[#e2e8f0] transition hover:border-[#dfb462]/50 hover:text-[#f6e2b3]"
                            >
                              <Icon name="skip" />
                              Skip Player
                            </button>
                            <button
                              type="button"
                              onClick={() => sendWs({ type: 'admin:pass_set', setId: room.currentSetId })}
                              className="inline-flex items-center gap-1 rounded-full border border-[#dfb462]/30 bg-[#dfb462]/10 px-2.5 py-1 text-[10px] font-bold text-[#f6e2b3] transition hover:bg-[#dfb462]/20"
                            >
                              <Icon name="fastforward" />
                              Skip Set
                            </button>
                          </>
                        )}
                      </div>

                      <div className="flex items-center gap-3">
                        <span className="text-[11px] font-semibold uppercase tracking-widest text-[#8da3c4]">
                          Clock
                        </span>
                        <div
                          className={`min-w-[3.6rem] rounded-xl border px-3 py-1.5 text-center font-mono text-xl font-black tabular-nums ${
                            isUrgent
                              ? 'border-rose-500/60 bg-rose-500/20 text-rose-200 animate-pulse'
                              : 'border-[#dfb462]/40 bg-[#dfb462]/10 text-[#f6e2b3]'
                          }`}
                        >
                          {timeLeftSec}s
                        </div>
                      </div>
                    </div>

                    {/* Smooth Timer Bar */}
                    <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-[#94b3e0]/15">
                      <div
                        className={`h-full transition-all duration-200 ${
                          isUrgent
                            ? 'bg-rose-500'
                            : 'bg-gradient-to-r from-[#f6e2b3] via-[#dfb462] to-[#c8963e]'
                        }`}
                        style={{ width: `${timerPct}%` }}
                      />
                    </div>

                    {/* Player Details — Large crisp portrait & bold readable stats */}
                    <div className="mt-6 flex flex-col gap-6 sm:flex-row sm:items-center">
                      <div className="relative mx-auto h-60 w-48 shrink-0 overflow-hidden rounded-2xl border-2 border-[#dfb462]/55 bg-[#060a14] shadow-[0_24px_56px_-14px_rgba(0,0,0,0.9)] sm:mx-0 sm:h-64 sm:w-52">
                        {activePlayer.photo ? (
                          <img
                            src={activePlayer.photo}
                            alt={activePlayer.name}
                            className="h-full w-full object-cover object-top"
                          />
                        ) : (
                          <div className="flex h-full w-full flex-col items-center justify-center bg-gradient-to-br from-[#142342] to-[#080e1d]">
                            <span className="font-display text-5xl font-black text-[#ebd094]">
                              {getInitials(activePlayer.name)}
                            </span>
                            <span className="mt-1.5 text-xs font-semibold uppercase tracking-widest text-[#8da3c4]">
                              {activePlayer.country}
                            </span>
                          </div>
                        )}
                        <div className="pointer-events-none absolute inset-x-0 bottom-0 h-14 bg-gradient-to-t from-[#060a14]/85 to-transparent" />
                        <span
                          className={`absolute left-2.5 top-2.5 rounded-md px-2 py-0.5 text-[10px] font-black uppercase tracking-wider shadow ${
                            activePlayer.overseas
                              ? 'bg-[#1d4ed8]/95 text-white'
                              : 'bg-[#dfb462] text-[#060a14]'
                          }`}
                        >
                          {activePlayer.overseas ? 'OS' : 'IN'}
                        </span>
                      </div>

                      <div className="flex-1 text-center sm:text-left">
                        <div className="text-xs font-bold uppercase tracking-[0.2em] text-[#ebd094] sm:text-sm">
                          {PLAYER_ROLE_LABELS[activePlayer.role] || activePlayer.role} •{' '}
                          {activePlayer.country}
                        </div>
                        <h2 className="mt-1.5 font-display text-4xl font-black tracking-tight text-white sm:text-5xl">
                          {activePlayer.name}
                        </h2>
                        <PlayerProfilePills
                          player={activePlayer}
                          size="md"
                          className="mt-2.5 justify-center sm:justify-start"
                        />
                        <div className="mt-3 flex flex-wrap items-center justify-center gap-2.5 sm:justify-start">
                          <span className="inline-flex items-center gap-2 rounded-xl border border-[#dfb462]/30 bg-[#060a14]/80 px-3.5 py-1.5 text-sm text-[#cbd5e1]">
                            Base Price:{' '}
                            <span className="font-mono font-extrabold text-[#f6e2b3]">
                              {formatInr(activeLot.basePrice)}
                            </span>
                          </span>
                          <span
                            className={`rounded-xl border px-3 py-1.5 text-xs font-bold uppercase tracking-wider ${
                              activePlayer.overseas
                                ? 'border-sky-400/35 bg-sky-500/15 text-sky-200'
                                : 'border-[#dfb462]/35 bg-[#dfb462]/12 text-[#ebd094]'
                            }`}
                          >
                            {activePlayer.overseas ? 'Overseas' : 'Indian'}
                          </span>
                        </div>

                        {/* Real IPL Career Stats Strip (Cricsheet ball-by-ball) */}
                        {activePlayer.stats && activePlayer.stats.matches > 0 && (
                          <div className="mt-4">
                            <div className="grid grid-cols-5 gap-2">
                              {activePlayer.role === 'pace_bowler' || activePlayer.role === 'spin_bowler' ? (
                                <>
                                  <StatPill label="MAT" value={activePlayer.stats.matches} />
                                  <StatPill label="WKTS" value={activePlayer.stats.wickets} highlight />
                                  <StatPill label="ECON" value={activePlayer.stats.economy} />
                                  <StatPill label="AVG" value={activePlayer.stats.bowlingAverage || '-'} />
                                  <StatPill label="BEST" value={activePlayer.stats.bestBowling || '-'} />
                                </>
                              ) : activePlayer.role === 'all_rounder' ? (
                                <>
                                  <StatPill label="MAT" value={activePlayer.stats.matches} />
                                  <StatPill label="RUNS" value={activePlayer.stats.runs.toLocaleString('en-IN')} highlight />
                                  <StatPill label="SR" value={activePlayer.stats.strikeRate} />
                                  <StatPill label="WKTS" value={activePlayer.stats.wickets} highlight />
                                  <StatPill label="ECON" value={activePlayer.stats.economy || '-'} />
                                </>
                              ) : (
                                <>
                                  <StatPill label="MAT" value={activePlayer.stats.matches} />
                                  <StatPill label="RUNS" value={activePlayer.stats.runs.toLocaleString('en-IN')} highlight />
                                  <StatPill label="AVG" value={activePlayer.stats.average} />
                                  <StatPill label="SR" value={activePlayer.stats.strikeRate} />
                                  <StatPill label="50/100" value={`${activePlayer.stats.fifties}/${activePlayer.stats.hundreds}`} />
                                </>
                              )}
                            </div>
                            <div className="mt-2 text-[11px] text-[#7f97b8]">
                              Source: {activePlayer.stats.source || 'Cricsheet IPL'} • Updated {activePlayer.stats.updatedAt} • {activePlayer.stats.seasons} seasons
                            </div>
                          </div>
                        )}
                      </div>
                    </div>

                    {/* Current Highest Bid Box */}
                    <div
                      key={flashKey}
                      className={`mt-6 flex flex-col items-center justify-between gap-4 rounded-2xl border border-[#94b3e0]/16 bg-[#060a14]/80 p-5 sm:flex-row ${
                        flashKey > 0 ? 'animate-bid-flash' : ''
                      }`}
                    >
                      <div className="text-center sm:text-left">
                        <div className="text-[10px] font-bold uppercase tracking-[0.2em] text-[#8da3c4]">
                          {highestTeam ? 'Priority #1 Highest Bid' : 'Waiting for Opening Bid'}
                        </div>
                        <div className="text-champagne mt-1 font-display text-4xl font-extrabold tabular-nums sm:text-5xl">
                          {formatInr(activeLot.currentBid || activeLot.basePrice)}
                        </div>
                      </div>

                      <div className="text-center sm:text-right">
                        <div className="text-[10px] font-bold uppercase tracking-[0.2em] text-[#8da3c4]">
                          Holding Hammer
                        </div>
                        {highestTeam ? (
                          <div className="mt-1.5 inline-flex items-center gap-2.5 rounded-xl border border-[#dfb462]/30 bg-[#111b30] px-3.5 py-2">
                            <TeamLogo team={highestTeam} size="sm" />
                            <div className="text-left">
                              <div className="font-display text-sm font-extrabold leading-tight text-white">
                                {highestTeam.code}
                              </div>
                              <div className="text-[11px] text-[#9fb2cc]">
                                {activeLot.highestBidderName}
                              </div>
                            </div>
                          </div>
                        ) : (
                          <div className="mt-1.5 text-sm font-medium text-[#6f85a6]">
                            First bidder gets priority!
                          </div>
                        )}
                      </div>
                    </div>

                    {/* Bidder Controls */}
                    <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
                      {myTeam ? (
                        <div className="flex flex-wrap items-center gap-2.5">
                          <button
                            type="button"
                            disabled={!canBid(minNextBid)}
                            onClick={() => sendWs({ type: 'bid:submit', amount: minNextBid })}
                            className="btn-sheen rounded-xl bg-gradient-to-r from-[#f6e2b3] via-[#dfb462] to-[#c8963e] px-6 py-3.5 text-sm font-extrabold uppercase tracking-[0.08em] text-[#0b1221] shadow-lg transition hover:scale-[1.02] active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-40"
                          >
                            {activeLot.highestTeamId === myTeam.id
                              ? `You Lead (${myTeam.code})`
                              : `BID ${formatInr(minNextBid)}`}
                          </button>
                          <button
                            type="button"
                            disabled={!canBid(jump50Amount)}
                            onClick={() => sendWs({ type: 'bid:submit', amount: jump50Amount })}
                            className="rounded-xl border border-[#dfb462]/40 bg-[#dfb462]/10 px-4 py-3.5 text-xs font-bold uppercase text-[#ebd094] transition hover:bg-[#dfb462]/20 disabled:opacity-35"
                          >
                            +₹50 L
                          </button>
                          <button
                            type="button"
                            disabled={!canBid(jump1CrAmount)}
                            onClick={() => sendWs({ type: 'bid:submit', amount: jump1CrAmount })}
                            className="rounded-xl border border-[#94b3e0]/25 bg-[#111b30] px-4 py-3.5 text-xs font-bold uppercase text-white transition hover:border-[#dfb462]/50 disabled:opacity-35"
                          >
                            +₹1 Cr
                          </button>
                        </div>
                      ) : (
                        <div className="text-sm text-[#ebd094]">
                          Claim one of the 11 teams in the Teams tab to bid!
                        </div>
                      )}

                      {myTeam && myTeamNeeds && (
                        <div className="text-right">
                          <div className="text-[10px] font-semibold uppercase tracking-wider text-[#8da3c4]">
                            {myTeam.code} • {myTeamNeeds.squadCount}/{room.config.minSquadSize}–{room.config.maxSquadSize}
                          </div>
                          <div className="font-mono text-base font-extrabold text-[#ebd094]">
                            {formatInr(myRemainingPurse)}
                          </div>
                          <div className="text-[10px] text-[#9fb2cc]">
                            IN {myTeamNeeds.indianCount}
                            {myTeamNeeds.indianNeeded > 0 ? ` (need ≥${myTeamNeeds.indianNeeded})` : ' ✓'} • OS {myTeamNeeds.overseasCount}/{overseasCap}
                            {myTeamNeeds.totalNeeded > 0 ? ` • Need ${myTeamNeeds.totalNeeded} more` : ' • Min Met ✓'}
                          </div>
                          {activePlayer?.overseas && myOverseasCount >= overseasCap && (
                            <div className="text-[10px] font-bold text-rose-300">
                              Overseas squad limit reached
                            </div>
                          )}
                        </div>
                      )}
                    </div>

                    {/* Live Bidding Emoji Reactions Bar */}
                    <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-[#94b3e0]/10 pt-3.5">
                      <span className="text-[10px] font-bold uppercase tracking-[0.18em] text-[#8da3c4]">
                        React Live
                      </span>
                      <div className="flex flex-wrap items-center gap-1.5">
                        {REACTION_EMOJIS.map((emoji) => (
                          <button
                            key={emoji}
                            type="button"
                            onClick={() => sendWs({ type: 'reaction:send', emoji })}
                            className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#94b3e0]/15 bg-[#060a14]/75 text-base transition hover:-translate-y-0.5 hover:scale-110 hover:border-[#dfb462]/45 hover:bg-[#111b30] active:scale-95"
                            title={`Send ${emoji}`}
                          >
                            {emoji}
                          </button>
                        ))}
                      </div>
                    </div>
                  </>
                ) : room.lastResult?.type === 'sold' ? (
                  <SoldCelebrationCard
                    result={room.lastResult}
                    player={room.players.find((p) => p.id === room.lastResult.playerId)}
                    team={room.teams.find((t) => t.id === room.lastResult.teamId)}
                    config={room.config}
                    nextInSec={nextInSec}
                    isAdmin={isAdmin}
                    onNextNow={() => sendWs({ type: 'admin:next' })}
                    unsoldCount={unsoldOrPassedCount}
                    onReauction={() => sendWs({ type: 'admin:reauction' })}
                  />
                ) : (
                  <div className="py-12 text-center">
                    <div className="text-xs font-bold uppercase tracking-[0.22em] text-[#ebd094]">
                      {room.lastResult?.type === 'set_passed'
                        ? `PASSED ${room.lastResult.setName.toUpperCase()}`
                        : room.lastResult?.type === 'passed'
                        ? 'PLAYER PASSED'
                        : room.lastResult?.type === 'unsold'
                        ? 'PLAYER UNSOLD'
                        : 'READY FOR NEXT LOT'}
                    </div>
                    <h2 className="mt-2 font-display text-2xl font-extrabold text-white">
                      {room.lastResult?.type === 'set_passed'
                        ? `Skipped ${room.lastResult.passedCount} players — moving to ${currentSet?.name}`
                        : nextInSec > 0
                        ? `Next player automatically opens in ${nextInSec}s…`
                        : 'Waiting for next player'}
                    </h2>
                    {nextInSec > 0 && (
                      <div className="mx-auto mt-4 h-1.5 w-48 overflow-hidden rounded-full bg-[#94b3e0]/15">
                        <div className="anim-progress h-full w-full bg-gradient-to-r from-[#f6e2b3] to-[#c8963e]" />
                      </div>
                    )}
                    {isAdmin && (
                      <div className="mt-6 flex flex-wrap justify-center gap-3">
                        <button
                          type="button"
                          onClick={() => sendWs({ type: 'admin:next' })}
                          className="btn-sheen inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-[#f6e2b3] via-[#dfb462] to-[#c8963e] px-6 py-3 text-sm font-extrabold uppercase tracking-wider text-[#0b1221]"
                        >
                          <Icon name="play" />
                          {upcomingCount > 0 ? 'Open Next Now' : 'Finish Auction'}
                        </button>
                        {unsoldOrPassedCount > 0 && (
                          <button
                            type="button"
                            onClick={() => sendWs({ type: 'admin:open_unsold_round' })}
                            className="inline-flex items-center gap-2 rounded-xl border border-[#dfb462]/40 bg-[#dfb462]/12 px-5 py-3 text-sm font-bold text-[#f6e2b3] hover:bg-[#dfb462]/20"
                          >
                            <Icon name="refresh" />
                            Unsold Interest Round ({unsoldOrPassedCount})
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => sendWs({ type: 'admin:start_lineup' })}
                          className="inline-flex items-center gap-2 rounded-xl border border-sky-400/40 bg-sky-500/15 px-5 py-3 text-sm font-bold text-sky-200 hover:bg-sky-500/25"
                        >
                          <Icon name="sparkles" />
                          Proceed to XI &amp; Subs →
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* Professional Broadcast Admin Control Console */}
              {isAdmin && room.status !== 'completed' && (
                <div className="overflow-hidden rounded-2xl border border-[#dfb462]/28 bg-gradient-to-b from-[#0e172a]/95 to-[#080e1c]/95 shadow-xl backdrop-blur-xl">
                  <div className="flex items-center justify-between border-b border-[#94b3e0]/12 bg-[#060a14]/55 px-5 py-2.5">
                    <div className="flex items-center gap-2">
                      <span className="h-2 w-2 rounded-full bg-[#dfb462]" />
                      <span className="text-[11px] font-bold uppercase tracking-[0.2em] text-[#ebd094]">
                        Auctioneer Console
                      </span>
                    </div>
                    <span className="text-[10px] font-medium uppercase tracking-widest text-[#6f85a6]">
                      Host Only • Auto-Next Enabled
                    </span>
                  </div>

                  <div className="grid gap-3 p-4 sm:grid-cols-3">
                    {/* Lot Actions */}
                    <div className="space-y-1.5">
                      <div className="text-[9px] font-bold uppercase tracking-[0.18em] text-[#6f85a6]">
                        Active Lot
                      </div>
                      <div className="grid grid-cols-2 gap-1.5">
                        <button
                          type="button"
                          disabled={!activeLot}
                          onClick={() => sendWs({ type: 'admin:force_sold' })}
                          className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-[#dfb462]/45 bg-gradient-to-b from-[#dfb462]/25 to-[#c8963e]/15 px-3 py-2.5 text-[11px] font-bold text-[#f6e2b3] transition hover:from-[#dfb462]/35 hover:to-[#c8963e]/25 disabled:cursor-not-allowed disabled:opacity-30"
                        >
                          <Icon name="gavel" />
                          Force Sold
                        </button>
                        <button
                          type="button"
                          disabled={!activeLot}
                          onClick={() => sendWs({ type: 'admin:pass_player' })}
                          className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-[#94b3e0]/22 bg-[#111b30] px-3 py-2.5 text-[11px] font-semibold text-[#e2e8f0] transition hover:border-[#dfb462]/40 hover:bg-[#16233d] disabled:cursor-not-allowed disabled:opacity-30"
                        >
                          <Icon name="skip" />
                          Skip Player Bid
                        </button>
                        <button
                          type="button"
                          disabled={!activeLot || activeLot.bids.length === 0}
                          onClick={() => sendWs({ type: 'admin:undo_bid' })}
                          className="col-span-2 inline-flex items-center justify-center gap-1.5 rounded-xl border border-[#94b3e0]/18 bg-[#0b1221] px-3 py-2 text-[11px] font-semibold text-[#cbd5e1] transition hover:border-[#94b3e0]/40 hover:text-white disabled:cursor-not-allowed disabled:opacity-30"
                        >
                          <Icon name="undo" />
                          Undo Last Bid
                        </button>
                      </div>
                    </div>

                    {/* Flow Controls */}
                    <div className="space-y-1.5">
                      <div className="text-[9px] font-bold uppercase tracking-[0.18em] text-[#6f85a6]">
                        Flow Control
                      </div>
                      <div className="grid grid-cols-2 gap-1.5">
                        {room.status === 'live' ? (
                          <button
                            type="button"
                            onClick={() => sendWs({ type: 'admin:pause' })}
                            className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-[#94b3e0]/22 bg-[#111b30] px-3 py-2.5 text-[11px] font-semibold text-white transition hover:border-[#dfb462]/45 hover:bg-[#16233d]"
                          >
                            <Icon name="pause" />
                            Pause
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => sendWs({ type: 'admin:resume' })}
                            className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-emerald-400/40 bg-emerald-500/15 px-3 py-2.5 text-[11px] font-bold text-emerald-200 transition hover:bg-emerald-500/25"
                          >
                            <Icon name="play" />
                            Resume
                          </button>
                        )}
                        <button
                          type="button"
                          disabled={Boolean(activeLot)}
                          onClick={() => sendWs({ type: 'admin:next' })}
                          className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-[#dfb462]/35 bg-[#dfb462]/12 px-3 py-2.5 text-[11px] font-bold text-[#f6e2b3] transition hover:bg-[#dfb462]/22 disabled:cursor-not-allowed disabled:opacity-30"
                        >
                          <Icon name="play" />
                          Next Now
                        </button>
                        <button
                          type="button"
                          onClick={() => sendWs({ type: 'admin:pass_set', setId: room.currentSetId })}
                          className="col-span-2 inline-flex items-center justify-center gap-1.5 rounded-xl border border-[#94b3e0]/20 bg-[#0b1221] px-3 py-2 text-[11px] font-semibold text-[#ebd094] transition hover:border-[#dfb462]/45 hover:bg-[#dfb462]/10"
                        >
                          <Icon name="fastforward" />
                          Skip Whole {currentSet?.shortName} Set
                        </button>
                      </div>
                    </div>

                    {/* Session Controls */}
                    <div className="space-y-1.5">
                      <div className="text-[9px] font-bold uppercase tracking-[0.18em] text-[#6f85a6]">
                        Session
                      </div>
                      <div className="grid grid-cols-2 gap-1.5">
                        <button
                          type="button"
                          disabled={Boolean(activeLot) || unsoldOrPassedCount === 0}
                          onClick={() => sendWs({ type: 'admin:open_unsold_round' })}
                          title="All teams pick ≥7 interested unsold players & click Ready"
                          className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-[#dfb462]/35 bg-[#dfb462]/12 px-2.5 py-2.5 text-[11px] font-bold text-[#f6e2b3] transition hover:bg-[#dfb462]/20 disabled:cursor-not-allowed disabled:opacity-30"
                        >
                          <Icon name="refresh" />
                          Unsold Round ({unsoldOrPassedCount})
                        </button>
                        <button
                          type="button"
                          disabled={Boolean(activeLot) || unsoldOrPassedCount === 0}
                          onClick={() => sendWs({ type: 'admin:auto_fill' })}
                          title="Smartly fills teams below minimum from unsold/passed players"
                          className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-sky-400/30 bg-sky-500/12 px-2.5 py-2.5 text-[11px] font-semibold text-sky-200 transition hover:bg-sky-500/20 disabled:cursor-not-allowed disabled:opacity-30"
                        >
                          <Icon name="sparkles" />
                          Auto-Fill
                        </button>
                        <button
                          type="button"
                          onClick={() => sendWs({ type: 'admin:start_lineup' })}
                          className="col-span-2 inline-flex items-center justify-center gap-1.5 rounded-xl border border-emerald-400/35 bg-emerald-500/12 px-3 py-2 text-[11px] font-bold text-emerald-200 transition hover:bg-emerald-500/22"
                        >
                          <Icon name="sparkles" />
                          Lock Squads &amp; Build Playing XI →
                        </button>
                        <button
                          type="button"
                          onClick={() => setShowEndConfirm(true)}
                          className="col-span-2 inline-flex items-center justify-center gap-1.5 rounded-xl border border-rose-500/45 bg-rose-500/14 px-3 py-2 text-[11px] font-extrabold uppercase tracking-wider text-rose-200 transition hover:bg-rose-500/25"
                        >
                          <Icon name="flag" />
                          End Auction
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* Priority FIFO Bid Queue */}
              <div className="rounded-2xl border border-[#94b3e0]/15 bg-[#0b1221]/80 p-5">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-extrabold uppercase tracking-[0.2em] text-[#cbd5e1]">
                    FIFO Bid Priority Queue
                  </h3>
                  <span className="text-[11px] text-[#8da3c4]">
                    First bid processed gets Priority #1
                  </span>
                </div>

                <div className="mt-3 max-h-48 space-y-2 overflow-y-auto pr-1">
                  {!activeLot || activeLot.bids.length === 0 ? (
                    <div className="rounded-xl border border-dashed border-[#94b3e0]/15 py-5 text-center text-xs text-[#6f85a6]">
                      No bids yet for this lot — tap BID to claim Priority #1!
                    </div>
                  ) : (
                    activeLot.bids.map((b, idx) => (
                      <div
                        key={b.seq}
                        className={`flex items-center justify-between rounded-xl border px-3.5 py-2 text-xs ${
                          idx === 0
                            ? 'border-[#dfb462]/50 bg-[#dfb462]/12'
                            : 'border-[#94b3e0]/10 bg-[#060a14]/60'
                        }`}
                      >
                        <div className="flex items-center gap-2.5">
                          <span className="font-mono text-[10px] font-bold text-[#8da3c4]">
                            #{b.seq}
                          </span>
                          <TeamLogo teamId={b.teamId} code={b.teamCode} color={b.teamColor} size="xs" />
                          <span className="font-bold text-white">{b.teamCode}</span>
                          <span className="text-[#9fb2cc]">{b.bidderName}</span>
                          {idx === 0 && (
                            <span className="rounded bg-[#dfb462]/25 px-1.5 py-0.5 text-[9px] font-extrabold uppercase text-[#f6e2b3]">
                              Priority #1
                            </span>
                          )}
                        </div>
                        <span className="font-mono text-sm font-extrabold text-[#ebd094] tabular-nums">
                          {formatInr(b.amount)}
                        </span>
                      </div>
                    ))
                  )}
                </div>
              </div>

              {/* Participating Teams Live Board (Purse, Overseas, & Bought Players!) */}
              <div className="rounded-2xl border border-[#94b3e0]/15 bg-[#0b1221]/85 p-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-xs font-extrabold uppercase tracking-[0.2em] text-[#cbd5e1]">
                      Participating Teams ({participatingTeams.length}/10)
                    </h3>
                    <p className="mt-0.5 text-[11px] text-[#8da3c4]">
                      Purse left, squad slots, overseas cap &amp; signed players — tap any team to expand
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowSquads(true)}
                    className="rounded-lg border border-[#dfb462]/30 bg-[#dfb462]/10 px-3 py-1 text-[11px] font-bold text-[#ebd094] hover:bg-[#dfb462]/20"
                  >
                    View All Rosters
                  </button>
                </div>

                <div className="mt-4 grid gap-3 sm:grid-cols-2">
                  {participatingTeams.map((t) => {
                    const remaining = t.initialPurse - t.spentAmount;
                    const needs = getTeamNeeds(t, room.config);
                    const isLead = activeLot?.highestTeamId === t.id;
                    const isExpanded = expandedTeamId === t.id;
                    return (
                      <div
                        key={t.id}
                        className={`rounded-2xl border p-3.5 transition ${
                          isLead
                            ? 'border-[#dfb462]/65 bg-[#dfb462]/12 shadow-[0_0_24px_-10px_rgba(223,180,98,0.45)]'
                            : t.ownerId === selfId
                            ? 'border-[#dfb462]/30 bg-[#111b30]/85'
                            : 'border-[#94b3e0]/14 bg-[#060a14]/75'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => setExpandedTeamId(isExpanded ? null : t.id)}
                          className="flex w-full items-center justify-between gap-2 text-left"
                        >
                          <div className="flex items-center gap-2.5">
                            <TeamLogo team={t} size="md" />
                            <div>
                              <div className="flex items-center gap-1.5">
                                <span className="font-display text-sm font-extrabold text-white">
                                  {t.code}
                                </span>
                                <span className="text-[11px] text-[#9fb2cc]">
                                  {t.ownerName}
                                </span>
                                {isLead && (
                                  <span className="rounded bg-[#dfb462]/25 px-1.5 py-0.5 text-[9px] font-black uppercase text-[#f6e2b3]">
                                    #1
                                  </span>
                                )}
                              </div>
                              <div className="mt-0.5 text-[10px] text-[#8da3c4]">
                                Squad {needs.squadCount}/{room.config.minSquadSize}–{room.config.maxSquadSize} • IN {needs.indianCount} • OS {needs.overseasCount}/{overseasCap}
                              </div>
                            </div>
                          </div>
                          <div className="text-right">
                            <div className="font-mono text-sm font-extrabold text-[#ebd094] tabular-nums">
                              {formatInr(remaining)}
                            </div>
                            <div className="text-[10px] text-[#6f85a6]">
                              Spent {formatInr(t.spentAmount)} {isExpanded ? '▴' : '▾'}
                            </div>
                          </div>
                        </button>

                        {/* Live Indian / Foreign / Role Needs Tracker after every buy! */}
                        <div className="mt-2.5 flex flex-wrap items-center gap-1.5 border-t border-[#94b3e0]/10 pt-2">
                          {needs.isMinMet ? (
                            <span className="rounded-md bg-emerald-500/15 px-2 py-0.5 text-[10px] font-bold text-emerald-300">
                              ✓ Min Squad &amp; IN Quota Met
                            </span>
                          ) : (
                            <>
                              {needs.totalNeeded > 0 && (
                                <span className="rounded-md border border-[#dfb462]/30 bg-[#dfb462]/10 px-2 py-0.5 text-[10px] font-bold text-[#f6e2b3]">
                                  Need {needs.totalNeeded} more
                                </span>
                              )}
                              {needs.indianNeeded > 0 && (
                                <span className="rounded-md border border-amber-400/30 bg-amber-500/10 px-2 py-0.5 text-[10px] font-bold text-amber-200">
                                  ≥{needs.indianNeeded} IN needed
                                </span>
                              )}
                              <span className="rounded-md bg-[#111b30] px-2 py-0.5 text-[10px] font-semibold text-[#9fb2cc]">
                                OS left: {needs.overseasSlotsLeft}
                              </span>
                            </>
                          )}
                          {needs.missingRoles.slice(0, 3).map((mr) => (
                            <span
                              key={mr.role}
                              className="rounded-md border border-sky-400/20 bg-sky-500/10 px-1.5 py-0.5 text-[9px] font-semibold text-sky-200"
                            >
                              +{mr.count} {mr.label}
                            </span>
                          ))}
                        </div>

                        {/* Detailed bought players list with real photos & stats when clicked! */}
                        {t.squad.length > 0 ? (
                          isExpanded ? (
                            <div className="mt-2.5 max-h-60 space-y-1.5 overflow-y-auto border-t border-[#94b3e0]/12 pt-2.5 pr-1">
                              {t.squad.map((p) => {
                                const fullP = room.players.find((rp) => rp.id === p.id) || p;
                                return (
                                  <div
                                    key={p.id}
                                    className="flex items-center justify-between gap-2 rounded-xl border border-[#94b3e0]/12 bg-[#0b1221]/90 p-2"
                                  >
                                    <div className="flex min-w-0 items-center gap-2.5">
                                      <PlayerThumb player={fullP} size="md" />
                                      <div className="min-w-0">
                                        <div className="flex items-center gap-1.5">
                                          <span className="truncate text-xs font-bold text-white">
                                            {p.name}
                                          </span>
                                          <span
                                            className={`shrink-0 rounded px-1 py-0.5 text-[8px] font-bold uppercase ${
                                              p.overseas
                                                ? 'bg-sky-500/20 text-sky-300'
                                                : 'bg-[#dfb462]/15 text-[#ebd094]'
                                            }`}
                                          >
                                            {p.overseas ? 'OS' : 'IN'}
                                          </span>
                                          {p.autoAssigned && (
                                            <span
                                              title={p.assignReason}
                                              className="shrink-0 rounded bg-sky-500/25 px-1 py-0.5 text-[8px] font-bold uppercase text-sky-200"
                                            >
                                              AUTO
                                            </span>
                                          )}
                                        </div>
                                        <PlayerProfilePills player={fullP} size="xs" className="mt-1" />
                                        <div className="mt-1 truncate text-[10px] text-[#8da3c4]">
                                          {formatMiniStat(fullP)}
                                        </div>
                                      </div>
                                    </div>
                                    <span className="shrink-0 font-mono text-xs font-extrabold text-[#ebd094] tabular-nums">
                                      {formatInr(p.price)}
                                    </span>
                                  </div>
                                );
                              })}
                            </div>
                          ) : (
                            <div className="mt-2 flex flex-wrap gap-1.5">
                              {t.squad.slice(-3).map((p) => {
                                const fullP = room.players.find((rp) => rp.id === p.id) || p;
                                return (
                                  <span
                                    key={p.id}
                                    className="inline-flex items-center gap-1.5 rounded-lg border border-[#94b3e0]/14 bg-[#0b1221]/90 py-0.5 pl-0.5 pr-2 text-[10px] font-semibold text-white"
                                  >
                                    <span className="h-5 w-5 overflow-hidden rounded-md bg-[#111b30]">
                                      {fullP?.photo ? (
                                        <img src={fullP.photo} alt={p.name} className="h-full w-full object-cover object-top" />
                                      ) : (
                                        <span className="flex h-full w-full items-center justify-center text-[8px] font-black text-[#ebd094]">
                                          {getInitials(p.name)}
                                        </span>
                                      )}
                                    </span>
                                    <span className="max-w-[90px] truncate">{p.name}</span>
                                    <span className="font-mono text-[#ebd094]">
                                      {formatInr(p.price)}
                                    </span>
                                  </span>
                                );
                              })}
                              {t.squad.length > 3 && (
                                <span className="rounded-lg bg-[#111b30] px-2 py-1 text-[10px] font-bold text-[#9fb2cc]">
                                  +{t.squad.length - 3} more
                                </span>
                              )}
                            </div>
                          )
                        ) : (
                          <div className="mt-1.5 text-[10px] text-[#5c7291]">
                            No players bought yet
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Right Tabbed Sidebar: Teams (11) | Chat | Voice | Sets */}
            <div className="lg:col-span-4">
              <RoomSidebar
                room={room}
                selfId={selfId}
                isAdmin={isAdmin}
                activeTab={activeTab}
                setActiveTab={setActiveTab}
                chatInput={chatInput}
                setChatInput={setChatInput}
                handleChatSubmit={handleChatSubmit}
                chatEndRef={chatEndRef}
                voice={voice}
                voicePeerMap={voicePeerMap}
                sendWs={sendWs}
              />
            </div>
          </div>
        )}
      </div>

      {/* 5-4-3-2-1-GO! Dramatic Resume Countdown Overlay */}
      {room.status === 'countdown' && (
        <div className="fixed inset-0 z-[70] flex items-center justify-center bg-[#040812]/80 backdrop-blur-md">
          <div className="text-center">
            <div className="text-xs font-extrabold uppercase tracking-[0.35em] text-amber-300">
              All Teams Ready • Bidding Resumes In
            </div>
            <div
              key={countdownSec}
              className="anim-sold-burst mt-3 font-display text-[130px] font-black leading-none text-white drop-shadow-[0_0_45px_rgba(251,191,36,0.65)] sm:text-[180px]"
            >
              {countdownSec > 0 ? Math.min(5, countdownSec) : 'GO!'}
            </div>
            <div className="mt-2 font-display text-2xl font-bold uppercase tracking-[0.25em] text-amber-300">
              {countdownSec > 0 ? 'Get your paddles ready!' : 'Bidding is LIVE!'}
            </div>
          </div>
        </div>
      )}

      {/* Paused / Offline Player Ready-Gate Banner */}
      {room.status === 'paused' && (
        <div className="fixed bottom-5 left-1/2 z-[60] w-[94%] max-w-3xl -translate-x-1/2 overflow-hidden rounded-2xl border border-amber-400/50 bg-[#0a1222]/95 p-4 shadow-[0_24px_80px_-16px_rgba(0,0,0,0.9)] backdrop-blur-xl">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="text-[10px] font-extrabold uppercase tracking-[0.24em] text-amber-300">
                {room.pauseReason === 'offline' ? '⚠️ Player Offline — Bidding Paused' : '⏸ Auction Paused'}
              </div>
              <div className="mt-0.5 text-sm font-bold text-white">
                {room.pauseReason === 'offline'
                  ? 'Waiting for everyone to reconnect and click Ready to start 5-4-3-2-1-GO!'
                  : 'Click Ready when set, or Admin can resume with a 5-4-3-2-1-GO! countdown.'}
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {myTeam && (() => {
                const isRdy = (room.resumeReadyIds || []).includes(selfId);
                return (
                  <button
                    type="button"
                    onClick={() => sendWs({ type: 'resume:ready', ready: !isRdy })}
                    className={`rounded-xl px-4 py-2 text-xs font-extrabold uppercase tracking-wider transition ${
                      isRdy
                        ? 'border border-emerald-400/50 bg-emerald-500/20 text-emerald-200'
                        : 'btn-sheen bg-gradient-to-r from-[#fde68a] to-[#f59e0b] text-[#070b12]'
                    }`}
                  >
                    {isRdy ? '✓ Ready!' : "I'm Ready"}
                  </button>
                );
              })()}
              {isAdmin && (
                <button
                  type="button"
                  onClick={() => sendWs({ type: 'admin:resume' })}
                  className="rounded-xl border border-sky-400/40 bg-sky-500/15 px-4 py-2 text-xs font-bold uppercase tracking-wider text-sky-200 hover:bg-sky-500/25"
                >
                  Start 5s Go →
                </button>
              )}
            </div>
          </div>
          <div className="mt-3 flex flex-wrap gap-2 border-t border-white/10 pt-2.5">
            {participatingTeams.map((t) => {
              const owner = room.participants.find((p) => p.id === t.ownerId);
              const online = Boolean(owner?.online);
              const ready = (room.resumeReadyIds || []).includes(t.ownerId);
              return (
                <span
                  key={t.id}
                  className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[11px] font-bold ${
                    !online
                      ? 'border-rose-400/45 bg-rose-500/15 text-rose-200'
                      : ready
                      ? 'border-emerald-400/40 bg-emerald-500/15 text-emerald-200'
                      : 'border-white/15 bg-white/[0.05] text-slate-300'
                  }`}
                >
                  <span
                    className={`h-1.5 w-1.5 rounded-full ${
                      !online ? 'bg-rose-400 animate-ping' : ready ? 'bg-emerald-400' : 'bg-amber-300'
                    }`}
                  />
                  {t.code} • {!online ? 'Offline' : ready ? 'Ready ✓' : 'Waiting'}
                </span>
              );
            })}
          </div>
        </div>
      )}

      {/* Custom Sweet-Alert Confirmation Modal for Ending Auction */}
      {showEndConfirm && (
        <div className="fixed inset-0 z-[80] flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm">
          <div className="anim-sold-burst w-full max-w-md rounded-3xl border border-rose-400/40 bg-[#0b1221] p-7 text-center shadow-[0_30px_90px_-15px_rgba(0,0,0,0.95)]">
            <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full border border-rose-400/40 bg-rose-500/15 text-3xl">
              🏁
            </div>
            <h3 className="mt-4 font-display text-3xl font-black uppercase text-white">
              End the Auction Now?
            </h3>
            <p className="mt-2 text-sm leading-relaxed text-slate-300">
              Any team with fewer than <strong className="text-amber-300">{Math.max(room.config.minSquadSize || 11, 11 + (room.config.maxSubstitutes ?? 4))} players</strong> (Playing XI + Substitutes) will be smartly auto-filled from unsold &amp; remaining players, and Final Rankings will be revealed!
            </p>
            <div className="mt-6 flex items-center justify-center gap-3">
              <button
                type="button"
                onClick={() => setShowEndConfirm(false)}
                className="flex-1 rounded-xl border border-white/20 bg-[#111b30] px-4 py-3 text-xs font-bold uppercase tracking-wider text-white transition hover:bg-white/10"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  setShowEndConfirm(false);
                  sendWs({ type: 'admin:complete' });
                }}
                className="flex-1 rounded-xl bg-gradient-to-r from-rose-500 to-rose-600 px-4 py-3 text-xs font-extrabold uppercase tracking-wider text-white shadow-lg transition hover:brightness-110"
              >
                Yes, End Auction
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Change Display Name Modal */}
      {showRenameModal && (
        <div className="fixed inset-0 z-[80] flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const clean = renameValue.trim().slice(0, 30);
              if (clean.length < 2) return;
              saveDisplayName(clean);
              setJoinedName(clean);
              sendWs({ type: 'participant:rename', name: clean });
              setShowRenameModal(false);
            }}
            className="w-full max-w-sm rounded-3xl border border-amber-400/35 bg-[#0b1221] p-6 shadow-2xl"
          >
            <h3 className="font-display text-2xl font-extrabold uppercase text-white">
              Change Your Name
            </h3>
            <p className="mt-1 text-xs text-slate-400">
              Updates instantly across your team card, bids, and live chat.
            </p>
            <input
              type="text"
              autoFocus
              maxLength={30}
              value={renameValue}
              onChange={(e) => setRenameValue(e.target.value)}
              placeholder="Enter your display name"
              className="mt-4 w-full rounded-xl border border-[#94b3e0]/25 bg-[#060a14] px-4 py-3 text-sm font-semibold text-white focus:border-amber-400 focus:outline-none"
            />
            <div className="mt-5 flex gap-2.5">
              <button
                type="button"
                onClick={() => setShowRenameModal(false)}
                className="flex-1 rounded-xl border border-white/15 bg-[#111b30] py-2.5 text-xs font-bold uppercase text-slate-300"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="flex-1 rounded-xl bg-gradient-to-r from-[#fde68a] to-[#f59e0b] py-2.5 text-xs font-extrabold uppercase text-[#070b12]"
              >
                Save Name
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Franchise Rosters Modal */}
      {showSquads && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm">
          <div className="flex max-h-[88vh] w-full max-w-6xl flex-col overflow-hidden rounded-3xl border border-[#dfb462]/35 bg-[#0b1221] shadow-2xl">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#94b3e0]/15 bg-[#070d1a] px-6 py-4">
              <div>
                <h2 className="font-display text-2xl font-extrabold text-white">
                  Franchise Rosters
                </h2>
                <p className="mt-0.5 text-xs text-[#9fb2cc]">
                  Room {room.code} • {room.teams.filter((t) => t.ownerId).length} Participating Franchises •{' '}
                  {room.players.filter((p) => p.status === 'sold').length} Players Sold
                </p>
              </div>
              <div className="flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => downloadSquadsCsv(room)}
                  className="rounded-xl bg-gradient-to-r from-[#f6e2b3] to-[#c8963e] px-4 py-2 text-xs font-extrabold uppercase tracking-wider text-[#0b1221] transition hover:brightness-105"
                >
                  Download Report
                </button>
                <button
                  type="button"
                  onClick={() => setShowSquads(false)}
                  className="rounded-xl border border-[#94b3e0]/25 bg-[#111b30] px-4 py-2 text-xs font-bold text-white hover:bg-white/10"
                >
                  Close
                </button>
              </div>
            </div>
            <div className="grid gap-4 overflow-y-auto p-6 sm:grid-cols-2 lg:grid-cols-3">
              {room.teams.map((t) => {
                const needs = getTeamNeeds(t, room.config);
                return (
                  <div
                    key={t.id}
                    className="rounded-2xl border border-[#94b3e0]/16 bg-[#060a14]/85 p-4"
                  >
                    <div className="flex items-center justify-between border-b border-[#94b3e0]/10 pb-3">
                      <div className="flex items-center gap-2.5">
                        <TeamLogo team={t} size="md" />
                        <div>
                          <div className="font-display text-sm font-extrabold text-white">
                            {t.code}
                          </div>
                          <div className="text-[11px] text-[#9fb2cc]">
                            {t.ownerName || 'Unclaimed'}
                          </div>
                        </div>
                      </div>
                      <div className="text-right">
                        <div className="font-mono text-sm font-extrabold text-[#ebd094]">
                          {formatInr(t.initialPurse - t.spentAmount)}
                        </div>
                        <div className="text-[10px] text-[#7f97b8]">Purse left</div>
                      </div>
                    </div>

                    <div className="mt-2.5 flex items-center justify-between text-[11px] text-[#9fb2cc]">
                      <span>
                        Squad <strong className="text-white">{needs.squadCount}</strong>/{room.config.minSquadSize}–{room.config.maxSquadSize}
                      </span>
                      <span>
                        IN <strong className="text-[#ebd094]">{needs.indianCount}</strong> • OS <strong className="text-sky-300">{needs.overseasCount}</strong>
                      </span>
                    </div>

                    <div className="mt-3 max-h-60 space-y-2 overflow-y-auto pr-1">
                      {t.squad.length === 0 ? (
                        <div className="rounded-xl border border-dashed border-[#94b3e0]/12 py-4 text-center text-xs text-[#5c7291]">
                          No players acquired yet
                        </div>
                      ) : (
                        t.squad.map((p) => {
                          const fullP = room.players.find((rp) => rp.id === p.id) || p;
                          return (
                            <div
                              key={p.id}
                              className="flex items-center justify-between gap-2 rounded-xl border border-[#94b3e0]/10 bg-[#0b1221]/90 p-2"
                            >
                              <div className="flex min-w-0 items-center gap-2">
                                <PlayerThumb player={fullP} size="sm" />
                                <div className="min-w-0">
                                  <div className="flex items-center gap-1">
                                    <span className="truncate text-xs font-bold text-white">
                                      {p.name}
                                    </span>
                                    <span
                                      className={`shrink-0 rounded px-1 text-[8px] font-bold uppercase ${
                                        p.overseas
                                          ? 'bg-sky-500/20 text-sky-300'
                                          : 'bg-[#dfb462]/15 text-[#ebd094]'
                                      }`}
                                    >
                                      {p.overseas ? 'OS' : 'IN'}
                                    </span>
                                  </div>
                                  <PlayerProfilePills player={fullP} size="xs" className="mt-1" />
                                </div>
                              </div>
                              <span className="shrink-0 font-mono text-xs font-bold text-[#ebd094]">
                                {formatInr(p.price)}
                              </span>
                            </div>
                          );
                        })
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function RoomSidebar({
  room,
  selfId,
  isAdmin,
  activeTab,
  setActiveTab,
  chatInput,
  setChatInput,
  handleChatSubmit,
  chatEndRef,
  voice,
  voicePeerMap,
  sendWs,
}) {
  const [openSetId, setOpenSetId] = useState(room.currentSetId || 'marquee');
  const [expandedSidebarTeamId, setExpandedSidebarTeamId] = useState(null);
  const [expandedPlayerId, setExpandedPlayerId] = useState(null);

  const tabs = [
    { id: 'teams', label: 'Teams (10)' },
    { id: 'chat', label: 'Chat' },
    { id: 'voice', label: `Voice (${room.voicePeers?.length || 0})` },
    { id: 'sets', label: 'Sets' },
  ];

  return (
    <div className="flex h-[680px] flex-col overflow-hidden rounded-3xl border border-[#94b3e0]/15 bg-[#0b1221]/85 backdrop-blur-xl">
      <div className="grid grid-cols-4 border-b border-[#94b3e0]/12 bg-[#060a14]/60 p-1.5">
        {tabs.map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setActiveTab(tab.id)}
            className={`rounded-xl py-2 text-[11px] font-bold transition ${
              activeTab === tab.id
                ? 'bg-[#dfb462]/20 text-[#f6e2b3]'
                : 'text-[#8da3c4] hover:text-white'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      <div className="flex-1 overflow-y-auto p-3.5">
        {activeTab === 'teams' && (
          <div className="space-y-2">
            {room.teams.map((t) => {
              const isMine = t.ownerId === selfId;
              const isClaimed = Boolean(t.ownerId);
              const isLead = room.currentLot?.highestTeamId === t.id;
              const isExpanded = expandedSidebarTeamId === t.id;
              const needs = getTeamNeeds(t, room.config);

              return (
                <div
                  key={t.id}
                  className={`overflow-hidden rounded-xl border transition ${
                    isLead
                      ? 'border-[#dfb462]/65 bg-[#dfb462]/14'
                      : isMine
                      ? 'border-[#dfb462]/40 bg-[#111b30]'
                      : isClaimed
                      ? 'border-[#94b3e0]/20 bg-[#0b1221]/80'
                      : 'border-[#94b3e0]/12 bg-[#060a14]/60 hover:border-[#dfb462]/40'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => {
                      if (!isClaimed) {
                        sendWs({ type: 'team:claim', teamId: t.id });
                      } else {
                        setExpandedSidebarTeamId(isExpanded ? null : t.id);
                      }
                    }}
                    className="flex w-full items-center justify-between px-3 py-2.5 text-left text-xs"
                  >
                    <div className="flex items-center gap-2.5">
                      <TeamLogo team={t} size="sm" />
                      <div>
                        <div className="flex items-center gap-1.5 font-bold text-white">
                          <span>{t.code}</span>
                          <span className="font-normal text-[#9fb2cc]">
                            • {t.ownerName || 'Tap to claim'}
                          </span>
                          {t.ownerId && voicePeerMap.has(t.ownerId) && (
                            <span className="text-[10px]">
                              {voicePeerMap.get(t.ownerId)?.muted ? '🔇' : '🎙'}
                            </span>
                          )}
                        </div>
                        <div className="text-[10px] text-[#8da3c4]">
                          {needs.squadCount}/{room.config.minSquadSize}–{room.config.maxSquadSize} players
                          {isClaimed ? ` • IN ${needs.indianCount} • OS ${needs.overseasCount}` : ''}
                        </div>
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="font-mono font-bold text-[#ebd094] tabular-nums">
                        {formatInr(t.initialPurse - t.spentAmount)}
                      </span>
                      {isClaimed && (
                        <span className="text-[10px] text-[#8da3c4]">
                          {isExpanded ? '▴' : '▾'}
                        </span>
                      )}
                    </div>
                  </button>

                  {/* Selected Players Dropdown when clicking any participating team! */}
                  {isClaimed && isExpanded && (
                    <div className="border-t border-[#94b3e0]/12 bg-[#060a14]/85 p-2.5">
                      <div className="mb-2 flex items-center justify-between text-[10px] text-[#8da3c4]">
                        <span className="font-bold uppercase tracking-wider text-[#ebd094]">
                          Selected Players ({t.squad.length})
                        </span>
                        <span>
                          {needs.isMinMet ? 'Min Met ✓' : `Need ${needs.totalNeeded} more`}
                        </span>
                      </div>

                      {t.squad.length === 0 ? (
                        <div className="rounded-lg border border-dashed border-[#94b3e0]/15 py-3 text-center text-[11px] text-[#5c7291]">
                          No players bought by {t.code} yet.
                        </div>
                      ) : (
                        <div className="max-h-56 space-y-1.5 overflow-y-auto pr-1">
                          {t.squad.map((p) => {
                            const fullP = room.players.find((rp) => rp.id === p.id) || p;
                            return (
                              <div
                                key={p.id}
                                className="flex items-center justify-between gap-2 rounded-lg border border-[#94b3e0]/12 bg-[#0b1221] p-2"
                              >
                                <div className="flex min-w-0 items-center gap-2">
                                  <PlayerThumb player={fullP} size="md" />
                                  <div className="min-w-0">
                                    <div className="flex items-center gap-1">
                                      <span className="truncate text-xs font-bold text-white">
                                        {p.name}
                                      </span>
                                      <span
                                        className={`shrink-0 rounded px-1 text-[8px] font-bold uppercase ${
                                          p.overseas
                                            ? 'bg-sky-500/20 text-sky-300'
                                            : 'bg-[#dfb462]/15 text-[#ebd094]'
                                        }`}
                                      >
                                        {p.overseas ? 'OS' : 'IN'}
                                      </span>
                                    </div>
                                    <PlayerProfilePills player={fullP} size="xs" className="mt-1" />
                                    <div className="mt-0.5 truncate text-[10px] text-[#8da3c4]">
                                      {formatMiniStat(fullP)}
                                    </div>
                                  </div>
                                </div>
                                <span className="shrink-0 font-mono text-[11px] font-bold text-[#ebd094]">
                                  {formatInr(p.price)}
                                </span>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}

        {activeTab === 'chat' && (
          <div className="flex h-full flex-col">
            <div className="flex-1 space-y-2 overflow-y-auto pr-1">
              {room.chat.map((m) =>
                m.type === 'system' ? (
                  <div
                    key={m.id}
                    className="rounded-lg bg-[#060a14]/70 px-3 py-1.5 text-[11px] font-medium text-[#b6c3d8]"
                  >
                    {m.text}
                  </div>
                ) : (
                  <div key={m.id} className="rounded-xl border border-[#94b3e0]/10 bg-[#111b30]/75 px-3 py-2 text-xs">
                    <div className="flex items-center gap-1.5">
                      {m.teamCode && (
                        <TeamLogo code={m.teamCode} color={m.teamColor} size="xs" />
                      )}
                      <span className="font-bold text-white">{m.senderName}</span>
                    </div>
                    <p className="mt-1 text-[#cbd5e1]">{m.text}</p>
                  </div>
                )
              )}
              <div ref={chatEndRef} />
            </div>
            <form onSubmit={handleChatSubmit} className="mt-3 flex gap-2">
              <input
                type="text"
                maxLength={300}
                value={chatInput}
                onChange={(e) => setChatInput(e.target.value)}
                placeholder="Send a message..."
                className="flex-1 rounded-xl border border-[#94b3e0]/20 bg-[#060a14] px-3 py-2 text-xs text-white focus:border-[#dfb462] focus:outline-none"
              />
              <button
                type="submit"
                className="rounded-xl bg-[#dfb462] px-3.5 py-2 text-xs font-extrabold text-[#0b1221]"
              >
                Send
              </button>
            </form>
          </div>
        )}

        {activeTab === 'voice' && (
          <div className="space-y-4">
            <div className="rounded-2xl border border-[#dfb462]/25 bg-[#060a14]/80 p-4 text-center">
              <div className="text-sm font-bold text-white">Live Room Voice Chat</div>
              <p className="mt-1 text-xs text-[#9fb2cc]">
                Direct peer-to-peer audio via WebRTC — talk with your friends live while bidding!
              </p>
              <div className="mt-4 flex justify-center gap-2">
                {voice.joined ? (
                  <>
                    <button
                      type="button"
                      onClick={voice.toggleMute}
                      className={`rounded-xl px-4 py-2 text-xs font-bold ${
                        voice.muted
                          ? 'bg-rose-500/20 text-rose-200 border border-rose-400/40'
                          : 'bg-emerald-500/20 text-emerald-200 border border-emerald-400/40'
                      }`}
                    >
                      {voice.muted ? '🔇 Unmute Mic' : '🎙 Mute Mic'}
                    </button>
                    <button
                      type="button"
                      onClick={voice.leaveVoice}
                      className="rounded-xl border border-[#94b3e0]/25 px-4 py-2 text-xs font-bold text-white"
                    >
                      Leave
                    </button>
                  </>
                ) : (
                  <button
                    type="button"
                    onClick={voice.joinVoice}
                    className="btn-sheen rounded-xl bg-gradient-to-r from-[#f6e2b3] to-[#c8963e] px-5 py-2.5 text-xs font-extrabold uppercase tracking-wider text-[#0b1221]"
                  >
                    🎧 Join Voice Channel
                  </button>
                )}
              </div>
            </div>

            <div className="space-y-2">
              <div className="text-[10px] font-bold uppercase tracking-[0.18em] text-[#8da3c4]">
                In Voice ({room.voicePeers?.length || 0})
              </div>
              {(!room.voicePeers || room.voicePeers.length === 0) ? (
                <div className="rounded-xl border border-dashed border-[#94b3e0]/15 py-6 text-center text-xs text-[#6f85a6]">
                  No one in voice yet.
                </div>
              ) : (
                room.voicePeers.map((vp) => {
                  const p = room.participants.find((x) => x.id === vp.id);
                  const team = p ? room.teams.find((t) => t.id === p.teamId) : null;
                  return (
                    <div
                      key={vp.id}
                      className="flex items-center justify-between rounded-xl border border-[#94b3e0]/15 bg-[#060a14]/75 px-3 py-2.5 text-xs"
                    >
                      <div className="flex items-center gap-2">
                        {team && <TeamLogo team={team} size="xs" />}
                        <span className="font-bold text-white">
                          {p?.name || 'Guest'}
                          {vp.id === selfId ? ' (You)' : ''}
                        </span>
                      </div>
                      <span>{vp.muted ? '🔇' : '🟢 🎙'}</span>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        )}

        {activeTab === 'sets' && (
          <div className="space-y-2.5">
            {room.sets.map((s) => {
              const setPlayers = room.players.filter((p) => p.setId === s.id);
              const soldCount = setPlayers.filter((p) => p.status === 'sold').length;
              const upcomingCount = setPlayers.filter((p) => p.status === 'upcoming').length;
              const isOpen = openSetId === s.id;
              return (
                <div
                  key={s.id}
                  className="overflow-hidden rounded-xl border border-[#94b3e0]/15 bg-[#060a14]/75"
                >
                  <div className="flex items-center justify-between gap-2 px-3 py-2.5">
                    <button
                      type="button"
                      onClick={() => setOpenSetId(isOpen ? null : s.id)}
                      className="flex flex-1 items-center gap-2 text-left"
                    >
                      <span className="text-[10px] text-[#8da3c4]">
                        {isOpen ? '▾' : '▸'}
                      </span>
                      <div>
                        <div className="text-xs font-extrabold text-white">{s.name}</div>
                        <div className="text-[10px] text-[#8da3c4]">
                          {soldCount} sold • {upcomingCount} left • {setPlayers.length} total
                        </div>
                      </div>
                    </button>
                    {isAdmin && upcomingCount > 0 && (
                      <button
                        type="button"
                        onClick={() => sendWs({ type: 'admin:pass_set', setId: s.id })}
                        className="rounded-lg border border-[#dfb462]/35 bg-[#dfb462]/12 px-2.5 py-1 text-[10px] font-bold text-[#f6e2b3] hover:bg-[#dfb462]/22"
                      >
                        Skip Set
                      </button>
                    )}
                  </div>

                  {isOpen && (
                    <div className="max-h-96 space-y-2 overflow-y-auto border-t border-[#94b3e0]/10 p-2.5">
                      {Boolean(room.currentLot) && isAdmin && (
                        <div className="rounded-lg border border-[#dfb462]/20 bg-[#dfb462]/[0.07] px-2.5 py-1.5 text-[10px] font-medium text-[#ebd094]">
                          Active bid in progress — finish or pass the current player before opening another.
                        </div>
                      )}
                      {setPlayers.map((p) => {
                        const isPlayerOpen = expandedPlayerId === p.id;
                        const canNominate =
                          isAdmin && p.status !== 'sold' && !room.currentLot;
                        const ps = p.stats || {};
                        const isBowler = p.role === 'pace_bowler' || p.role === 'spin_bowler';
                        const isAllRounder = p.role === 'all_rounder';
                        return (
                          <div
                            key={p.id}
                            className={`overflow-hidden rounded-xl border transition ${
                              p.status === 'live'
                                ? 'border-[#dfb462]/65 bg-[#dfb462]/14 shadow-md'
                                : p.status === 'sold'
                                ? 'border-emerald-500/20 bg-emerald-500/[0.06] opacity-85'
                                : isPlayerOpen
                                ? 'border-[#dfb462]/50 bg-[#121e36]'
                                : 'border-[#94b3e0]/14 bg-[#0b1221]/90 hover:border-[#dfb462]/40'
                            }`}
                          >
                            {/* Clickable player row toggles big-photo stats dropdown! */}
                            <button
                              type="button"
                              onClick={() =>
                                setExpandedPlayerId(isPlayerOpen ? null : p.id)
                              }
                              className="flex w-full items-center justify-between gap-2.5 p-2.5 text-left"
                            >
                              <div className="flex min-w-0 items-center gap-3">
                                <PlayerThumb player={p} size="lg" />
                                <div className="min-w-0">
                                  <div className="flex items-center gap-1.5">
                                    <span
                                      className={`truncate text-sm font-extrabold ${
                                        p.status === 'sold' ? 'text-emerald-200 line-through' : 'text-white'
                                      }`}
                                    >
                                      {p.name}
                                    </span>
                                    <span
                                      className={`shrink-0 rounded px-1.5 py-0.5 text-[9px] font-bold uppercase ${
                                        p.overseas
                                          ? 'bg-sky-500/20 text-sky-300'
                                          : 'bg-[#dfb462]/18 text-[#ebd094]'
                                      }`}
                                    >
                                      {p.overseas ? 'OS' : 'IN'}
                                    </span>
                                  </div>
                                  <div className="mt-0.5 truncate text-[11px] font-medium text-[#9fb2cc]">
                                    {(() => {
                                      const tags = getPlayerProfileTags(p);
                                      const styleTag =
                                        p.role === 'pace_bowler' || p.role === 'spin_bowler'
                                          ? tags.bowlingLabel || tags.handLabel
                                          : tags.handLabel;
                                      return `${tags.positionLabel} • ${styleTag} • ${formatMiniStat(p)}`;
                                    })()}
                                  </div>
                                </div>
                              </div>

                              <div className="flex shrink-0 items-center gap-2 text-right">
                                {p.status === 'live' ? (
                                  <span className="rounded-md bg-[#dfb462] px-2 py-1 text-[10px] font-black uppercase text-[#060a14]">
                                    LIVE
                                  </span>
                                ) : p.status === 'sold' ? (
                                  <span className="font-mono text-xs font-extrabold text-emerald-300">
                                    {formatInr(p.soldPrice || p.basePrice)}
                                  </span>
                                ) : p.status === 'passed' || p.status === 'unsold' ? (
                                  <span className="rounded-md bg-slate-800 px-2 py-0.5 text-[9px] font-bold uppercase text-slate-300">
                                    {p.status}
                                  </span>
                                ) : (
                                  <span className="font-mono text-xs font-extrabold text-[#ebd094]">
                                    {formatInr(p.basePrice)}
                                  </span>
                                )}
                                <span className="text-[10px] text-[#8da3c4]">
                                  {isPlayerOpen ? '▴' : '▾'}
                                </span>
                              </div>
                            </button>

                            {/* Expanded Big-Photo + Full IPL Career Stats Dropdown */}
                            {isPlayerOpen && (
                              <div className="border-t border-[#94b3e0]/12 bg-[#060a14]/90 p-3">
                                <div className="flex items-start gap-3">
                                  <div className="relative h-28 w-24 shrink-0 overflow-hidden rounded-xl border border-[#dfb462]/45 bg-[#0b1221] shadow-lg">
                                    {p.photo ? (
                                      <img
                                        src={p.photo}
                                        alt={p.name}
                                        className="h-full w-full object-cover object-top"
                                      />
                                    ) : (
                                      <div className="flex h-full w-full flex-col items-center justify-center bg-gradient-to-br from-[#142342] to-[#080e1d]">
                                        <span className="font-display text-2xl font-black text-[#ebd094]">
                                          {getInitials(p.name)}
                                        </span>
                                      </div>
                                    )}
                                  </div>

                                  <div className="min-w-0 flex-1 space-y-1.5">
                                    <div className="text-[11px] font-bold text-white">
                                      {p.country} • {PLAYER_ROLE_LABELS[p.role] || p.role}
                                    </div>
                                    <PlayerProfilePills player={p} size="sm" className="pt-0.5" />
                                    <div className="flex flex-wrap gap-1.5 pt-0.5">
                                      <span className="rounded-md border border-[#dfb462]/30 bg-[#dfb462]/10 px-2 py-0.5 font-mono text-[10px] font-bold text-[#f6e2b3]">
                                        Base {formatInr(p.basePrice)}
                                      </span>
                                      <span
                                        className={`rounded-md px-2 py-0.5 text-[10px] font-bold uppercase ${
                                          p.overseas
                                            ? 'bg-sky-500/20 text-sky-300'
                                            : 'bg-[#111b30] text-[#ebd094]'
                                        }`}
                                      >
                                        {p.overseas ? 'Overseas' : 'Indian'}
                                      </span>
                                    </div>
                                    {p.status === 'sold' && p.soldToTeamId && (
                                      <div className="text-[10px] font-semibold text-emerald-300">
                                        Sold for {formatInr(p.soldPrice)}
                                      </div>
                                    )}
                                  </div>
                                </div>

                                {ps.matches > 0 && (
                                  <div className="mt-3 grid grid-cols-5 gap-1.5">
                                    {isBowler ? (
                                      <>
                                        <div className="rounded-lg bg-[#0b1221] p-1.5 text-center">
                                          <div className="text-[8px] font-bold text-[#7f97b8]">MAT</div>
                                          <div className="font-mono text-xs font-extrabold text-white">{ps.matches}</div>
                                        </div>
                                        <div className="rounded-lg bg-[#0b1221] p-1.5 text-center">
                                          <div className="text-[8px] font-bold text-[#7f97b8]">WKTS</div>
                                          <div className="font-mono text-xs font-extrabold text-[#ebd094]">{ps.wickets}</div>
                                        </div>
                                        <div className="rounded-lg bg-[#0b1221] p-1.5 text-center">
                                          <div className="text-[8px] font-bold text-[#7f97b8]">ECON</div>
                                          <div className="font-mono text-xs font-extrabold text-white">{ps.economy}</div>
                                        </div>
                                        <div className="rounded-lg bg-[#0b1221] p-1.5 text-center">
                                          <div className="text-[8px] font-bold text-[#7f97b8]">AVG</div>
                                          <div className="font-mono text-xs font-extrabold text-white">{ps.bowlingAverage || '-'}</div>
                                        </div>
                                        <div className="rounded-lg bg-[#0b1221] p-1.5 text-center">
                                          <div className="text-[8px] font-bold text-[#7f97b8]">BEST</div>
                                          <div className="font-mono text-xs font-extrabold text-white">{ps.bestBowling || '-'}</div>
                                        </div>
                                      </>
                                    ) : isAllRounder ? (
                                      <>
                                        <div className="rounded-lg bg-[#0b1221] p-1.5 text-center">
                                          <div className="text-[8px] font-bold text-[#7f97b8]">MAT</div>
                                          <div className="font-mono text-xs font-extrabold text-white">{ps.matches}</div>
                                        </div>
                                        <div className="rounded-lg bg-[#0b1221] p-1.5 text-center">
                                          <div className="text-[8px] font-bold text-[#7f97b8]">RUNS</div>
                                          <div className="font-mono text-xs font-extrabold text-[#ebd094]">{Number(ps.runs).toLocaleString('en-IN')}</div>
                                        </div>
                                        <div className="rounded-lg bg-[#0b1221] p-1.5 text-center">
                                          <div className="text-[8px] font-bold text-[#7f97b8]">SR</div>
                                          <div className="font-mono text-xs font-extrabold text-white">{ps.strikeRate}</div>
                                        </div>
                                        <div className="rounded-lg bg-[#0b1221] p-1.5 text-center">
                                          <div className="text-[8px] font-bold text-[#7f97b8]">WKTS</div>
                                          <div className="font-mono text-xs font-extrabold text-[#ebd094]">{ps.wickets}</div>
                                        </div>
                                        <div className="rounded-lg bg-[#0b1221] p-1.5 text-center">
                                          <div className="text-[8px] font-bold text-[#7f97b8]">ECON</div>
                                          <div className="font-mono text-xs font-extrabold text-white">{ps.economy || '-'}</div>
                                        </div>
                                      </>
                                    ) : (
                                      <>
                                        <div className="rounded-lg bg-[#0b1221] p-1.5 text-center">
                                          <div className="text-[8px] font-bold text-[#7f97b8]">MAT</div>
                                          <div className="font-mono text-xs font-extrabold text-white">{ps.matches}</div>
                                        </div>
                                        <div className="rounded-lg bg-[#0b1221] p-1.5 text-center">
                                          <div className="text-[8px] font-bold text-[#7f97b8]">RUNS</div>
                                          <div className="font-mono text-xs font-extrabold text-[#ebd094]">{Number(ps.runs).toLocaleString('en-IN')}</div>
                                        </div>
                                        <div className="rounded-lg bg-[#0b1221] p-1.5 text-center">
                                          <div className="text-[8px] font-bold text-[#7f97b8]">AVG</div>
                                          <div className="font-mono text-xs font-extrabold text-white">{ps.average}</div>
                                        </div>
                                        <div className="rounded-lg bg-[#0b1221] p-1.5 text-center">
                                          <div className="text-[8px] font-bold text-[#7f97b8]">SR</div>
                                          <div className="font-mono text-xs font-extrabold text-white">{ps.strikeRate}</div>
                                        </div>
                                        <div className="rounded-lg bg-[#0b1221] p-1.5 text-center">
                                          <div className="text-[8px] font-bold text-[#7f97b8]">50/100</div>
                                          <div className="font-mono text-xs font-extrabold text-white">{ps.fifties}/{ps.hundreds}</div>
                                        </div>
                                      </>
                                    )}
                                  </div>
                                )}

                                {canNominate && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      sendWs({ type: 'admin:nominate', playerId: p.id })
                                    }
                                    className="mt-2.5 w-full rounded-lg bg-gradient-to-r from-[#f6e2b3] to-[#c8963e] py-1.5 text-[11px] font-extrabold uppercase tracking-wider text-[#0b1221] transition hover:brightness-105"
                                  >
                                    Open for Bidding →
                                  </button>
                                )}
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}

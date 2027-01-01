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
  getTeamAnthemMeta,
  playBidSound,
  playRaceBeep,
  playTeamAnthem,
  playUnsoldSound,
  playWarningTick,
  stopTeamAnthem,
} from '../utils/sound.js';
import { TeamLogo } from '../components/TeamLogo.jsx';
import { PlayerPhoto } from '../components/PlayerPhoto.jsx';
import { LiveAuctioneer } from '../components/LiveAuctioneer.jsx';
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
    size === 'xl'
      ? 'h-16 w-14 rounded-xl'
      : size === 'lg'
      ? 'h-12 w-12 rounded-xl'
      : size === 'md'
      ? 'h-10 w-10 rounded-xl'
      : 'h-8 w-8 rounded-lg';
  return (
    <div className={`relative shrink-0 overflow-hidden border border-[#94b3e0]/22 bg-[#0b1221] shadow-md ${dims}`}>
      <PlayerPhoto
        player={player}
        badgeSize={size === 'xl' ? 'md' : 'sm'}
        className="h-full w-full object-cover object-top"
      />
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

        {/* 5-Second Team Anthem Visualizer Bar */}
        <div
          className="mt-3 inline-flex items-center gap-2.5 rounded-full border px-4 py-1.5 text-xs font-extrabold shadow-lg backdrop-blur-md"
          style={{
            borderColor: `${accent}70`,
            backgroundColor: 'rgba(6,10,20,0.78)',
            color: '#f8fafc',
          }}
        >
          <span className="inline-flex h-4 items-end gap-[3px]" aria-hidden="true">
            {[0, 0.14, 0.28, 0.1, 0.22].map((d, idx) => (
              <span
                key={idx}
                className="w-[3px] rounded-full"
                style={{
                  backgroundColor: accent,
                  height: '100%',
                  transformOrigin: 'bottom',
                  animation: `anthemEq 0.55s ease-in-out ${d}s infinite alternate`,
                }}
              />
            ))}
          </span>
          <span>♪ {getTeamAnthemMeta(result.teamCode || team?.code).title}</span>
          <button
            type="button"
            onClick={stopTeamAnthem}
            title="Stop anthem"
            className="ml-1 rounded-md border border-white/15 bg-white/10 px-1.5 py-0.5 text-[10px] font-bold text-slate-200 hover:bg-white/20"
          >
            Mute
          </button>
        </div>

        {/* Player Photo + Winning Team Logo Lockup */}
        <div className="mt-6 flex items-center justify-center gap-4 sm:gap-6">
          <div
            className="relative h-28 w-24 overflow-hidden rounded-2xl border-2 bg-[#060a14] shadow-2xl sm:h-32 sm:w-28"
            style={{ borderColor: accent }}
          >
            <PlayerPhoto
              player={player || { name: result.playerName }}
              badgeSize="lg"
              className="h-full w-full object-cover object-top"
            />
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
    <div
      className={`rounded-2xl border px-3 py-3 text-center transition sm:px-3.5 sm:py-3.5 ${
        highlight
          ? 'border-[#dfb462]/40 bg-gradient-to-b from-[#dfb462]/15 to-[#060a14]/85 shadow-[0_8px_24px_-12px_rgba(223,180,98,0.45)]'
          : 'border-[#94b3e0]/18 bg-[#060a14]/80'
      }`}
    >
      <div className="text-[10px] font-bold uppercase tracking-[0.18em] text-[#8da3c4] sm:text-[11px]">
        {label}
      </div>
      <div
        className={`mt-1.5 font-mono text-base font-black tabular-nums sm:text-xl ${
          highlight ? 'text-[#f6e2b3]' : 'text-white'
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
  const [showGoFlash, setShowGoFlash] = useState(false);
  const [serverOffsetMs, setServerOffsetMs] = useState(0);
  const [showRenameModal, setShowRenameModal] = useState(false);
  const [renameValue, setRenameValue] = useState(getSavedDisplayName());
  const [showEndConfirm, setShowEndConfirm] = useState(false);
  const prevCountdownRef = useRef(0);
  const prevRoomStatusRef = useRef(null);
  const goFlashTimerRef = useRef(null);

  const [openPanel, setOpenPanel] = useState(null); // null | 'teams' | 'chat' | 'voice' | 'sets'
  const [unreadChatCount, setUnreadChatCount] = useState(0);
  const [chatInput, setChatInput] = useState('');
  const [showSquads, setShowSquads] = useState(false);
  const [soundOn, setSoundOn] = useState(true);
  const [copied, setCopied] = useState(false);
  const [flashKey, setFlashKey] = useState(0);
  const [reactions, setReactions] = useState([]); // floating emoji bursts
  const [expandedTeamId, setExpandedTeamId] = useState(null);

  const wsRef = useRef(null);
  const soundRef = useRef(true);
  const openPanelRef = useRef(null);
  const prevTickRef = useRef(999);
  const chatEndRef = useRef(null);
  const voiceHandlerRef = useRef(null);

  useEffect(() => {
    openPanelRef.current = openPanel;
    if (openPanel === 'chat') {
      setUnreadChatCount(0);
    }
  }, [openPanel]);

  useEffect(() => {
    if (!openPanel) return;
    const onKey = (e) => {
      if (e.key === 'Escape') setOpenPanel(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [openPanel]);

  const togglePanel = useCallback((panelId) => {
    setOpenPanel((prev) => (prev === panelId ? null : panelId));
  }, []);

  useEffect(() => {
    soundRef.current = soundOn;
    if (!soundOn) stopTeamAnthem();
  }, [soundOn]);

  useEffect(() => () => stopTeamAnthem(), []);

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
            if (soundRef.current) {
              playTeamAnthem(msg.result.teamCode || msg.result.teamId);
            }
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
          if (openPanelRef.current !== 'chat' && msg.message.senderId !== selfId) {
            setUnreadChatCount((c) => Math.min(99, c + 1));
          }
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

  // Smooth server-synced countdown timer (for active lot, auto-next, AND 5-4-3-2-1-GO!)
  useEffect(() => {
    if (!room) {
      setTimeLeftSec(0);
      setNextInSec(0);
      setCountdownSec(0);
      return;
    }

    // Trigger an energetic 950ms "GO!" green launch explosion whenever countdown -> live!
    if (prevRoomStatusRef.current === 'countdown' && room.status === 'live') {
      setShowGoFlash(true);
      if (soundRef.current) playRaceBeep(true);
      if (goFlashTimerRef.current) clearTimeout(goFlashTimerRef.current);
      goFlashTimerRef.current = setTimeout(() => setShowGoFlash(false), 950);
    }
    prevRoomStatusRef.current = room.status;

    const updateClock = () => {
      const serverNow = Date.now() + serverOffsetMs;

      if (room.status === 'countdown' && typeof room.countdownEndsAtMs === 'number') {
        const ms = Math.max(0, room.countdownEndsAtMs - serverNow);
        const secs = Math.ceil(ms / 1000);
        setCountdownSec(secs);
        if (secs > 0 && secs !== prevCountdownRef.current && soundRef.current) {
          playRaceBeep(false);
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
    if (openPanel === 'chat') {
      chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [room?.chat?.length, openPanel]);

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
    if (navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(shareUrl).catch(() => {
        const ta = document.createElement('textarea');
        ta.value = shareUrl;
        document.body.appendChild(ta);
        ta.select();
        document.execCommand('copy');
        ta.remove();
      });
    } else {
      const ta = document.createElement('textarea');
      ta.value = shareUrl;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      ta.remove();
    }
    setCopied(true);
    showToast('success', '🔗 Invite link copied! Share it with your friends.');
    setTimeout(() => setCopied(false), 2200);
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
              title="Copy shareable room link"
              className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-extrabold transition ${
                copied
                  ? 'border-emerald-400/50 bg-emerald-500/20 text-emerald-200'
                  : 'border-[#dfb462]/40 bg-[#dfb462]/12 text-[#f6e2b3] hover:bg-[#dfb462]/22'
              }`}
            >
              <span>{copied ? '✓' : '🔗'}</span>
              <span>{copied ? 'Link Copied!' : 'Share Link'}</span>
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
            {/* Compact Collapsible Panel Heading Buttons (open drawer only when clicked!) */}
            <button
              type="button"
              onClick={() => togglePanel('teams')}
              className={`rounded-lg border px-3 py-1.5 text-xs font-bold transition ${
                openPanel === 'teams'
                  ? 'border-[#dfb462]/55 bg-[#dfb462]/20 text-[#f6e2b3]'
                  : 'border-[#94b3e0]/20 bg-[#060a14] text-[#cbd5e1] hover:border-[#dfb462]/40 hover:text-white'
              }`}
            >
              Teams ({room.teams.length})
            </button>

            <button
              type="button"
              onClick={() => togglePanel('sets')}
              className={`rounded-lg border px-3 py-1.5 text-xs font-bold transition ${
                openPanel === 'sets'
                  ? 'border-[#dfb462]/55 bg-[#dfb462]/20 text-[#f6e2b3]'
                  : 'border-[#94b3e0]/20 bg-[#060a14] text-[#cbd5e1] hover:border-[#dfb462]/40 hover:text-white'
              }`}
            >
              📋 Sets
            </button>

            <button
              type="button"
              onClick={() => togglePanel('voice')}
              className={`rounded-lg border px-3 py-1.5 text-xs font-bold transition ${
                openPanel === 'voice'
                  ? 'border-[#dfb462]/55 bg-[#dfb462]/20 text-[#f6e2b3]'
                  : 'border-[#94b3e0]/20 bg-[#060a14] text-[#cbd5e1] hover:border-[#dfb462]/40 hover:text-white'
              }`}
            >
              🎧 Voice ({room.voicePeers?.length || 0})
            </button>

            <button
              type="button"
              onClick={() => togglePanel('chat')}
              className={`relative inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-bold transition ${
                openPanel === 'chat'
                  ? 'border-emerald-400/55 bg-emerald-500/20 text-emerald-200'
                  : 'border-[#94b3e0]/20 bg-[#060a14] text-[#cbd5e1] hover:border-emerald-400/45 hover:text-white'
              }`}
            >
              <span>💬</span>
              <span>Chat</span>
              {unreadChatCount > 0 && openPanel !== 'chat' && (
                <span className="inline-flex h-4 min-w-[16px] items-center justify-center rounded-full bg-emerald-500 px-1 text-[10px] font-black leading-none text-[#04110b] shadow">
                  {unreadChatCount > 9 ? '9+' : unreadChatCount}
                </span>
              )}
            </button>

            {/* Quick Voice Mute/Leave when connected */}
            {voice.joined && (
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
                  {voice.muted ? '🔇 Muted' : '🎙 Live'}
                </button>
                <button
                  type="button"
                  onClick={voice.leaveVoice}
                  className="rounded-lg border border-[#94b3e0]/20 bg-[#060a14] px-2.5 py-1.5 text-xs font-semibold text-[#cbd5e1] hover:bg-white/10"
                >
                  Leave
                </button>
              </>
            )}

            <button
              type="button"
              onClick={() => setSoundOn((s) => !s)}
              title={soundOn ? 'Mute auction sounds' : 'Unmute auction sounds'}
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

        {/* Inline Paused / Offline Player Ready-Gate Banner (never covers player face or chat button!) */}
        {room.status === 'paused' && (
          <div className="overflow-hidden rounded-2xl border border-amber-400/50 bg-gradient-to-r from-[#1a1508]/95 via-[#0d1629]/95 to-[#0a1222]/95 p-4 shadow-[0_14px_40px_-14px_rgba(245,158,11,0.35)] backdrop-blur-xl">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="text-[11px] font-extrabold uppercase tracking-[0.22em] text-amber-300">
                  {room.pauseReason === 'offline' ? '⚠️ Player Offline — Bidding Paused' : '⏸ Auction Paused'}
                </div>
                <div className="mt-0.5 text-sm font-bold text-white">
                  {room.pauseReason === 'offline'
                    ? 'Waiting for everyone to reconnect and click Ready to start the 5 → 4 → 3 → 2 → 1 → GO! countdown.'
                    : 'Click Ready when set, or Admin can resume with a 5 → 4 → 3 → 2 → 1 → GO! countdown.'}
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
                    className="rounded-xl border border-sky-400/45 bg-sky-500/18 px-4 py-2 text-xs font-extrabold uppercase tracking-wider text-sky-200 transition hover:bg-sky-500/28"
                  >
                    Start 5-4-3-2-1-GO →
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

        {/* ================== LOBBY VIEW (Full-width; Teams/Chat/Voice/Sets open as drawers) ================== */}
        {room.status === 'lobby' ? (
          <div className="space-y-5">
            <div className="space-y-5">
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
                      Min <strong className="text-[#f6e2b3]">2 teams</strong>, max <strong className="text-[#f6e2b3]">10 teams</strong> to begin •{' '}
                      <button
                        type="button"
                        onClick={copyInvite}
                        className="font-bold text-[#f6e2b3] underline decoration-[#dfb462]/60 underline-offset-4 hover:text-white"
                      >
                        {copied ? '✓ Invite link copied!' : 'Copy invite link to share with friends'}
                      </button>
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

                {/* All 10 Official IPL Franchises Grid — Bold Oversized Crest Cards (2x5) */}
                <div className="relative mt-6 grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-5">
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
                        className={`group relative flex flex-col items-center overflow-hidden rounded-3xl border px-3.5 pb-4 pt-6 text-center transition-all duration-300 ${
                          isMine
                            ? 'scale-[1.02] bg-[#0e192f] shadow-[0_22px_50px_-14px_rgba(0,0,0,0.9)]'
                            : takenByOther
                            ? 'cursor-not-allowed border-white/[0.08] bg-[#060a14]/65 opacity-60'
                            : 'border-white/[0.14] bg-gradient-to-b from-[#0b1529]/95 to-[#060b16]/95 hover:-translate-y-1.5 hover:border-[#dfb462]/40 hover:shadow-[0_22px_48px_-14px_rgba(0,0,0,0.85)]'
                        }`}
                        style={
                          isMine
                            ? {
                                borderColor: teamColor,
                                boxShadow: `0 0 0 1px ${teamColor}77, 0 22px 48px -12px ${teamColor}66`,
                              }
                            : undefined
                        }
                      >
                        {/* Signature Franchise-Color Top Bar */}
                        <div
                          className="absolute inset-x-0 top-0 h-1.5 transition-all duration-300 group-hover:h-2"
                          style={{ backgroundColor: teamColor }}
                        />
                        {/* Soft Radial Team Glow */}
                        <div
                          className="pointer-events-none absolute left-1/2 top-4 h-36 w-36 -translate-x-1/2 rounded-full opacity-22 blur-3xl transition-opacity duration-300 group-hover:opacity-45"
                          style={{ backgroundColor: teamColor }}
                        />

                        <div className="relative">
                          <TeamLogo
                            team={t}
                            size="3xl"
                            className="border-2 border-white/25 shadow-[0_14px_34px_-10px_rgba(0,0,0,0.8)] transition-transform duration-300 group-hover:scale-105"
                          />
                        </div>

                        <div className="relative mt-4 font-display text-3xl font-black uppercase leading-none tracking-wide text-white">
                          {t.code}
                        </div>
                        <div className="relative mt-1 truncate text-xs font-semibold text-[#a6bad4]">
                          {t.shortName}
                        </div>

                        <div className="relative mt-3.5 w-full">
                          {isMine ? (
                            <span
                              className="inline-flex w-full items-center justify-center rounded-xl px-2 py-2 text-[11px] font-black uppercase tracking-wider text-[#060a14] shadow-md"
                              style={{ backgroundColor: teamColor }}
                            >
                              ✓ Your Team
                            </span>
                          ) : takenByOther ? (
                            <span className="inline-flex w-full items-center justify-center truncate rounded-xl border border-white/10 bg-white/[0.04] px-2 py-2 text-[11px] font-semibold text-slate-300">
                              {t.ownerName}
                            </span>
                          ) : (
                            <span className="inline-flex w-full items-center justify-center rounded-xl border border-white/15 bg-white/[0.06] px-2 py-2 text-[11px] font-extrabold uppercase tracking-wider text-slate-100 transition group-hover:border-[#dfb462]/60 group-hover:bg-[#dfb462]/18 group-hover:text-[#f6e2b3]">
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
          /* ================== LIVE / PAUSED AUCTION VIEW (Full-width Hero Stage!) ================== */
          <div className="space-y-5">
            {/* Live Auctioneer Host Desk (Dynamic 4 Poses + Real-Time Commentary + Spoken Voice!) */}
            <LiveAuctioneer
              activePlayer={activePlayer}
              activeLot={activeLot}
              highestTeam={highestTeam}
              minNextBid={minNextBid}
              timeLeftSec={timeLeftSec}
              lastResult={room.lastResult}
              soundOn={soundOn}
            />

            {/* Center Stage */}
            <div className="space-y-5">
              {/* Active Player Spotlight Card — Sweeter, Larger Broadcast Hero */}
              <div className="relative overflow-hidden rounded-[2rem] border border-[#dfb462]/35 bg-gradient-to-br from-[#101c34] via-[#0a1222] to-[#060a14] p-6 shadow-[0_32px_90px_-24px_rgba(0,0,0,0.92)] sm:p-8 lg:p-10">
                {/* Ambient broadcast spotlight halos */}
                <div className="pointer-events-none absolute -left-24 -top-24 h-72 w-72 rounded-full bg-[#dfb462]/14 blur-[110px]" />
                <div className="pointer-events-none absolute -bottom-24 -right-20 h-72 w-72 rounded-full bg-sky-500/12 blur-[110px]" />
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

                    {/* Player Details — Extra-Large Broadcast Portrait & Sweet Stats */}
                    <div className="relative mt-7 flex flex-col gap-7 sm:flex-row sm:items-center lg:gap-10">
                      <div className="relative mx-auto h-72 w-56 shrink-0 overflow-hidden rounded-3xl border-2 border-[#dfb462]/65 bg-[#060a14] shadow-[0_28px_72px_-12px_rgba(223,180,98,0.32)] ring-4 ring-[#dfb462]/12 sm:mx-0 sm:h-80 sm:w-64 lg:h-[22rem] lg:w-[17.5rem]">
                        <PlayerPhoto
                          player={activePlayer}
                          badgeSize="lg"
                          className="h-full w-full object-cover object-top"
                        />
                        <div className="pointer-events-none absolute inset-x-0 bottom-0 h-20 bg-gradient-to-t from-[#060a14]/90 to-transparent" />
                        <span
                          className={`absolute left-3 top-3 rounded-lg px-2.5 py-1 text-xs font-black uppercase tracking-wider shadow-lg ${
                            activePlayer.overseas
                              ? 'bg-[#1d4ed8]/95 text-white'
                              : 'bg-[#dfb462] text-[#060a14]'
                          }`}
                        >
                          {activePlayer.overseas ? 'OS' : 'IN'}
                        </span>
                      </div>

                      <div className="flex-1 text-center sm:text-left">
                        <div className="text-xs font-extrabold uppercase tracking-[0.24em] text-[#ebd094] sm:text-sm">
                          {PLAYER_ROLE_LABELS[activePlayer.role] || activePlayer.role} •{' '}
                          {activePlayer.country}
                        </div>
                        <h2 className="mt-2 font-display text-4xl font-black tracking-tight text-white drop-shadow-[0_6px_24px_rgba(0,0,0,0.65)] sm:text-5xl lg:text-6xl">
                          {activePlayer.name}
                        </h2>
                        <PlayerProfilePills
                          player={activePlayer}
                          size="md"
                          className="mt-3 justify-center sm:justify-start"
                        />
                        <div className="mt-4 flex flex-wrap items-center justify-center gap-3 sm:justify-start">
                          <span className="inline-flex items-center gap-2 rounded-xl border border-[#dfb462]/35 bg-[#060a14]/85 px-4 py-2 text-sm font-medium text-[#cbd5e1] shadow">
                            Base Price:{' '}
                            <span className="font-mono text-base font-black text-[#f6e2b3]">
                              {formatInr(activeLot.basePrice)}
                            </span>
                          </span>
                          <span
                            className={`rounded-xl border px-3.5 py-2 text-xs font-extrabold uppercase tracking-wider ${
                              activePlayer.overseas
                                ? 'border-sky-400/40 bg-sky-500/15 text-sky-200'
                                : 'border-[#dfb462]/40 bg-[#dfb462]/12 text-[#f6e2b3]'
                            }`}
                          >
                            {activePlayer.overseas ? 'Overseas Player' : 'Indian Player'}
                          </span>
                        </div>

                        {/* Real IPL Career Stats Strip (Cricsheet ball-by-ball) */}
                        {activePlayer.stats && activePlayer.stats.matches > 0 && (
                          <div className="mt-5">
                            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-5">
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
                            <div className="mt-2.5 text-xs text-[#7f97b8]">
                              Source: {activePlayer.stats.source || 'Cricsheet IPL'} • Updated {activePlayer.stats.updatedAt} • {activePlayer.stats.seasons} seasons
                            </div>
                          </div>
                        )}
                      </div>
                    </div>

                    {/* Current Highest Bid Box — Elevated Broadcast Ticker */}
                    <div
                      key={flashKey}
                      className={`relative mt-7 flex flex-col items-center justify-between gap-5 rounded-3xl border border-[#dfb462]/30 bg-gradient-to-r from-[#060a14]/95 via-[#0e1a32]/90 to-[#060a14]/95 p-6 shadow-[0_18px_48px_-16px_rgba(0,0,0,0.8)] sm:flex-row sm:px-8 ${
                        flashKey > 0 ? 'animate-bid-flash' : ''
                      }`}
                    >
                      <div className="text-center sm:text-left">
                        <div className="text-xs font-extrabold uppercase tracking-[0.22em] text-[#8da3c4]">
                          {highestTeam ? 'Priority #1 Highest Bid' : 'Waiting for Opening Bid'}
                        </div>
                        <div className="text-champagne mt-1.5 font-display text-5xl font-black tabular-nums sm:text-6xl">
                          {formatInr(activeLot.currentBid || activeLot.basePrice)}
                        </div>
                      </div>

                      <div className="text-center sm:text-right">
                        <div className="text-xs font-extrabold uppercase tracking-[0.22em] text-[#8da3c4]">
                          Holding Hammer
                        </div>
                        {highestTeam ? (
                          <div className="mt-2 inline-flex items-center gap-3 rounded-2xl border border-[#dfb462]/40 bg-[#111b30] px-4 py-2.5 shadow-lg">
                            <TeamLogo team={highestTeam} size="md" />
                            <div className="text-left">
                              <div className="font-display text-lg font-extrabold leading-tight text-white">
                                {highestTeam.code}
                              </div>
                              <div className="text-xs text-[#a6bad4]">
                                {activeLot.highestBidderName}
                              </div>
                            </div>
                          </div>
                        ) : (
                          <div className="mt-2 text-base font-semibold text-[#8da3c4]">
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
                                      <PlayerPhoto player={fullP} badgeSize="sm" className="h-full w-full object-cover object-top" />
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
          </div>
        )}
      </div>

      {/* Collapsible Slide-Over Drawer (Teams / Chat / Voice / Sets) — z-[90] so ALWAYS above sticky header! */}
      {openPanel && (
        <div className="fixed inset-0 z-[90] flex justify-end">
          <button
            type="button"
            aria-label="Close drawer backdrop"
            onClick={() => setOpenPanel(null)}
            className="flex-1 bg-[#02050c]/60 backdrop-blur-[2px]"
          />
          <div
            className={`relative z-10 flex h-full w-full flex-col border-l border-[#dfb462]/25 bg-[#080f1d]/98 shadow-[-24px_0_80px_rgba(0,0,0,0.85)] backdrop-blur-xl ${
              openPanel === 'sets' ? 'sm:w-[520px]' : 'sm:w-[420px]'
            }`}
          >
            <RoomSidebar
              room={room}
              selfId={selfId}
              isAdmin={isAdmin}
              activeTab={openPanel}
              setActiveTab={setOpenPanel}
              onClose={() => setOpenPanel(null)}
              unreadChatCount={unreadChatCount}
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

      {/* WhatsApp-Style Floating Chat Emoji Button with Unread Message Badge */}
      <button
        type="button"
        onClick={() => togglePanel('chat')}
        aria-label={openPanel === 'chat' ? 'Close chat' : 'Open room chat'}
        title={openPanel === 'chat' ? 'Close chat' : 'Open room chat'}
        className={`fixed bottom-5 right-5 z-[80] flex h-14 w-14 items-center justify-center rounded-full border-2 text-2xl shadow-[0_14px_38px_-6px_rgba(0,0,0,0.75)] transition-all duration-200 hover:scale-105 active:scale-95 ${
          openPanel === 'chat'
            ? 'border-white/30 bg-[#1e293b] text-white'
            : 'border-emerald-300/60 bg-gradient-to-br from-emerald-500 to-teal-600 text-white shadow-[0_12px_36px_-8px_rgba(16,185,129,0.65)]'
        }`}
      >
        <span>{openPanel === 'chat' ? '✕' : '💬'}</span>
        {unreadChatCount > 0 && openPanel !== 'chat' && (
          <span className="absolute -right-1 -top-1 flex h-6 min-w-[24px] items-center justify-center rounded-full border-2 border-[#060a14] bg-rose-500 px-1.5 text-[11px] font-black leading-none text-white shadow-lg">
            {unreadChatCount > 99 ? '99+' : unreadChatCount}
          </span>
        )}
      </button>

      {/* F1 / Racing Game Starting-Lights Gantry Countdown (5 → 4 → 3 → 2 → 1 → GO!) */}
      {(room.status === 'countdown' || showGoFlash) && (() => {
        const isGo = room.status !== 'countdown' || countdownSec <= 0;
        const clampedSec = isGo ? 0 : Math.min(5, Math.max(1, countdownSec));
        const litCount = isGo ? 5 : 6 - clampedSec; // 5s->1 light, 4s->2, 3s->3, 2s->4, 1s->5 lights!
        const displayNum = isGo ? 'GO!' : String(clampedSec);
        const accent = isGo ? '#22c55e' : '#ef4444';
        const subText = isGo
          ? 'GREEN FLAG • BIDDING IS LIVE!'
          : clampedSec === 1
          ? 'LIGHTS FULL • READY TO LAUNCH'
          : 'GET READY • HANDS ON THE PADDLE';

        return (
          <div className="fixed inset-0 z-[100] flex items-center justify-center overflow-hidden bg-[#02050a]/92 p-4 backdrop-blur-md">
            {/* Full-screen red/green launch flash on tick */}
            <div
              key={`flash-${displayNum}`}
              className="pointer-events-none absolute inset-0"
              style={{
                background: `radial-gradient(circle at 50% 48%, ${accent}66 0%, transparent 62%)`,
                animation: 'raceFlash 0.5s ease-out forwards',
              }}
            />

            {/* Arcade horizontal speed lines */}
            <div className="pointer-events-none absolute inset-0 overflow-hidden">
              {[12, 26, 42, 58, 74, 88].map((topPct, i) => (
                <div
                  key={`${displayNum}-${i}`}
                  className="absolute left-0 h-[2px] w-2/3 rounded-full"
                  style={{
                    top: `${topPct}%`,
                    background: `linear-gradient(90deg, transparent, ${accent}, transparent)`,
                    animation: `raceSpeedLine ${isGo ? 0.42 : 0.65}s ease-out ${i * 0.05}s infinite`,
                  }}
                />
              ))}
            </div>

            <div className="relative flex w-full max-w-2xl flex-col items-center">
              {/* Top Checkered Racing Ribbon */}
              <div
                className="mb-3 h-2.5 w-64 rounded-full border border-white/20 opacity-85 sm:w-80"
                style={{
                  backgroundImage:
                    'repeating-linear-gradient(90deg, #fff 0 12px, #0a0f1a 12px 24px)',
                }}
              />

              {/* Carbon-Fiber F1 Starting-Lights Gantry */}
              <div className="relative w-full max-w-lg rounded-3xl border-2 border-slate-700/80 bg-gradient-to-b from-[#1e2530] via-[#0c1118] to-[#06090e] px-5 py-6 shadow-[0_28px_80px_-10px_rgba(0,0,0,0.95),inset_0_2px_0_rgba(255,255,255,0.12)] sm:px-7 sm:py-7">
                {/* Support steel struts */}
                <div className="pointer-events-none absolute -top-16 left-10 h-16 w-2.5 bg-gradient-to-b from-transparent to-slate-700/90" />
                <div className="pointer-events-none absolute -top-16 right-10 h-16 w-2.5 bg-gradient-to-b from-transparent to-slate-700/90" />

                <div className="grid grid-cols-5 gap-3 sm:gap-4">
                  {[1, 2, 3, 4, 5].map((pod) => {
                    const isLit = pod <= litCount;
                    const lampColor = isGo ? '#22c55e' : '#ff2a2a';
                    return (
                      <div
                        key={pod}
                        className="flex flex-col items-center gap-2.5 rounded-2xl border border-white/10 bg-[#05070b] p-2.5 shadow-[inset_0_4px_14px_rgba(0,0,0,0.9)] sm:p-3"
                      >
                        {[0, 1].map((lamp) => (
                          <div
                            key={lamp}
                            className="aspect-square w-full rounded-full border transition-all duration-100"
                            style={
                              isLit
                                ? {
                                    borderColor: isGo ? '#86efac' : '#fca5a5',
                                    background: `radial-gradient(circle at 35% 30%, #ffffff 0%, ${lampColor} 38%, ${isGo ? '#14532d' : '#7f1d1d'} 100%)`,
                                    boxShadow: `0 0 18px ${lampColor}, 0 0 38px ${lampColor}aa, inset 0 0 8px rgba(255,255,255,0.6)`,
                                  }
                                : {
                                    borderColor: 'rgba(255,255,255,0.08)',
                                    background: 'radial-gradient(circle at 35% 30%, #2a1f1f 0%, #110b0b 65%, #050404 100%)',
                                    boxShadow: 'inset 0 2px 6px rgba(0,0,0,0.9)',
                                  }
                            }
                          />
                        ))}
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Giant Slanted Arcade Racing Number (5, 4, 3, 2, 1, GO!) */}
              <div
                key={displayNum}
                className="mt-7 font-display font-black italic leading-none tracking-tight select-none"
                style={{
                  fontSize: isGo ? 'clamp(5.2rem, 19vw, 8.8rem)' : 'clamp(6.8rem, 25vw, 11rem)',
                  color: isGo ? '#4ade80' : '#ffffff',
                  textShadow: isGo
                    ? '0 0 40px rgba(34,197,94,0.95), 0 0 90px rgba(34,197,94,0.55), 0 10px 0 rgba(5,46,22,0.95)'
                    : '0 0 36px rgba(239,68,68,0.85), 0 10px 0 rgba(69,10,10,0.95)',
                  animation: 'raceSlam 0.42s cubic-bezier(0.2, 1, 0.35, 1) both',
                }}
              >
                {displayNum}
              </div>

              {/* Racing Status Strip */}
              <div
                className="mt-3 rounded-xl border px-5 py-2 font-display text-sm font-black uppercase italic tracking-[0.26em] shadow-xl sm:text-base"
                style={{
                  borderColor: `${accent}88`,
                  backgroundColor: `${accent}22`,
                  color: isGo ? '#bbf7d0' : '#fecaca',
                }}
              >
                {subText}
              </div>
            </div>
          </div>
        );
      })()}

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
  onClose,
  unreadChatCount = 0,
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
    { id: 'teams', label: `Teams (${room.teams.length})` },
    { id: 'chat', label: '💬 Chat', badge: unreadChatCount },
    { id: 'voice', label: `Voice (${room.voicePeers?.length || 0})` },
    { id: 'sets', label: 'Sets' },
  ];

  return (
    <div className="flex h-full flex-col overflow-hidden bg-[#0b1221]/95">
      <div className="flex items-center gap-1.5 border-b border-[#94b3e0]/14 bg-[#060a14]/85 px-2.5 py-2.5">
        <div className="grid flex-1 grid-cols-4 gap-1">
          {tabs.map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`relative inline-flex items-center justify-center gap-1 rounded-xl py-2 text-[11px] font-bold transition ${
                activeTab === tab.id
                  ? 'bg-[#dfb462]/22 text-[#f6e2b3]'
                  : 'text-[#8da3c4] hover:bg-white/[0.04] hover:text-white'
              }`}
            >
              <span>{tab.label}</span>
              {tab.badge > 0 && activeTab !== tab.id && (
                <span className="inline-flex h-4 min-w-[16px] items-center justify-center rounded-full bg-emerald-500 px-1 text-[9px] font-black text-[#04110b]">
                  {tab.badge > 9 ? '9+' : tab.badge}
                </span>
              )}
            </button>
          ))}
        </div>
        {onClose && (
          <button
            type="button"
            onClick={onClose}
            aria-label="Close panel"
            title="Close (Esc)"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-rose-400/40 bg-rose-500/15 text-base font-black text-rose-200 transition hover:border-rose-400 hover:bg-rose-500/30 hover:text-white"
          >
            ✕
          </button>
        )}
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
                              className="flex w-full items-center justify-between gap-3 p-3 text-left"
                            >
                              <div className="flex min-w-0 items-center gap-3.5">
                                <PlayerThumb player={p} size="xl" />
                                <div className="min-w-0">
                                  <div className="flex items-center gap-2">
                                    <span
                                      className={`truncate text-base font-extrabold ${
                                        p.status === 'sold' ? 'text-emerald-200 line-through' : 'text-white'
                                      }`}
                                    >
                                      {p.name}
                                    </span>
                                    <span
                                      className={`shrink-0 rounded-md px-1.5 py-0.5 text-[10px] font-black uppercase ${
                                        p.overseas
                                          ? 'bg-sky-500/25 text-sky-200'
                                          : 'bg-[#dfb462]/20 text-[#f6e2b3]'
                                      }`}
                                    >
                                      {p.overseas ? 'OS' : 'IN'}
                                    </span>
                                  </div>
                                  <div className="mt-1 truncate text-xs font-medium text-[#b6c3d8]">
                                    {(() => {
                                      const tags = getPlayerProfileTags(p);
                                      const styleTag =
                                        p.role === 'pace_bowler' || p.role === 'spin_bowler'
                                          ? tags.bowlingLabel || tags.handLabel
                                          : tags.handLabel;
                                      return `${tags.positionLabel} • ${styleTag}`;
                                    })()}
                                  </div>
                                  <div className="mt-0.5 truncate text-xs font-semibold text-[#8da3c4]">
                                    {formatMiniStat(p)}
                                  </div>
                                </div>
                              </div>

                              <div className="flex shrink-0 items-center gap-2 text-right">
                                {p.status === 'live' ? (
                                  <span className="rounded-lg bg-[#dfb462] px-2.5 py-1 text-[10px] font-black uppercase text-[#060a14]">
                                    LIVE
                                  </span>
                                ) : p.status === 'sold' ? (
                                  <span className="font-mono text-sm font-black text-emerald-300">
                                    {formatInr(p.soldPrice || p.basePrice)}
                                  </span>
                                ) : p.status === 'passed' || p.status === 'unsold' ? (
                                  <span className="rounded-lg bg-slate-800 px-2 py-0.5 text-[10px] font-bold uppercase text-slate-300">
                                    {p.status}
                                  </span>
                                ) : (
                                  <span className="font-mono text-sm font-black text-[#f6e2b3]">
                                    {formatInr(p.basePrice)}
                                  </span>
                                )}
                                <span className="text-xs text-[#8da3c4]">
                                  {isPlayerOpen ? '▴' : '▾'}
                                </span>
                              </div>
                            </button>

                            {/* Expanded Extra-Large Photo + Full IPL Career Stats Dropdown */}
                            {isPlayerOpen && (
                              <div className="border-t border-[#94b3e0]/14 bg-[#060a14]/92 p-4">
                                <div className="flex items-start gap-4">
                                  <div className="relative h-36 w-28 shrink-0 overflow-hidden rounded-2xl border-2 border-[#dfb462]/50 bg-[#0b1221] shadow-xl">
                                    <PlayerPhoto
                                      player={p}
                                      badgeSize="lg"
                                      className="h-full w-full object-cover object-top"
                                    />
                                  </div>

                                  <div className="min-w-0 flex-1 space-y-2">
                                    <div className="text-sm font-extrabold text-white">
                                      {p.country} • {PLAYER_ROLE_LABELS[p.role] || p.role}
                                    </div>
                                    <PlayerProfilePills player={p} size="md" className="pt-0.5" />
                                    <div className="flex flex-wrap gap-2 pt-0.5">
                                      <span className="rounded-lg border border-[#dfb462]/35 bg-[#dfb462]/12 px-2.5 py-1 font-mono text-xs font-black text-[#f6e2b3]">
                                        Base {formatInr(p.basePrice)}
                                      </span>
                                      <span
                                        className={`rounded-lg px-2.5 py-1 text-xs font-bold uppercase ${
                                          p.overseas
                                            ? 'bg-sky-500/20 text-sky-200'
                                            : 'bg-[#111b30] text-[#f6e2b3]'
                                        }`}
                                      >
                                        {p.overseas ? 'Overseas' : 'Indian'}
                                      </span>
                                    </div>
                                    {p.status === 'sold' && p.soldToTeamId && (
                                      <div className="text-xs font-bold text-emerald-300">
                                        Sold for {formatInr(p.soldPrice)}
                                      </div>
                                    )}
                                  </div>
                                </div>

                                {ps.matches > 0 && (
                                  <div className="mt-3.5 grid grid-cols-5 gap-2">
                                    {isBowler ? (
                                      <>
                                        <div className="rounded-xl border border-[#94b3e0]/12 bg-[#0b1221] p-2.5 text-center">
                                          <div className="text-[9px] font-bold text-[#7f97b8]">MAT</div>
                                          <div className="mt-0.5 font-mono text-sm font-black text-white">{ps.matches}</div>
                                        </div>
                                        <div className="rounded-xl border border-[#dfb462]/25 bg-[#0b1221] p-2.5 text-center">
                                          <div className="text-[9px] font-bold text-[#7f97b8]">WKTS</div>
                                          <div className="mt-0.5 font-mono text-sm font-black text-[#f6e2b3]">{ps.wickets}</div>
                                        </div>
                                        <div className="rounded-xl border border-[#94b3e0]/12 bg-[#0b1221] p-2.5 text-center">
                                          <div className="text-[9px] font-bold text-[#7f97b8]">ECON</div>
                                          <div className="mt-0.5 font-mono text-sm font-black text-white">{ps.economy}</div>
                                        </div>
                                        <div className="rounded-xl border border-[#94b3e0]/12 bg-[#0b1221] p-2.5 text-center">
                                          <div className="text-[9px] font-bold text-[#7f97b8]">AVG</div>
                                          <div className="mt-0.5 font-mono text-sm font-black text-white">{ps.bowlingAverage || '-'}</div>
                                        </div>
                                        <div className="rounded-xl border border-[#94b3e0]/12 bg-[#0b1221] p-2.5 text-center">
                                          <div className="text-[9px] font-bold text-[#7f97b8]">BEST</div>
                                          <div className="mt-0.5 font-mono text-sm font-black text-white">{ps.bestBowling || '-'}</div>
                                        </div>
                                      </>
                                    ) : isAllRounder ? (
                                      <>
                                        <div className="rounded-xl border border-[#94b3e0]/12 bg-[#0b1221] p-2.5 text-center">
                                          <div className="text-[9px] font-bold text-[#7f97b8]">MAT</div>
                                          <div className="mt-0.5 font-mono text-sm font-black text-white">{ps.matches}</div>
                                        </div>
                                        <div className="rounded-xl border border-[#dfb462]/25 bg-[#0b1221] p-2.5 text-center">
                                          <div className="text-[9px] font-bold text-[#7f97b8]">RUNS</div>
                                          <div className="mt-0.5 font-mono text-sm font-black text-[#f6e2b3]">{Number(ps.runs).toLocaleString('en-IN')}</div>
                                        </div>
                                        <div className="rounded-xl border border-[#94b3e0]/12 bg-[#0b1221] p-2.5 text-center">
                                          <div className="text-[9px] font-bold text-[#7f97b8]">SR</div>
                                          <div className="mt-0.5 font-mono text-sm font-black text-white">{ps.strikeRate}</div>
                                        </div>
                                        <div className="rounded-xl border border-[#dfb462]/25 bg-[#0b1221] p-2.5 text-center">
                                          <div className="text-[9px] font-bold text-[#7f97b8]">WKTS</div>
                                          <div className="mt-0.5 font-mono text-sm font-black text-[#f6e2b3]">{ps.wickets}</div>
                                        </div>
                                        <div className="rounded-xl border border-[#94b3e0]/12 bg-[#0b1221] p-2.5 text-center">
                                          <div className="text-[9px] font-bold text-[#7f97b8]">ECON</div>
                                          <div className="mt-0.5 font-mono text-sm font-black text-white">{ps.economy || '-'}</div>
                                        </div>
                                      </>
                                    ) : (
                                      <>
                                        <div className="rounded-xl border border-[#94b3e0]/12 bg-[#0b1221] p-2.5 text-center">
                                          <div className="text-[9px] font-bold text-[#7f97b8]">MAT</div>
                                          <div className="mt-0.5 font-mono text-sm font-black text-white">{ps.matches}</div>
                                        </div>
                                        <div className="rounded-xl border border-[#dfb462]/25 bg-[#0b1221] p-2.5 text-center">
                                          <div className="text-[9px] font-bold text-[#7f97b8]">RUNS</div>
                                          <div className="mt-0.5 font-mono text-sm font-black text-[#f6e2b3]">{Number(ps.runs).toLocaleString('en-IN')}</div>
                                        </div>
                                        <div className="rounded-xl border border-[#94b3e0]/12 bg-[#0b1221] p-2.5 text-center">
                                          <div className="text-[9px] font-bold text-[#7f97b8]">AVG</div>
                                          <div className="mt-0.5 font-mono text-sm font-black text-white">{ps.average}</div>
                                        </div>
                                        <div className="rounded-xl border border-[#94b3e0]/12 bg-[#0b1221] p-2.5 text-center">
                                          <div className="text-[9px] font-bold text-[#7f97b8]">SR</div>
                                          <div className="mt-0.5 font-mono text-sm font-black text-white">{ps.strikeRate}</div>
                                        </div>
                                        <div className="rounded-xl border border-[#94b3e0]/12 bg-[#0b1221] p-2.5 text-center">
                                          <div className="text-[9px] font-bold text-[#7f97b8]">50/100</div>
                                          <div className="mt-0.5 font-mono text-sm font-black text-white">{ps.fifties}/{ps.hundreds}</div>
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
                                    className="mt-3 w-full rounded-xl bg-gradient-to-r from-[#f6e2b3] to-[#c8963e] py-2.5 text-xs font-extrabold uppercase tracking-wider text-[#0b1221] shadow-lg transition hover:brightness-105"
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

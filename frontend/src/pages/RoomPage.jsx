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
  saveParticipantId,
} from '../utils/identity.js';
import { useVoiceChat } from '../hooks/useVoiceChat.js';
import {
  playBidSound,
  playUnsoldSound,
  playWarningTick,
} from '../utils/sound.js';
import { TeamLogo } from '../components/TeamLogo.jsx';
import { PlayerPhoto } from '../components/PlayerPhoto.jsx';
import { LiveAuctioneer } from '../components/LiveAuctioneer.jsx';
import { UnsoldInterestPanel } from '../components/UnsoldInterestPanel.jsx';
import { LineupBuilder } from '../components/LineupBuilder.jsx';
import { RankingsPanel } from '../components/RankingsPanel.jsx';

const REACTION_EMOJIS = ['🔥', '🔨', '💰', '😱', '👏', '🏏', '😂', '💎'];

const ROLE_GROUPS = [
  { key: 'batter', label: 'Batters', emoji: '🏏', accent: 'text-amber-300 border-amber-400/30 bg-amber-500/10' },
  { key: 'wicketkeeper', label: 'Wicketkeepers', emoji: '🧤', accent: 'text-sky-300 border-sky-400/30 bg-sky-500/10' },
  { key: 'all_rounder', label: 'All-Rounders', emoji: '⚡', accent: 'text-emerald-300 border-emerald-400/30 bg-emerald-500/10' },
  { key: 'pace_bowler', label: 'Fast Bowlers', emoji: '🔥', accent: 'text-rose-300 border-rose-400/30 bg-rose-500/10' },
  { key: 'spin_bowler', label: 'Spinners', emoji: '🌀', accent: 'text-violet-300 border-violet-400/30 bg-violet-500/10' },
];

function formatMsTime(ms) {
  if (!Number.isFinite(ms)) return '';
  const d = new Date(ms);
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  const ss = String(d.getSeconds()).padStart(2, '0');
  const mmm = String(d.getMilliseconds()).padStart(3, '0');
  return `${hh}:${mm}:${ss}.${mmm}`;
}

/** Google Meet–style animated emerald equalizer bars reacting live to audio level */
function SpeakingBars({ level = 0.5, active = false, className = '' }) {
  const clamped = active ? Math.max(0.28, Math.min(1, level)) : 0;
  const heights = active
    ? [
        Math.max(4, Math.round(clamped * 10)),
        Math.max(6, Math.round(clamped * 15)),
        Math.max(4, Math.round(clamped * 11)),
      ]
    : [3, 3, 3];
  return (
    <span className={`inline-flex h-4 items-center gap-[2px] ${className}`} aria-hidden="true">
      {heights.map((h, i) => (
        <span
          key={i}
          className={`w-[3px] rounded-full transition-all duration-100 ${
            active ? 'bg-emerald-400 shadow-[0_0_6px_rgba(52,211,153,0.8)]' : 'bg-slate-600/60'
          }`}
          style={{ height: `${h}px` }}
        />
      ))}
    </span>
  );
}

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
        className={`inline-flex items-center rounded-lg border border-[#fb923c]/35 bg-[#fb923c]/12 font-bold tracking-wide text-[#fff7ed] ${pad}`}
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
          className={`inline-flex items-center rounded-lg border border-orange-400/25 bg-orange-500/12 font-semibold text-orange-200 ${pad}`}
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

const TEAM_CELEBRATION = {
  CSK:  { primary: '#facc15', secondary: '#1d4ed8', slogan: 'WHISTLE PODU! 🦁' },
  MI:   { primary: '#2563eb', secondary: '#facc15', slogan: 'DUNIYA HILA DENGE! 💙' },
  RCB:  { primary: '#dc2626', secondary: '#fbbf24', slogan: 'PLAY BOLD! 🔥' },
  SRH:  { primary: '#f97316', secondary: '#fed7aa', slogan: 'ORANGE ARMY! 🧡' },
  KKR:  { primary: '#9333ea', secondary: '#facc15', slogan: 'KORBO LORBO JEETBO! 💜' },
  RR:   { primary: '#ec4899', secondary: '#3b82f6', slogan: 'HALLA BOL! 💗' },
  DC:   { primary: '#3b82f6', secondary: '#ef4444', slogan: 'ROAR MACHA! ⚡' },
  PBKS: { primary: '#ef4444', secondary: '#e2e8f0', slogan: 'SADDA PUNJAB! ❤️' },
  GT:   { primary: '#38bdf8', secondary: '#facc15', slogan: 'AAVA DE! 🏆' },
  LSG:  { primary: '#06b6d4', secondary: '#fb7185', slogan: 'AB APNI BAARI HAI! 🚀' },
};

function SoldCelebrationCard({ result, player, team, config, nextInSec, isAdmin, onNextNow, unsoldCount, onReauction }) {
  const code = String(result.teamCode || team?.code || '').toUpperCase();
  const theme = TEAM_CELEBRATION[code] || {
    primary: result.teamColor || team?.color || '#fb923c',
    secondary: '#fed7aa',
    slogan: `${code} WINS!`,
  };
  const accent = theme.primary;
  const secondary = theme.secondary;
  const needs = team ? getTeamNeeds(team, config) : null;

  return (
    <div
      className="anim-sold-burst relative overflow-hidden rounded-2xl border-2 p-6 text-center sm:p-8"
      style={{
        borderColor: `${accent}cc`,
        background: `radial-gradient(ellipse 85% 65% at 50% 20%, ${accent}3a, ${secondary}18 52%, rgba(9,11,18,0.97) 78%)`,
        boxShadow: `0 0 70px -16px ${accent}99, inset 0 0 50px -24px ${secondary}55`,
      }}
    >
      {/* Unique 2-color team-matched confetti burst */}
      <div className="pointer-events-none absolute inset-0 overflow-hidden">
        {CONFETTI_SEEDS.map((c) => (
          <span
            key={c.id}
            className={`anim-confetti absolute top-4 ${c.size}`}
            style={{
              left: `${c.left}%`,
              backgroundColor: c.id % 3 === 0 ? '#ffffff' : c.id % 3 === 1 ? accent : secondary,
              '--cf-x': `${c.x}px`,
              '--cf-y': `${c.y}px`,
              '--cf-rot': `${c.rot}deg`,
              '--cf-delay': `${c.delay}s`,
              '--cf-dur': `${c.dur}s`,
            }}
          />
        ))}
      </div>

      {/* Team-colored expanding celebration pulse rings */}
      <span
        className="pointer-events-none absolute left-1/2 top-1/2 h-56 w-56 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 opacity-40"
        style={{ borderColor: accent, animation: 'cdRingPulse 1.6s ease-out infinite' }}
      />
      <span
        className="pointer-events-none absolute left-1/2 top-1/2 h-40 w-40 -translate-x-1/2 -translate-y-1/2 rounded-full border opacity-35"
        style={{ borderColor: secondary, animation: 'cdRingPulse 1.6s ease-out 0.4s infinite' }}
      />

      <div className="relative z-10 flex flex-col items-center">
        <span
          className="inline-flex items-center gap-2 rounded-full border px-4 py-1 text-[11px] font-black uppercase tracking-[0.26em] shadow-lg"
          style={{
            borderColor: `${accent}aa`,
            backgroundColor: `${accent}26`,
            color: '#fff',
          }}
        >
          {theme.slogan}
        </span>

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
            <span className="rounded-lg border border-[#fb923c]/30 bg-[#fb923c]/10 px-2.5 py-0.5 text-[#fff7ed]">
              {needs.indianNeeded > 0 ? `Need ≥${needs.indianNeeded} Indian` : `IN ${needs.indianCount} ✓`}
            </span>
            <span className="rounded-lg border border-orange-400/30 bg-orange-500/12 px-2.5 py-0.5 text-orange-200">
              {needs.overseasSlotsLeft > 0 ? `Up to ${needs.overseasSlotsLeft} Overseas left` : `OS cap full (${needs.overseasCount})`}
            </span>
          </div>
        )}

        <div className="mt-4 flex flex-col items-center gap-2">
          {nextInSec > 0 && (
            <>
              <span className="inline-flex items-center gap-2 rounded-full border border-[#94b3e0]/20 bg-[#060a14]/70 px-4 py-1.5 text-xs font-semibold text-[#cbd5e1]">
                <span
                  className="h-2 w-2 animate-pulse rounded-full"
                  style={{ backgroundColor: accent }}
                />
                Next player in {nextInSec}s…
              </span>
              <div className="h-1.5 w-52 overflow-hidden rounded-full bg-white/10">
                <div
                  className="anim-progress h-full w-full"
                  style={{
                    background: `linear-gradient(90deg, ${accent}, ${secondary})`,
                    animationDuration: '3000ms',
                  }}
                />
              </div>
            </>
          )}
          <div className="mt-1 flex flex-wrap items-center justify-center gap-3">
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
              className="rounded-xl border border-[#fb923c]/40 bg-[#fb923c]/15 px-4 py-2 text-xs font-bold text-[#fff7ed]"
            >
              Re-Auction Unsold ({unsoldCount})
            </button>
          )}
          </div>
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
    case 'crown':
      return (
        <svg viewBox="0 0 24 24" className={cls} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M2 18l2-11 5 4 3-6 3 6 5-4 2 11z" />
          <line x1="2" y1="21" x2="22" y2="21" />
        </svg>
      );
    default:
      return null;
  }
}

function StatPill({ label, value, highlight = false }) {
  return (
    <div
      className={`rounded-xl border px-2.5 py-2 text-center transition ${
        highlight
          ? 'border-[#fb923c]/45 bg-gradient-to-b from-[#fb923c]/16 to-[#090b12]/90 shadow-[0_6px_18px_-10px_rgba(249,115,22,0.5)]'
          : 'border-white/[0.1] bg-[#060912]/85'
      }`}
    >
      <div className="text-[9px] font-bold uppercase tracking-[0.16em] text-slate-400">
        {label}
      </div>
      <div
        className={`mt-0.5 font-mono text-sm font-black tabular-nums sm:text-base ${
          highlight ? 'text-[#fed7aa]' : 'text-white'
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

  // Support switching devices seamlessly via ?pid=<id>&name=<name> private link!
  const selfId = useMemo(() => {
    if (typeof window !== 'undefined') {
      const sp = new URLSearchParams(window.location.search);
      const qPid = sp.get('pid');
      const qName = sp.get('name');
      const saved = qPid ? saveParticipantId(qPid) : '';
      if (qName) saveDisplayName(qName);
      if (qPid || qName) {
        window.history.replaceState({}, '', window.location.pathname);
      }
      if (saved) return saved;
    }
    return getParticipantId();
  }, []);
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
  const [showRoomInfo, setShowRoomInfo] = useState(false);
  const [showRulesModal, setShowRulesModal] = useState(false);
  const [copiedPrivate, setCopiedPrivate] = useState(false);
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
  const [rosterModalTeamId, setRosterModalTeamId] = useState(null);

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
    if (!openPanel && !showRoomInfo && !showRulesModal && !rosterModalTeamId) return;
    const onKey = (e) => {
      if (e.key === 'Escape') {
        setOpenPanel(null);
        setShowRoomInfo(false);
        setShowRulesModal(false);
        setRosterModalTeamId(null);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [openPanel, showRoomInfo, showRulesModal, rosterModalTeamId]);

  const togglePanel = useCallback((panelId) => {
    setOpenPanel((prev) => (prev === panelId ? null : panelId));
  }, []);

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

    // Trigger a smooth 750ms "GO!" flash whenever countdown -> live!
    if (prevRoomStatusRef.current === 'countdown' && room.status === 'live') {
      setShowGoFlash(true);
      if (soundRef.current) playBidSound(true);
      if (goFlashTimerRef.current) clearTimeout(goFlashTimerRef.current);
      goFlashTimerRef.current = setTimeout(() => setShowGoFlash(false), 750);
    }
    prevRoomStatusRef.current = room.status;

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
          className="w-full max-w-md rounded-3xl border border-[#fb923c]/30 bg-[#0b1221]/90 p-7 shadow-2xl backdrop-blur-xl"
        >
          <span className="text-[10px] font-bold uppercase tracking-[0.2em] text-[#fdba74]">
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
            className="mt-5 w-full rounded-xl border border-[#94b3e0]/25 bg-[#060a14] px-4 py-3 text-sm text-white focus:border-[#fb923c] focus:outline-none"
          />
          <button
            type="submit"
            className="btn-sheen mt-4 w-full rounded-xl bg-gradient-to-r from-[#fb923c] via-[#f97316] to-[#dc2626] py-3 text-sm font-extrabold uppercase tracking-[0.1em] text-[#fff7ed]"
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
        <div className="h-9 w-9 animate-spin rounded-full border-2 border-[#94b3e0]/20 border-t-[#fb923c]" />
        <p className="text-sm font-medium text-[#cbd5e1]">
          {wsStatus === 'closed'
            ? `Could not connect to room ${roomCode}. Check the room code or backend server.`
            : `Connecting to Auction Room ${roomCode}...`}
        </p>
        <button
          type="button"
          onClick={() => navigate('/dashboard')}
          className="mt-2 text-xs text-[#fdba74] hover:underline"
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
  const activeSpeakers = (room.voicePeers || [])
    .filter((vp) => !vp.muted && voice.speakingIds?.has(vp.id))
    .map((vp) => {
      const p = room.participants.find((x) => x.id === vp.id);
      const t = p ? room.teams.find((tm) => tm.id === p.teamId) : null;
      return {
        id: vp.id,
        name: vp.id === selfId ? 'You' : (p?.name || 'Guest'),
        teamCode: t?.code || '',
        level: voice.audioLevels?.[vp.id] || 0.5,
      };
    });
  const unsoldOrPassedCount = room.players.filter(
    (p) => p.status === 'unsold' || p.status === 'passed'
  ).length;
  const upcomingCount = room.players.filter((p) => p.status === 'upcoming').length;
  const totalSoldCount = room.players.filter((p) => p.status === 'sold').length;
  const activeSetUpcomingCount = room.players.filter(
    (p) => p.setId === room.currentSetId && p.status === 'upcoming'
  ).length;

  return (
    <div className="arena-grid flex-1 px-3 py-3 sm:px-5 sm:py-3.5">
      <div className="mx-auto max-w-[1440px] space-y-3">
        {/* Slim Top Live Room Control Strip */}
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-white/[0.1] bg-[#0b101d]/88 px-3.5 py-2 backdrop-blur-xl">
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
                  : 'border-[#fb923c]/40 bg-[#fb923c]/12 text-[#fff7ed] hover:bg-[#fb923c]/22'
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
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#94b3e0]/20 bg-[#060a14] px-2.5 py-1 text-[11px] font-semibold text-[#e2e8f0] transition hover:border-[#fb923c]/45 hover:text-[#fff7ed]"
            >
              <span>✏️</span>
              <span className="max-w-[110px] truncate">{joinedName}</span>
            </button>

            {isAdmin && (
              <span className="inline-flex items-center gap-1.5 rounded-lg border border-amber-400/50 bg-gradient-to-r from-amber-500/20 via-[#fb923c]/20 to-red-500/15 px-2.5 py-1 text-[10px] font-black uppercase tracking-[0.16em] text-amber-200 shadow-[0_0_18px_-6px_rgba(251,146,60,0.65)]">
                <Icon name="crown" />
                Host Admin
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
                  ? 'border-[#fb923c]/55 bg-[#fb923c]/20 text-[#fff7ed]'
                  : 'border-[#94b3e0]/20 bg-[#060a14] text-[#cbd5e1] hover:border-[#fb923c]/40 hover:text-white'
              }`}
            >
              Teams ({room.teams.length})
            </button>

            <button
              type="button"
              onClick={() => togglePanel('sets')}
              className={`rounded-lg border px-3 py-1.5 text-xs font-bold transition ${
                openPanel === 'sets'
                  ? 'border-[#fb923c]/55 bg-[#fb923c]/20 text-[#fff7ed]'
                  : 'border-[#94b3e0]/20 bg-[#060a14] text-[#cbd5e1] hover:border-[#fb923c]/40 hover:text-white'
              }`}
            >
              📋 Sets
            </button>

            <button
              type="button"
              onClick={() => togglePanel('voice')}
              className={`rounded-lg border px-3 py-1.5 text-xs font-bold transition ${
                openPanel === 'voice'
                  ? 'border-[#fb923c]/55 bg-[#fb923c]/20 text-[#fff7ed]'
                  : 'border-[#94b3e0]/20 bg-[#060a14] text-[#cbd5e1] hover:border-[#fb923c]/40 hover:text-white'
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

            {/* Quick Voice Mute/Leave + Live Speaking Chip when connected */}
            {voice.joined && (
              <>
                {activeSpeakers.length > 0 && (
                  <span className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-400/55 bg-emerald-500/18 px-2.5 py-1.5 text-[11px] font-bold text-emerald-200 shadow-[0_0_16px_-6px_rgba(16,185,129,0.7)]">
                    <SpeakingBars active level={activeSpeakers[0].level} />
                    <span className="max-w-[96px] truncate">{activeSpeakers[0].name}</span>
                  </span>
                )}
                <button
                  type="button"
                  onClick={voice.toggleMute}
                  title={voice.muted ? 'Unmute your microphone' : 'Mute your microphone'}
                  className={`inline-flex items-center gap-1 rounded-lg border px-3 py-1.5 text-xs font-bold transition ${
                    voice.muted
                      ? 'border-rose-400/50 bg-rose-500/20 text-rose-200 hover:bg-rose-500/30'
                      : voice.speakingIds?.has(selfId)
                      ? 'border-emerald-300 bg-emerald-500/30 text-white shadow-[0_0_16px_-4px_rgba(52,211,153,0.85)]'
                      : 'border-emerald-400/40 bg-emerald-500/15 text-emerald-200 hover:bg-emerald-500/25'
                  }`}
                >
                  {voice.muted ? '🔇 Muted' : '🎙 Mic On'}
                </button>
                <button
                  type="button"
                  onClick={voice.leaveVoice}
                  className="rounded-lg border border-[#94b3e0]/20 bg-[#060a14] px-2.5 py-1.5 text-xs font-semibold text-[#cbd5e1] hover:border-rose-400/40 hover:bg-rose-500/15 hover:text-rose-200"
                >
                  Leave
                </button>
              </>
            )}

            <button
              type="button"
              onClick={() => setSoundOn((s) => !s)}
              title={
                soundOn
                  ? 'Mute auction sounds & host voice (Voice Chat stays ON)'
                  : 'Unmute auction sounds & host voice (Voice Chat stays ON)'
              }
              aria-label={soundOn ? 'Mute auction sounds only' : 'Unmute auction sounds only'}
              className={`rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition ${
                soundOn
                  ? 'border-[#94b3e0]/20 bg-[#060a14] text-[#cbd5e1] hover:border-orange-400/40'
                  : 'border-rose-400/40 bg-rose-500/15 text-rose-200'
              }`}
            >
              {soundOn ? '🔊' : '🔇'}
            </button>

            <button
              type="button"
              onClick={() => setShowRoomInfo(true)}
              title="Room info & switch device link"
              className="inline-flex items-center gap-1.5 rounded-lg border border-orange-400/35 bg-orange-500/12 px-2.5 py-1.5 text-xs font-bold text-orange-200 transition hover:bg-orange-500/22 hover:text-white"
            >
              <span>Room Info</span>
            </button>

            <button
              type="button"
              onClick={() => setShowRulesModal(true)}
              aria-label="Game rules and auction info"
              title="Game rules & player counts"
              className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#94b3e0]/25 bg-[#060a14] font-serif text-sm font-black italic text-orange-200 transition hover:border-orange-400/55 hover:bg-orange-500/15 hover:text-white"
            >
              i
            </button>

            <button
              type="button"
              onClick={() => setShowSquads(true)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#fb923c]/35 bg-[#111b30] px-3.5 py-1.5 text-xs font-bold text-[#fff7ed] transition hover:border-[#fb923c]/60 hover:bg-[#182644]"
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
                ? 'border-[#fb923c]/45 bg-[#fb923c]/15 text-[#fff7ed]'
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

        {/* Autoplay blocked unlock prompt (Chrome/Safari/mobile) */}
        {voice.joined && voice.autoplayBlocked && (
          <button
            type="button"
            onClick={voice.unlockAudio}
            className="flex w-full items-center justify-center gap-2 rounded-xl border border-amber-400/50 bg-amber-500/15 px-4 py-2.5 text-xs font-extrabold text-amber-100 shadow-lg transition hover:bg-amber-500/25"
          >
            <span>🔊</span>
            <span>Browser paused incoming voice — tap here to hear everyone live!</span>
          </button>
        )}

        {/* Inline Paused / Offline Player Ready-Gate Banner (never covers player face or chat button!) */}
        {room.status === 'paused' && (
          <div className="overflow-hidden rounded-2xl border border-amber-400/50 bg-gradient-to-r from-[#1a1508]/95 via-[#0d1629]/95 to-[#0a1222]/95 p-4 shadow-[0_14px_40px_-14px_rgba(249,115,22,0.35)] backdrop-blur-xl">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="text-[11px] font-extrabold uppercase tracking-[0.22em] text-amber-300">
                  {room.pauseReason === 'offline' ? '⚠️ Player Offline — Bidding Paused' : '⏸ Auction Paused'}
                </div>
                <div className="mt-0.5 text-sm font-bold text-white">
                  {room.pauseReason === 'offline'
                    ? 'Waiting for all teams to reconnect and mark Ready.'
                    : 'Auction is paused. Mark Ready when you are set to continue.'}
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
                          : 'btn-sheen bg-gradient-to-r from-[#fed7aa] to-[#f59e0b] text-[#070b12]'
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
                    className="rounded-xl border border-orange-400/45 bg-orange-500/18 px-4 py-2 text-xs font-extrabold uppercase tracking-wider text-orange-200 transition hover:bg-orange-500/28"
                  >
                    Resume Auction →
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
              <div className="relative overflow-hidden rounded-3xl border border-[#fb923c]/28 bg-gradient-to-br from-[#0e1930]/95 via-[#091122]/95 to-[#060a14]/98 p-6 shadow-[0_24px_80px_-20px_rgba(0,0,0,0.85)] backdrop-blur-xl sm:p-7">
                {/* Subtle ambient top corner glows */}
                <div className="pointer-events-none absolute -left-20 -top-20 h-60 w-60 rounded-full bg-[#fb923c]/10 blur-[90px]" />
                <div className="pointer-events-none absolute -right-20 -top-16 h-56 w-56 rounded-full bg-orange-500/10 blur-[90px]" />

                <div className="relative flex flex-wrap items-center justify-between gap-4">
                  <div>
                    <div className="inline-flex items-center gap-2 rounded-full border border-[#fb923c]/30 bg-[#fb923c]/10 px-3 py-0.5 text-[10px] font-bold uppercase tracking-[0.22em] text-[#fff7ed]">
                      <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-400" />
                      IPL Draft Lobby • {participatingTeams.length}/10 Claimed
                    </div>
                    <h2 className="mt-2 font-display text-3xl font-extrabold uppercase tracking-wide text-white sm:text-4xl">
                      Choose Your Franchise
                    </h2>
                    <p className="mt-1 text-sm text-[#a6bad4]">
                      Min <strong className="text-[#fff7ed]">2 teams</strong>, max <strong className="text-[#fff7ed]">10 teams</strong> to begin •{' '}
                      <button
                        type="button"
                        onClick={copyInvite}
                        className="font-bold text-[#fff7ed] underline decoration-[#fb923c]/60 underline-offset-4 hover:text-white"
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
                      className="btn-sheen rounded-xl bg-gradient-to-r from-[#fb923c] via-[#f97316] to-[#dc2626] px-6 py-3.5 text-sm font-extrabold uppercase tracking-wider text-[#fff7ed] shadow-[0_12px_32px_-8px_rgba(249,115,22,0.5)] transition hover:scale-[1.02] disabled:cursor-not-allowed disabled:opacity-45"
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
                    <span className="font-bold uppercase tracking-wider text-[#fdba74]">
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
                    <span className="rounded-lg border border-[#94b3e0]/15 bg-[#111b30] px-2.5 py-1 font-semibold text-[#fdba74]">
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
                        className="rounded-lg border border-[#94b3e0]/20 bg-[#0b1221] px-2 py-1 text-xs font-semibold text-white focus:border-[#fb923c] focus:outline-none"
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
                              ? 'border-[#fb923c] bg-[#fb923c]/20 text-[#fff7ed]'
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
                        className="rounded-lg border border-[#94b3e0]/20 bg-[#0b1221] px-2 py-1 text-xs font-semibold text-white focus:border-[#fb923c] focus:outline-none"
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
                        className="rounded-lg border border-[#94b3e0]/20 bg-[#0b1221] px-2 py-1 text-xs font-semibold text-white focus:border-[#fb923c] focus:outline-none"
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
                    const teamColor = t.color || '#fb923c';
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
                            : 'border-white/[0.14] bg-gradient-to-b from-[#0b1529]/95 to-[#060b16]/95 hover:-translate-y-1.5 hover:border-[#fb923c]/40 hover:shadow-[0_22px_48px_-14px_rgba(0,0,0,0.85)]'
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
                              className="inline-flex w-full items-center justify-center rounded-xl px-2 py-2 text-[11px] font-black uppercase tracking-wider text-[#fff7ed] shadow-md"
                              style={{ backgroundColor: teamColor }}
                            >
                              ✓ Your Team
                            </span>
                          ) : takenByOther ? (
                            <span className="inline-flex w-full items-center justify-center truncate rounded-xl border border-white/10 bg-white/[0.04] px-2 py-2 text-[11px] font-semibold text-slate-300">
                              {t.ownerName}
                            </span>
                          ) : (
                            <span className="inline-flex w-full items-center justify-center rounded-xl border border-white/15 bg-white/[0.06] px-2 py-2 text-[11px] font-extrabold uppercase tracking-wider text-slate-100 transition group-hover:border-[#fb923c]/60 group-hover:bg-[#fb923c]/18 group-hover:text-[#fff7ed]">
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
                    const vp = voicePeerMap.get(p.id);
                    const inVoice = Boolean(vp);
                    const isSpeaking = inVoice && !vp.muted && voice.speakingIds?.has(p.id);
                    return (
                      <div
                        key={p.id}
                        className={`inline-flex items-center gap-2 rounded-xl border px-3 py-2 text-xs transition ${
                          isSpeaking
                            ? 'border-emerald-400/80 bg-emerald-500/15 ring-2 ring-emerald-400/40 shadow-[0_0_16px_-6px_rgba(16,185,129,0.75)]'
                            : 'border-[#94b3e0]/15 bg-[#060a14]/80'
                        }`}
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
                          isSpeaking ? (
                            <SpeakingBars active level={voice.audioLevels?.[p.id] || 0.5} />
                          ) : vp.muted ? (
                            <span title="Muted in Voice Chat" className="rounded bg-rose-500/20 px-1 py-0.5 text-[10px] text-rose-300">
                              🔇
                            </span>
                          ) : (
                            <span title="In Voice Chat (Unmuted)" className="text-emerald-300">
                              🎙
                            </span>
                          )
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
          /* ================== LIVE / PAUSED AUCTION VIEW (Left Participating Teams Rail + Broadcast Stage!) ================== */
          <div className="grid gap-4 lg:grid-cols-12 lg:items-start">
            {/* LEFT RAIL: ONLY Participating / Claimed Teams — tap any team to view squad grouped by role */}
            <aside className="order-2 rounded-2xl border border-[#94b3e0]/15 bg-[#0b1221]/85 p-3 lg:order-1 lg:col-span-3 lg:sticky lg:top-20">
              <div className="mb-2.5 flex items-center justify-between px-1">
                <div>
                  <h3 className="text-[11px] font-extrabold uppercase tracking-[0.18em] text-[#fdba74]">
                    Teams ({participatingTeams.length})
                  </h3>
                  <p className="text-[10px] text-[#7f97b8]">Tap team for roster</p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowSquads(true)}
                  className="rounded-lg border border-[#fb923c]/25 bg-[#fb923c]/10 px-2 py-1 text-[10px] font-bold text-[#fdba74] hover:bg-[#fb923c]/20"
                >
                  All
                </button>
              </div>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-1">
                {participatingTeams.map((t) => {
                  const remaining = t.initialPurse - t.spentAmount;
                  const needs = getTeamNeeds(t, room.config);
                  const isLead = activeLot?.highestTeamId === t.id;
                  const isMine = t.ownerId === selfId;
                  const vp = t.ownerId ? voicePeerMap.get(t.ownerId) : null;
                  const inVoice = Boolean(vp);
                  const isSpeaking = inVoice && !vp.muted && voice.speakingIds?.has(t.ownerId);
                  return (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => setRosterModalTeamId(t.id)}
                      className={`group flex w-full items-center justify-between gap-2 rounded-xl border px-2.5 py-2 text-left transition ${
                        isSpeaking
                          ? 'border-emerald-400 bg-emerald-500/15 ring-2 ring-emerald-400/50 shadow-[0_0_24px_-6px_rgba(16,185,129,0.75)]'
                          : isLead
                          ? 'border-[#fb923c]/80 bg-[#fb923c]/18 shadow-[0_0_20px_-8px_rgba(249,115,22,0.55)]'
                          : isMine
                          ? 'border-[#fb923c]/40 bg-[#111b30]/90 hover:border-[#fb923c]/70'
                          : 'border-[#94b3e0]/15 bg-[#060a14]/80 hover:border-[#fb923c]/45 hover:bg-[#111b30]/75'
                      }`}
                    >
                      <div className="flex min-w-0 items-center gap-2">
                        <div className="relative shrink-0">
                          <TeamLogo team={t} size="sm" />
                          {inVoice && (
                            <span
                              title={isSpeaking ? 'Speaking' : vp.muted ? 'Muted' : 'Mic On'}
                              className={`absolute -bottom-1 -right-1 flex h-4 w-4 items-center justify-center rounded-full border border-[#060a14] text-[9px] shadow ${
                                isSpeaking
                                  ? 'bg-emerald-400 text-[#04110b] animate-pulse'
                                  : vp.muted
                                  ? 'bg-rose-500 text-white'
                                  : 'bg-emerald-600 text-white'
                              }`}
                            >
                              {vp.muted ? '🔇' : '🎙'}
                            </span>
                          )}
                        </div>
                        <div className="min-w-0">
                          <div className="flex items-center gap-1">
                            <span className="truncate font-display text-xs font-extrabold text-white">
                              {t.code}
                            </span>
                            {isLead && (
                              <span className="shrink-0 rounded bg-[#fb923c]/30 px-1 py-0.5 text-[8px] font-black uppercase text-[#fff7ed]">
                                #1
                              </span>
                            )}
                            {isSpeaking && (
                              <SpeakingBars
                                active
                                level={voice.audioLevels?.[t.ownerId] || 0.6}
                                className="shrink-0"
                              />
                            )}
                          </div>
                          <div className="truncate text-[10px] text-[#9fb2cc]">
                            {t.ownerName}
                          </div>
                          <div className="mt-0.5 font-mono text-[11px] font-extrabold text-[#fdba74] tabular-nums">
                            {formatInr(remaining)}
                          </div>
                        </div>
                      </div>
                      <div className="shrink-0 text-right">
                        <div className="rounded-md bg-[#111b30] px-1.5 py-0.5 font-mono text-[10px] font-bold text-white">
                          {needs.squadCount}/{room.config.maxSquadSize}
                        </div>
                        <div className="mt-0.5 text-[9px] text-[#8da3c4]">
                          IN {needs.indianCount} • OS {needs.overseasCount}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </aside>

            {/* MAIN BIDDING ARENA */}
            <div className="order-1 space-y-4 lg:order-2 lg:col-span-9">
              {/* Active Player Spotlight Card — Crisp Broadcast Hero fitting 100% ABOVE the fold! */}
              <div
                className={`relative overflow-hidden rounded-3xl border bg-gradient-to-br from-[#10182b] via-[#0b1120] to-[#070a13] p-4 shadow-[0_26px_70px_-24px_rgba(0,0,0,0.92)] transition-colors duration-300 sm:p-5 ${
                  isAdmin ? 'ring-1 ring-amber-400/25' : ''
                }`}
                style={{
                  borderColor: highestTeam
                    ? `${highestTeam.color}78`
                    : isAdmin
                    ? 'rgba(251,191,36,0.42)'
                    : 'rgba(251,146,60,0.34)',
                  boxShadow: highestTeam
                    ? `0 24px 64px -22px ${highestTeam.color}42`
                    : isAdmin
                    ? '0 26px 70px -22px rgba(245,158,11,0.28)'
                    : '0 24px 64px -22px rgba(249,115,22,0.18)',
                }}
              >
                {/* Gilded-Ember Broadcast Director Top Accent Bar (Admin only!) */}
                {isAdmin && (
                  <div className="pointer-events-none absolute inset-x-0 top-0 h-[3px] bg-gradient-to-r from-transparent via-amber-400 to-transparent opacity-90" />
                )}
                {/* Ambient spotlight halos */}
                <div
                  className="pointer-events-none absolute -left-24 -top-24 h-64 w-64 rounded-full opacity-18 blur-[100px] transition-colors duration-500"
                  style={{ backgroundColor: highestTeam?.color || '#f97316' }}
                />
                <div className="pointer-events-none absolute -bottom-24 -right-20 h-60 w-60 rounded-full bg-red-600/10 blur-[100px]" />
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
                    <div className="text-xs font-bold uppercase tracking-[0.22em] text-[#fdba74]">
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
                        className="rounded-xl bg-gradient-to-r from-[#fb923c] via-[#f97316] to-[#dc2626] px-6 py-3 text-sm font-extrabold uppercase tracking-wider text-[#fff7ed]"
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
                        <span className="rounded-full border border-[#fb923c]/35 bg-[#fb923c]/12 px-3 py-1 text-[10px] font-bold uppercase tracking-[0.18em] text-[#fdba74]">
                          {currentSet?.name} • Round {room.round}
                        </span>
                        {room.status === 'paused' && (
                          <span className="rounded-full border border-amber-400/50 bg-amber-500/15 px-3 py-1 text-[10px] font-bold uppercase tracking-wider text-amber-200">
                            Paused
                          </span>
                        )}
                        {isAdmin && (
                          <div className="inline-flex items-center gap-1.5 rounded-full border border-amber-400/30 bg-[#060a14]/75 p-0.5 pl-2.5 shadow-inner backdrop-blur-sm">
                            <span className="inline-flex items-center gap-1 text-[9px] font-black uppercase tracking-[0.18em] text-amber-300">
                              <Icon name="crown" />
                              Host
                            </span>
                            <button
                              type="button"
                              onClick={() => sendWs({ type: 'admin:pass_player' })}
                              className="inline-flex items-center gap-1 rounded-full border border-white/15 bg-gradient-to-b from-[#1a2640] to-[#0f172a] px-2.5 py-1 text-[10px] font-bold text-[#f1f5f9] shadow-sm transition hover:-translate-y-[1px] hover:border-amber-400/50 hover:text-white active:scale-95"
                            >
                              <Icon name="skip" />
                              Skip Player
                            </button>
                            <button
                              type="button"
                              onClick={() => sendWs({ type: 'admin:pass_set', setId: room.currentSetId })}
                              className="inline-flex items-center gap-1 rounded-full border border-[#fb923c]/45 bg-gradient-to-b from-[#fb923c]/25 to-[#dc2626]/20 px-2.5 py-1 text-[10px] font-bold text-[#fff7ed] shadow-sm transition hover:-translate-y-[1px] hover:from-[#fb923c]/35 hover:to-[#dc2626]/30 active:scale-95"
                            >
                              <Icon name="fastforward" />
                              Skip Set
                            </button>
                          </div>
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
                              : 'border-[#fb923c]/40 bg-[#fb923c]/10 text-[#fff7ed]'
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
                            : 'bg-gradient-to-r from-[#fb923c] via-[#f97316] to-[#dc2626]'
                        }`}
                        style={{ width: `${timerPct}%` }}
                      />
                    </div>

                    {/* Player Details — Player Portrait Left | Inline Auctioneer + Speech Bubble ABOVE Name Right! */}
                    <div className="relative mt-4 flex flex-col gap-5 sm:flex-row sm:items-stretch sm:gap-6">
                      <div className="relative mx-auto h-64 w-52 shrink-0 overflow-hidden rounded-2xl border-2 border-orange-400/55 bg-[#060912] shadow-[0_22px_54px_-12px_rgba(249,115,22,0.28)] sm:mx-0 sm:h-auto sm:min-h-[256px] sm:w-52 lg:w-56">
                        <PlayerPhoto
                          player={activePlayer}
                          badgeSize="lg"
                          className="h-full w-full object-cover object-top"
                        />
                        <div className="pointer-events-none absolute inset-x-0 bottom-0 h-14 bg-gradient-to-t from-[#060912]/90 to-transparent" />
                        <span
                          className={`absolute left-2.5 top-2.5 rounded-md px-2 py-0.5 text-[10px] font-black uppercase tracking-wider shadow-lg ${
                            activePlayer.overseas
                              ? 'bg-indigo-600/95 text-white'
                              : 'bg-orange-400 text-[#fff7ed]'
                          }`}
                        >
                          {activePlayer.overseas ? 'OS' : 'IN'}
                        </span>
                      </div>

                      <div className="flex min-w-0 flex-1 flex-col justify-between gap-3.5 text-center sm:text-left">
                        {/* Inline Auctioneer Portrait + Crisp White Pointed Speech Bubble (exact reference placement!) */}
                        <LiveAuctioneer
                          activePlayer={activePlayer}
                          activeLot={activeLot}
                          highestTeam={highestTeam}
                          minNextBid={minNextBid}
                          timeLeftSec={timeLeftSec}
                          lastResult={room.lastResult}
                          soundOn={soundOn}
                        />

                        {/* Player Name + Role on Left | Base Price Badge on Right */}
                        <div className="flex flex-col items-center justify-between gap-3 sm:flex-row sm:items-center">
                          <div className="min-w-0">
                            <h2 className="font-display text-3xl font-black tracking-tight text-[#fff7ed] sm:text-4xl lg:text-[46px] lg:leading-none">
                              {activePlayer.name}
                            </h2>
                            <div className="mt-1 flex flex-wrap items-center justify-center gap-2 text-xs font-semibold text-orange-200/90 sm:justify-start">
                              <span>{activePlayer.country}</span>
                              <span className="h-1 w-1 rounded-full bg-orange-400/70" />
                              <span>{PLAYER_ROLE_LABELS[activePlayer.role] || activePlayer.role}</span>
                            </div>
                            <PlayerProfilePills
                              player={activePlayer}
                              size="sm"
                              className="mt-2 justify-center sm:justify-start"
                            />
                          </div>

                          <div className="shrink-0 rounded-2xl border border-orange-300/40 bg-gradient-to-br from-[#fb923c] to-[#ea580c] px-4 py-2.5 text-center shadow-[0_12px_28px_-10px_rgba(249,115,22,0.65)]">
                            <div className="text-[10px] font-bold uppercase tracking-[0.16em] text-orange-100/90">
                              Base Price
                            </div>
                            <div className="font-display text-2xl font-black leading-none text-[#fff7ed]">
                              {formatInr(activeLot.basePrice)}
                            </div>
                          </div>
                        </div>

                        {/* Real IPL Career Stats Strip */}
                        {activePlayer.stats && activePlayer.stats.matches > 0 && (
                          <div>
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

                    {/* Current Highest Bid Box — Crisp Compact Broadcast Scoreboard */}
                    <div
                      key={flashKey}
                      className={`relative mt-4 flex flex-col items-center justify-between gap-3 rounded-2xl border bg-gradient-to-r from-[#060912]/95 via-[#10182b]/92 to-[#060912]/95 px-5 py-3.5 shadow-xl sm:flex-row ${
                        flashKey > 0 ? 'animate-bid-flash' : ''
                      }`}
                      style={{
                        borderColor: highestTeam ? `${highestTeam.color}70` : 'rgba(251,146,60,0.3)',
                      }}
                    >
                      <div className="text-center sm:text-left">
                        <div className="text-[10px] font-extrabold uppercase tracking-[0.2em] text-slate-400">
                          {highestTeam ? 'Priority #1 Highest Bid' : 'Waiting for Opening Bid'}
                        </div>
                        <div className="text-champagne mt-0.5 font-display text-4xl font-black leading-none tabular-nums sm:text-5xl">
                          {formatInr(activeLot.currentBid || activeLot.basePrice)}
                        </div>
                      </div>

                      <div className="text-center sm:text-right">
                        <div className="text-[10px] font-extrabold uppercase tracking-[0.2em] text-slate-400">
                          Holding Hammer
                        </div>
                        {highestTeam ? (
                          <div
                            className="mt-1 inline-flex items-center gap-2.5 rounded-xl border bg-[#0d1424] px-3 py-1.5 shadow-lg"
                            style={{ borderColor: `${highestTeam.color}66` }}
                          >
                            <TeamLogo team={highestTeam} size="sm" />
                            <div className="text-left">
                              <div className="font-display text-base font-extrabold leading-tight text-white">
                                {highestTeam.code}
                              </div>
                              <div className="text-[11px] text-slate-300">
                                {activeLot.highestBidderName}
                              </div>
                            </div>
                          </div>
                        ) : (
                          <div className="mt-1 text-sm font-semibold text-slate-400">
                            First bidder gets priority!
                          </div>
                        )}
                      </div>
                    </div>

                    {/* Bidder Controls */}
                    <div className="mt-3.5 flex flex-wrap items-center justify-between gap-2.5">
                      {myTeam ? (
                        <div className="flex flex-wrap items-center gap-2.5">
                          <button
                            type="button"
                            disabled={!canBid(minNextBid)}
                            onClick={() =>
                              sendWs({
                                type: 'bid:submit',
                                amount: minNextBid,
                                clientClickAtMs: Date.now(),
                              })
                            }
                            className="btn-sheen rounded-xl bg-gradient-to-r from-[#fb923c] via-[#f97316] to-[#dc2626] px-6 py-3.5 text-sm font-extrabold uppercase tracking-[0.08em] text-[#fff7ed] shadow-lg transition hover:scale-[1.02] active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-40"
                          >
                            {activeLot.highestTeamId === myTeam.id
                              ? `You Lead (${myTeam.code})`
                              : `BID ${formatInr(minNextBid)}`}
                          </button>
                          <button
                            type="button"
                            disabled={!canBid(jump50Amount)}
                            onClick={() =>
                              sendWs({
                                type: 'bid:submit',
                                amount: jump50Amount,
                                clientClickAtMs: Date.now(),
                              })
                            }
                            className="rounded-xl border border-[#fb923c]/40 bg-[#fb923c]/10 px-4 py-3.5 text-xs font-bold uppercase text-[#fdba74] transition hover:bg-[#fb923c]/20 disabled:opacity-35"
                          >
                            +₹50 L
                          </button>
                          <button
                            type="button"
                            disabled={!canBid(jump1CrAmount)}
                            onClick={() =>
                              sendWs({
                                type: 'bid:submit',
                                amount: jump1CrAmount,
                                clientClickAtMs: Date.now(),
                              })
                            }
                            className="rounded-xl border border-[#94b3e0]/25 bg-[#111b30] px-4 py-3.5 text-xs font-bold uppercase text-white transition hover:border-[#fb923c]/50 disabled:opacity-35"
                          >
                            +₹1 Cr
                          </button>
                        </div>
                      ) : (
                        <div className="text-sm text-[#fdba74]">
                          Claim one of the 10 teams in the Teams tab to bid!
                        </div>
                      )}

                      {myTeam && myTeamNeeds && (
                        <div className="text-right">
                          <div className="text-[10px] font-semibold uppercase tracking-wider text-[#8da3c4]">
                            {myTeam.code} • {myTeamNeeds.squadCount}/{room.config.minSquadSize}–{room.config.maxSquadSize}
                          </div>
                          <div className="font-mono text-base font-extrabold text-[#fdba74]">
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
                            className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#94b3e0]/15 bg-[#060a14]/75 text-base transition hover:-translate-y-0.5 hover:scale-110 hover:border-[#fb923c]/45 hover:bg-[#111b30] active:scale-95"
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
                ) : room.lastResult?.type === 'unsold' || room.lastResult?.type === 'passed' ? (
                  /* Dramatic Red UNSOLD / PASSED Stamp Animation */
                  (() => {
                    const resPlayer = room.players.find((p) => p.id === room.lastResult.playerId);
                    const isPassed = room.lastResult.type === 'passed';
                    return (
                      <div
                        className="anim-sold-burst relative overflow-hidden rounded-2xl border-2 border-rose-500/70 p-6 text-center sm:p-8"
                        style={{
                          background:
                            'radial-gradient(ellipse 80% 65% at 50% 25%, rgba(225,29,72,0.32), rgba(9,11,18,0.96) 72%)',
                          boxShadow: '0 0 65px -14px rgba(225,29,72,0.75)',
                        }}
                      >
                        <span
                          className="pointer-events-none absolute left-1/2 top-1/2 h-48 w-48 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-rose-500/50"
                          style={{ animation: 'cdRingPulse 1.3s ease-out infinite' }}
                        />

                        <div className="relative z-10 flex flex-col items-center">
                          <span className="inline-flex items-center gap-2 rounded-full border border-rose-400/60 bg-rose-500/20 px-4 py-1 text-[11px] font-black uppercase tracking-[0.26em] text-rose-200">
                            {isPassed ? 'SKIPPED • PASSED' : 'NO BIDS • UNSOLD'}
                          </span>

                          <div className="relative mt-5 h-32 w-28 overflow-hidden rounded-2xl border-2 border-rose-500/70 bg-[#0b0d14] shadow-2xl sm:h-36 sm:w-32">
                            <PlayerPhoto
                              player={resPlayer || { name: room.lastResult.playerName }}
                              badgeSize="lg"
                              className="h-full w-full object-cover object-top grayscale brightness-75 contrast-110"
                            />
                            <div className="pointer-events-none absolute inset-0 bg-rose-600/25" />
                            {/* Slanted rubber-stamp slam */}
                            <div className="animate-gavel-stamp pointer-events-none absolute inset-x-0 top-1/2 -translate-y-1/2 border-y-2 border-rose-300 bg-rose-600/90 py-1 font-display text-lg font-black uppercase tracking-[0.2em] text-white shadow-lg">
                              {isPassed ? 'PASSED' : 'UNSOLD'}
                            </div>
                          </div>

                          <h2 className="mt-4 font-display text-3xl font-black tracking-tight text-white sm:text-4xl">
                            {room.lastResult.playerName}
                          </h2>
                          <p className="mt-1 text-sm font-semibold text-rose-300">
                            {isPassed
                              ? 'Moved to skipped pool for Unsold Round.'
                              : 'No team placed a bid — added to Unsold Round.'}
                          </p>

                          {nextInSec > 0 && (
                            <div className="mt-4 flex flex-col items-center gap-2">
                              <span className="inline-flex items-center gap-2 rounded-full border border-rose-400/35 bg-[#060a14]/80 px-4 py-1.5 text-xs font-bold text-rose-100">
                                <span className="h-2 w-2 animate-pulse rounded-full bg-rose-400" />
                                Next player automatically in {nextInSec}s…
                              </span>
                              <div className="h-1.5 w-48 overflow-hidden rounded-full bg-rose-500/20">
                                <div
                                  className="anim-progress h-full w-full bg-gradient-to-r from-rose-400 to-red-600"
                                  style={{ animationDuration: '4000ms' }}
                                />
                              </div>
                            </div>
                          )}

                          {isAdmin && (
                            <div className="mt-5 flex flex-wrap justify-center gap-2.5">
                              <button
                                type="button"
                                onClick={() => sendWs({ type: 'admin:next' })}
                                className="rounded-xl border border-white/20 bg-white/10 px-4 py-2 text-xs font-bold uppercase tracking-wider text-white transition hover:bg-white/20"
                              >
                                {upcomingCount > 0 ? 'Skip Wait →' : 'Finish Auction'}
                              </button>
                              {unsoldOrPassedCount > 0 && (
                                <button
                                  type="button"
                                  onClick={() => sendWs({ type: 'admin:open_unsold_round' })}
                                  className="rounded-xl border border-[#fb923c]/40 bg-[#fb923c]/15 px-4 py-2 text-xs font-bold text-[#fff7ed]"
                                >
                                  Unsold Round ({unsoldOrPassedCount})
                                </button>
                              )}
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })()
                ) : (
                  <div className="py-12 text-center">
                    <div className="text-xs font-bold uppercase tracking-[0.22em] text-[#fdba74]">
                      {room.lastResult?.type === 'set_passed'
                        ? `PASSED ${room.lastResult.setName.toUpperCase()}`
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
                        <div className="anim-progress h-full w-full bg-gradient-to-r from-[#f97316] to-[#dc2626]" />
                      </div>
                    )}
                    {isAdmin && (
                      <div className="mt-6 flex flex-wrap justify-center gap-3">
                        <button
                          type="button"
                          onClick={() => sendWs({ type: 'admin:next' })}
                          className="btn-sheen inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-[#fb923c] via-[#f97316] to-[#dc2626] px-6 py-3 text-sm font-extrabold uppercase tracking-wider text-[#fff7ed]"
                        >
                          <Icon name="play" />
                          {upcomingCount > 0 ? 'Open Next Now' : 'Finish Auction'}
                        </button>
                        {unsoldOrPassedCount > 0 && (
                          <button
                            type="button"
                            onClick={() => sendWs({ type: 'admin:open_unsold_round' })}
                            className="inline-flex items-center gap-2 rounded-xl border border-[#fb923c]/40 bg-[#fb923c]/12 px-5 py-3 text-sm font-bold text-[#fff7ed] hover:bg-[#fb923c]/20"
                          >
                            <Icon name="refresh" />
                            Unsold Interest Round ({unsoldOrPassedCount})
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => sendWs({ type: 'admin:start_lineup' })}
                          className="inline-flex items-center gap-2 rounded-xl border border-orange-400/40 bg-orange-500/15 px-5 py-3 text-sm font-bold text-orange-200 hover:bg-orange-500/25"
                        >
                          <Icon name="sparkles" />
                          Proceed to XI &amp; Subs →
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* Broadcast Director Admin Command Deck (Exclusive Luxury Look for Host Admin!) */}
              {isAdmin && room.status !== 'completed' && (
                <div className="relative overflow-hidden rounded-3xl border border-amber-400/35 bg-gradient-to-b from-[#111a2f]/98 via-[#0b1120]/98 to-[#070b15]/98 shadow-[0_24px_65px_-24px_rgba(245,158,11,0.32)] backdrop-blur-xl">
                  {/* Top gold-ember accent hairline */}
                  <div className="pointer-events-none absolute inset-x-0 top-0 h-[2px] bg-gradient-to-r from-transparent via-amber-400 to-transparent" />

                  {/* Header Bar with Live Telemetry Counters */}
                  <div className="flex flex-wrap items-center justify-between gap-2.5 border-b border-amber-400/15 bg-gradient-to-r from-[#090d19]/90 via-[#10182b]/90 to-[#090d19]/90 px-5 py-3">
                    <div className="flex items-center gap-2.5">
                      <span className="flex h-7 w-7 items-center justify-center rounded-xl border border-amber-400/45 bg-gradient-to-br from-amber-400/25 via-[#f97316]/20 to-red-600/20 text-amber-300 shadow-[0_0_16px_-4px_rgba(251,191,36,0.55)]">
                        <Icon name="crown" />
                      </span>
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="font-display text-xs font-black uppercase tracking-[0.2em] text-amber-200">
                            Auctioneer Command Deck
                          </span>
                          <span className="rounded-md border border-emerald-400/35 bg-emerald-500/15 px-1.5 py-0.5 text-[9px] font-black uppercase tracking-wider text-emerald-300">
                            Auto-Next 3s
                          </span>
                        </div>
                        <div className="text-[10px] font-medium text-[#8da3c4]">
                          Private host controls • Only visible to you
                        </div>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5 text-[10px] font-bold">
                      <span className="rounded-lg border border-emerald-400/25 bg-emerald-500/10 px-2.5 py-1 font-mono text-emerald-200 tabular-nums">
                        SOLD {totalSoldCount}
                      </span>
                      <span className="rounded-lg border border-amber-400/25 bg-amber-500/10 px-2.5 py-1 font-mono text-amber-200 tabular-nums">
                        UNSOLD {unsoldOrPassedCount}
                      </span>
                      <span className="rounded-lg border border-sky-400/25 bg-sky-500/10 px-2.5 py-1 font-mono text-sky-200 tabular-nums">
                        LEFT {upcomingCount}
                      </span>
                    </div>
                  </div>

                  {/* 3 Sculpted Control Pods */}
                  <div className="grid gap-3.5 p-4 lg:grid-cols-3">
                    {/* POD 1: Active Lot Controls */}
                    <div className="flex flex-col justify-between rounded-2xl border border-white/[0.08] bg-[#060a14]/70 p-3 shadow-inner">
                      <div className="mb-2.5 flex items-center gap-2">
                        <span className="h-2 w-2 rounded-full bg-gradient-to-r from-[#fb923c] to-[#dc2626] shadow-[0_0_8px_#f97316]" />
                        <span className="text-[10px] font-extrabold uppercase tracking-[0.18em] text-[#fdba74]">
                          Active Lot
                        </span>
                      </div>
                      <div className="grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          disabled={!activeLot}
                          onClick={() => sendWs({ type: 'admin:force_sold' })}
                          className="btn-sheen col-span-2 inline-flex items-center justify-center gap-2 rounded-xl border border-amber-300/50 bg-gradient-to-r from-[#f59e0b] via-[#f97316] to-[#dc2626] px-4 py-2.5 text-xs font-black uppercase tracking-[0.12em] text-white shadow-[0_10px_24px_-10px_rgba(249,115,22,0.75)] transition hover:-translate-y-[1px] hover:brightness-110 active:translate-y-0 active:scale-[0.98] disabled:translate-y-0 disabled:cursor-not-allowed disabled:opacity-30 disabled:shadow-none"
                        >
                          <Icon name="gavel" />
                          Hammer Down • Force Sold
                        </button>
                        <button
                          type="button"
                          disabled={!activeLot}
                          onClick={() => sendWs({ type: 'admin:pass_player' })}
                          className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-white/15 bg-gradient-to-b from-[#1a2640] to-[#0f172a] px-3 py-2.5 text-[11px] font-bold text-[#f1f5f9] shadow-sm transition hover:-translate-y-[1px] hover:border-amber-400/50 hover:text-white active:scale-[0.97] disabled:translate-y-0 disabled:cursor-not-allowed disabled:opacity-30"
                        >
                          <Icon name="skip" />
                          Skip Player
                        </button>
                        <button
                          type="button"
                          disabled={!activeLot || activeLot.bids.length === 0}
                          onClick={() => sendWs({ type: 'admin:undo_bid' })}
                          className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-amber-400/25 bg-gradient-to-b from-[#1c1a27] to-[#0e101c] px-3 py-2.5 text-[11px] font-bold text-amber-100 shadow-sm transition hover:-translate-y-[1px] hover:border-amber-400/55 hover:text-white active:scale-[0.97] disabled:translate-y-0 disabled:cursor-not-allowed disabled:opacity-30"
                        >
                          <Icon name="undo" />
                          Undo Bid
                        </button>
                      </div>
                    </div>

                    {/* POD 2: Flow Controls */}
                    <div className="flex flex-col justify-between rounded-2xl border border-white/[0.08] bg-[#060a14]/70 p-3 shadow-inner">
                      <div className="mb-2.5 flex items-center gap-2">
                        <span className="h-2 w-2 rounded-full bg-sky-400 shadow-[0_0_8px_#38bdf8]" />
                        <span className="text-[10px] font-extrabold uppercase tracking-[0.18em] text-sky-200">
                          Flow Control
                        </span>
                      </div>
                      <div className="grid grid-cols-2 gap-2">
                        {room.status === 'live' ? (
                          <button
                            type="button"
                            onClick={() => sendWs({ type: 'admin:pause' })}
                            className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-sky-400/35 bg-gradient-to-b from-sky-500/20 to-sky-900/20 px-3 py-2.5 text-[11px] font-extrabold uppercase tracking-wider text-sky-100 shadow-sm transition hover:-translate-y-[1px] hover:border-sky-300/60 hover:from-sky-500/30 active:scale-[0.97]"
                          >
                            <Icon name="pause" />
                            Pause
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => sendWs({ type: 'admin:resume' })}
                            className="btn-sheen inline-flex items-center justify-center gap-1.5 rounded-xl border border-emerald-300/50 bg-gradient-to-r from-emerald-500 to-teal-600 px-3 py-2.5 text-[11px] font-black uppercase tracking-wider text-white shadow-[0_8px_20px_-8px_rgba(16,185,129,0.75)] transition hover:-translate-y-[1px] hover:brightness-110 active:scale-[0.97]"
                          >
                            <Icon name="play" />
                            Resume
                          </button>
                        )}
                        <button
                          type="button"
                          disabled={Boolean(activeLot)}
                          onClick={() => sendWs({ type: 'admin:next' })}
                          className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-[#fb923c]/40 bg-gradient-to-b from-[#fb923c]/20 to-[#9a3412]/15 px-3 py-2.5 text-[11px] font-extrabold uppercase tracking-wider text-[#fff7ed] shadow-sm transition hover:-translate-y-[1px] hover:border-[#fb923c]/70 hover:from-[#fb923c]/30 active:scale-[0.97] disabled:translate-y-0 disabled:cursor-not-allowed disabled:opacity-30"
                        >
                          <Icon name="play" />
                          Next Now
                        </button>
                        <button
                          type="button"
                          onClick={() => sendWs({ type: 'admin:pass_set', setId: room.currentSetId })}
                          className="col-span-2 inline-flex items-center justify-center gap-2 rounded-xl border border-amber-400/30 bg-gradient-to-b from-[#172036] to-[#0c1222] px-3 py-2.5 text-[11px] font-bold text-amber-200 shadow-sm transition hover:-translate-y-[1px] hover:border-amber-400/60 hover:text-white active:scale-[0.98]"
                        >
                          <Icon name="fastforward" />
                          <span>Skip {currentSet?.shortName} Set</span>
                          <span className="rounded-md bg-amber-400/15 px-1.5 py-0.5 font-mono text-[10px] text-amber-300">
                            {activeSetUpcomingCount} left
                          </span>
                        </button>
                      </div>
                    </div>

                    {/* POD 3: Session & Finish */}
                    <div className="flex flex-col justify-between rounded-2xl border border-white/[0.08] bg-[#060a14]/70 p-3 shadow-inner">
                      <div className="mb-2.5 flex items-center gap-2">
                        <span className="h-2 w-2 rounded-full bg-emerald-400 shadow-[0_0_8px_#34d399]" />
                        <span className="text-[10px] font-extrabold uppercase tracking-[0.18em] text-emerald-200">
                          Session &amp; Wrap-Up
                        </span>
                      </div>
                      <div className="grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          disabled={Boolean(activeLot) || unsoldOrPassedCount === 0}
                          onClick={() => sendWs({ type: 'admin:open_unsold_round' })}
                          title="All teams pick ≥7 interested unsold players & click Ready"
                          className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-[#fb923c]/35 bg-gradient-to-b from-[#fb923c]/18 to-[#0f172a] px-2.5 py-2.5 text-[11px] font-bold text-[#fff7ed] shadow-sm transition hover:-translate-y-[1px] hover:border-[#fb923c]/65 active:scale-[0.97] disabled:translate-y-0 disabled:cursor-not-allowed disabled:opacity-30"
                        >
                          <Icon name="refresh" />
                          <span>Unsold</span>
                          <span className="rounded bg-[#fb923c]/25 px-1 font-mono text-[9px]">
                            {unsoldOrPassedCount}
                          </span>
                        </button>
                        <button
                          type="button"
                          disabled={Boolean(activeLot) || unsoldOrPassedCount === 0}
                          onClick={() => sendWs({ type: 'admin:auto_fill' })}
                          title="Smartly fills teams below minimum from unsold/passed players"
                          className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-amber-400/35 bg-gradient-to-b from-amber-500/18 to-[#0f172a] px-2.5 py-2.5 text-[11px] font-bold text-amber-100 shadow-sm transition hover:-translate-y-[1px] hover:border-amber-400/65 active:scale-[0.97] disabled:translate-y-0 disabled:cursor-not-allowed disabled:opacity-30"
                        >
                          <Icon name="sparkles" />
                          Auto-Fill
                        </button>
                        <button
                          type="button"
                          onClick={() => sendWs({ type: 'admin:start_lineup' })}
                          className="col-span-2 inline-flex items-center justify-center gap-1.5 rounded-xl border border-emerald-400/45 bg-gradient-to-r from-emerald-500/20 via-teal-500/20 to-emerald-600/20 px-3 py-2 text-[11px] font-extrabold text-emerald-100 shadow-sm transition hover:-translate-y-[1px] hover:border-emerald-300/70 hover:from-emerald-500/30 hover:to-teal-500/30 active:scale-[0.98]"
                        >
                          <Icon name="sparkles" />
                          Lock Squads &amp; Build Playing XI →
                        </button>
                        <button
                          type="button"
                          onClick={() => setShowEndConfirm(true)}
                          className="col-span-2 inline-flex items-center justify-center gap-2 rounded-xl border border-rose-500/55 bg-gradient-to-r from-rose-600/25 via-red-600/25 to-rose-700/25 px-3 py-2 text-[11px] font-black uppercase tracking-[0.14em] text-rose-100 shadow-sm transition hover:-translate-y-[1px] hover:border-rose-400 hover:from-rose-600/40 hover:to-red-600/40 hover:shadow-[0_8px_20px_-8px_rgba(244,63,94,0.7)] active:scale-[0.98]"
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
                            ? 'border-[#fb923c]/50 bg-[#fb923c]/12'
                            : 'border-[#94b3e0]/10 bg-[#060a14]/60'
                        }`}
                      >
                        <div className="flex items-center gap-2.5">
                          <span className="font-mono text-[10px] font-bold text-[#8da3c4]">
                            #{b.seq}
                          </span>
                          <TeamLogo teamId={b.teamId} code={b.teamCode} color={b.teamColor} size="xs" />
                          <span className="font-bold text-white">{b.teamCode}</span>
                          <span className="hidden text-[#9fb2cc] sm:inline">{b.bidderName}</span>
                          {idx === 0 && (
                            <span className="rounded bg-[#fb923c]/25 px-1.5 py-0.5 text-[9px] font-extrabold uppercase text-[#fff7ed]">
                              Priority #1
                            </span>
                          )}
                        </div>
                        <div className="flex items-center gap-2.5">
                          {b.atMs && (
                            <span className="font-mono text-[10px] text-[#7f97b8] tabular-nums">
                              {formatMsTime(b.atMs)}
                            </span>
                          )}
                          <span className="font-mono text-sm font-extrabold text-[#fdba74] tabular-nums">
                            {formatInr(b.amount)}
                          </span>
                        </div>
                      </div>
                    ))
                  )}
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
            className={`relative z-10 flex h-full w-full flex-col border-l border-[#fb923c]/25 bg-[#080f1d]/98 shadow-[-24px_0_80px_rgba(0,0,0,0.85)] backdrop-blur-xl ${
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

      {/* Floating Google Meet–Style Voice Pill (Bottom-Left, opposite Chat bubble!) */}
      {voice.joined && openPanel !== 'voice' && (
        <div className="fixed bottom-5 left-5 z-[80] flex items-center gap-2 rounded-full border border-emerald-400/40 bg-[#0b1221]/95 px-2.5 py-2 shadow-[0_14px_38px_-6px_rgba(0,0,0,0.8)] backdrop-blur-xl">
          <button
            type="button"
            onClick={() => togglePanel('voice')}
            className="flex items-center gap-2 rounded-full pl-1 pr-2 text-left"
            title="Open Voice Room"
          >
            {activeSpeakers.length > 0 ? (
              <>
                <SpeakingBars active level={activeSpeakers[0].level} />
                <span className="max-w-[110px] truncate text-xs font-extrabold text-emerald-200">
                  {activeSpeakers[0].name}
                </span>
              </>
            ) : (
              <>
                <span className="h-2.5 w-2.5 rounded-full bg-emerald-400 shadow-[0_0_8px_#34d399]" />
                <span className="text-xs font-bold text-white">
                  {room.voicePeers?.length || 1} in call
                </span>
              </>
            )}
          </button>
          <button
            type="button"
            onClick={voice.toggleMute}
            title={voice.muted ? 'Unmute Mic' : 'Mute Mic'}
            className={`flex h-9 w-9 items-center justify-center rounded-full border text-sm transition active:scale-95 ${
              voice.muted
                ? 'border-rose-400/60 bg-rose-500 text-white'
                : 'border-emerald-400/50 bg-emerald-500/20 text-emerald-100 hover:bg-emerald-500/35'
            }`}
          >
            {voice.muted ? '🔇' : '🎙'}
          </button>
          <button
            type="button"
            onClick={voice.toggleDeafen}
            title={voice.deafened ? 'Unmute incoming voice' : 'Deafen incoming voice'}
            className={`flex h-9 w-9 items-center justify-center rounded-full border text-sm transition active:scale-95 ${
              voice.deafened
                ? 'border-amber-400/60 bg-amber-500/25 text-amber-100'
                : 'border-white/15 bg-white/10 text-white hover:bg-white/20'
            }`}
          >
            {voice.deafened ? '🔕' : '🎧'}
          </button>
          <button
            type="button"
            onClick={voice.leaveVoice}
            title="Leave Voice Call"
            className="flex h-9 w-9 items-center justify-center rounded-full border border-rose-400/50 bg-rose-600/85 text-xs font-black text-white transition hover:bg-rose-500 active:scale-95"
          >
            ✕
          </button>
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

      {/* Classy Smooth Luxury Auction Countdown (5 → 4 → 3 → 2 → 1 → GO!) */}
      {(room.status === 'countdown' || showGoFlash) && (() => {
        const isGo = room.status !== 'countdown' || countdownSec <= 0;
        const clampedSec = isGo ? 0 : Math.min(5, Math.max(1, countdownSec));
        const displayNum = isGo ? 'GO!' : String(clampedSec);
        const accent = isGo ? '#10b981' : '#fb923c';

        return (
          <div className="fixed inset-0 z-[100] flex items-center justify-center bg-[#040812]/84 p-4 backdrop-blur-lg">
            {/* Soft warm-gold / emerald ambient halo */}
            <div
              className="pointer-events-none absolute h-[380px] w-[380px] rounded-full opacity-22 blur-[100px] transition-colors duration-500"
              style={{ backgroundColor: accent }}
            />

            <div className="relative flex flex-col items-center text-center">
              <div
                className="rounded-full border px-4 py-1 text-[11px] font-bold uppercase tracking-[0.3em] transition-colors duration-300"
                style={{
                  borderColor: `${accent}55`,
                  backgroundColor: `${accent}14`,
                  color: isGo ? '#6ee7b7' : '#fff7ed',
                }}
              >
                {isGo ? 'Bidding Resumed' : 'Resuming Auction In'}
              </div>

              <div className="relative mt-6 flex h-56 w-56 items-center justify-center sm:h-64 sm:w-64">
                <span
                  key={`ring1-${displayNum}`}
                  className="pointer-events-none absolute inset-4 rounded-full border-2"
                  style={{
                    borderColor: accent,
                    animation: 'cdRingPulse 0.95s cubic-bezier(0.16, 1, 0.3, 1) forwards',
                  }}
                />
                <div
                  className="absolute inset-6 rounded-full border bg-[#070d1a]/75 shadow-2xl transition-colors duration-300"
                  style={{
                    borderColor: `${accent}66`,
                    boxShadow: `0 0 42px -8px ${accent}66, inset 0 0 32px rgba(0,0,0,0.65)`,
                  }}
                />
                <div
                  key={displayNum}
                  className="relative font-display font-black leading-none select-none"
                  style={{
                    fontSize: isGo ? 'clamp(4rem, 15vw, 5.4rem)' : 'clamp(5.8rem, 20vw, 7.6rem)',
                    color: isGo ? '#34d399' : '#fff7ed',
                    textShadow: `0 0 36px ${accent}88, 0 6px 20px rgba(0,0,0,0.7)`,
                    animation: 'cdPop 0.52s cubic-bezier(0.22, 1, 0.36, 1) both',
                  }}
                >
                  {displayNum}
                </div>
              </div>

              <div className="mt-5 flex items-center gap-2.5">
                {[5, 4, 3, 2, 1].map((n) => {
                  const isCurrent = !isGo && clampedSec === n;
                  const done = isGo || clampedSec < n;
                  return (
                    <span
                      key={n}
                      className="h-2 rounded-full transition-all duration-300"
                      style={{
                        width: isCurrent ? '28px' : '10px',
                        backgroundColor: done || isCurrent ? accent : 'rgba(148,179,224,0.25)',
                        boxShadow: isCurrent ? `0 0 12px ${accent}` : 'none',
                      }}
                    />
                  );
                })}
              </div>

              <div className="mt-4 font-display text-xl font-bold uppercase tracking-[0.24em] text-[#cbd5e1]">
                {isGo ? 'Live Bidding!' : 'Get Ready'}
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
      {/* Room Info & Private Switch-Device Link Modal */}
      {showRoomInfo && (() => {
        const publicUrl = `${window.location.origin}/room/${room.code}`;
        const privateUrl = `${window.location.origin}/room/${room.code}?pid=${encodeURIComponent(
          selfId
        )}&name=${encodeURIComponent(joinedName || 'Player')}`;

        const copyText = (text, onDone) => {
          if (navigator.clipboard?.writeText) {
            navigator.clipboard.writeText(text).catch(() => {
              const ta = document.createElement('textarea');
              ta.value = text;
              document.body.appendChild(ta);
              ta.select();
              document.execCommand('copy');
              ta.remove();
            });
          } else {
            const ta = document.createElement('textarea');
            ta.value = text;
            document.body.appendChild(ta);
            ta.select();
            document.execCommand('copy');
            ta.remove();
          }
          onDone();
        };

        return (
          <div className="fixed inset-0 z-[95] flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm">
            <div className="w-full max-w-lg rounded-3xl border border-orange-400/35 bg-[#0b101d] p-6 shadow-2xl">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="text-[10px] font-extrabold uppercase tracking-[0.24em] text-orange-300">
                    Room Info • Switch Device
                  </div>
                  <h3 className="mt-1 font-display text-2xl font-black text-white">
                    {room.name}
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setShowRoomInfo(false)}
                  aria-label="Close room info"
                  className="flex h-9 w-9 items-center justify-center rounded-xl border border-white/15 bg-white/[0.05] text-sm font-black text-slate-200 hover:border-rose-400/50 hover:bg-rose-500/20 hover:text-rose-200"
                >
                  ✕
                </button>
              </div>

              {/* Room Code & Status */}
              <div className="mt-4 grid grid-cols-2 gap-3">
                <div className="rounded-xl border border-white/10 bg-[#060912] p-3">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Room Code</div>
                  <div className="mt-0.5 font-mono text-xl font-black tracking-widest text-orange-300">
                    {room.code}
                  </div>
                </div>
                <div className="rounded-xl border border-white/10 bg-[#060912] p-3">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Your Team</div>
                  <div className="mt-0.5 flex items-center gap-2 font-display text-lg font-black text-white">
                    {myTeam ? (
                      <>
                        <TeamLogo team={myTeam} size="xs" />
                        <span>{myTeam.code}</span>
                      </>
                    ) : (
                      <span className="text-slate-400">Not Claimed</span>
                    )}
                    {isAdmin && (
                      <span className="rounded bg-orange-500/20 px-1.5 py-0.5 text-[9px] text-orange-200">
                        ADMIN
                      </span>
                    )}
                  </div>
                </div>
              </div>

              {/* Private Resume Link for switching to phone/laptop mid-auction! */}
              <div className="mt-4 rounded-2xl border border-orange-400/40 bg-orange-500/[0.08] p-4">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-extrabold uppercase tracking-wider text-orange-200">
                    📱 Private Room Link (Switch Device)
                  </span>
                  <span className="rounded bg-rose-500/20 px-1.5 py-0.5 text-[9px] font-black uppercase text-rose-200">
                    Keep Private
                  </span>
                </div>
                <p className="mt-1 text-xs text-slate-300">
                  Open this link on your phone or another laptop to continue bidding with <strong className="text-white">your exact team{isAdmin ? ' & Admin controls' : ''}</strong>!
                </p>
                <div className="mt-2.5 flex items-center gap-2">
                  <input
                    type="text"
                    readOnly
                    value={privateUrl}
                    className="min-w-0 flex-1 rounded-xl border border-white/15 bg-[#060912] px-3 py-2 font-mono text-[11px] text-orange-100 focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() =>
                      copyText(privateUrl, () => {
                        setCopiedPrivate(true);
                        showToast('success', '📱 Private device-switch link copied!');
                        setTimeout(() => setCopiedPrivate(false), 2200);
                      })
                    }
                    className={`shrink-0 rounded-xl px-3.5 py-2 text-xs font-extrabold transition ${
                      copiedPrivate
                        ? 'bg-emerald-500 text-[#04110b]'
                        : 'bg-gradient-to-r from-[#fb923c] to-[#dc2626] text-white'
                    }`}
                  >
                    {copiedPrivate ? 'Copied ✓' : 'Copy'}
                  </button>
                </div>
              </div>

              {/* Public Invite Link for friends */}
              <div className="mt-3 rounded-2xl border border-white/12 bg-[#060912] p-4">
                <div className="text-xs font-extrabold uppercase tracking-wider text-slate-300">
                  🔗 Public Invite Link (For Friends)
                </div>
                <div className="mt-2 flex items-center gap-2">
                  <input
                    type="text"
                    readOnly
                    value={publicUrl}
                    className="min-w-0 flex-1 rounded-xl border border-white/15 bg-[#0b101d] px-3 py-2 font-mono text-[11px] text-slate-200 focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() =>
                      copyText(publicUrl, () => {
                        setCopied(true);
                        showToast('success', '🔗 Public room invite link copied!');
                        setTimeout(() => setCopied(false), 2200);
                      })
                    }
                    className="shrink-0 rounded-xl border border-white/20 bg-white/10 px-3.5 py-2 text-xs font-bold text-white hover:bg-white/20"
                  >
                    {copied ? 'Copied ✓' : 'Copy'}
                  </button>
                </div>
              </div>

              {/* Connected Participants Snapshot */}
              <div className="mt-4">
                <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                  Connected Players ({room.participants.filter((p) => p.online).length}/{room.participants.length} online)
                </div>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {room.participants.map((p) => {
                    const pt = room.teams.find((t) => t.id === p.teamId);
                    return (
                      <span
                        key={p.id}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-[#060912] px-2.5 py-1 text-[11px] font-semibold text-white"
                      >
                        <span className={`h-1.5 w-1.5 rounded-full ${p.online ? 'bg-emerald-400' : 'bg-rose-400'}`} />
                        <span>{p.name}</span>
                        {pt && <span className="text-orange-300">({pt.code})</span>}
                      </span>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>
        );
      })()}

      {/* Game Rules & Live Pool Counts Modal (ⓘ Info Icon) */}
      {showRulesModal && (() => {
        const totalPool = room.players.length;
        const soldPool = room.players.filter((p) => p.status === 'sold').length;
        const unsoldPool = room.players.filter((p) => p.status === 'unsold' || p.status === 'passed').length;
        const leftPool = room.players.filter((p) => p.status === 'upcoming' || p.status === 'live').length;
        const rules = [
          { label: 'Min Players / Team', value: room.config.minSquadSize },
          { label: 'Max Players / Team', value: room.config.maxSquadSize },
          { label: 'Max Overseas (Squad)', value: room.config.maxOverseasInSquad ?? 6 },
          { label: 'Max Overseas (Playing XI)', value: room.config.maxOverseasInXi ?? 4 },
          { label: 'Min Indian (Playing XI)', value: room.config.minDomesticInXi ?? (11 - (room.config.maxOverseasInXi ?? 4)) },
          { label: 'Substitutes Allowed', value: room.config.maxSubstitutes ?? 4 },
          { label: 'Starting Purse', value: formatInr(room.config.startingPurse) },
          { label: 'Bid Increment', value: formatInr(room.config.bidIncrement) },
          { label: 'Bid Timer', value: `${room.config.bidTimerSeconds}s` },
          { label: 'Total IPL Players', value: totalPool },
          { label: 'Total Auction Sets', value: room.sets.length },
          { label: 'Teams (Min / Max)', value: `2 – ${room.teams.length}` },
        ];
        return (
          <div className="fixed inset-0 z-[95] flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm">
            <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-3xl border border-orange-400/35 bg-[#0b101d] p-6 shadow-2xl">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="text-[10px] font-extrabold uppercase tracking-[0.24em] text-orange-300">
                    Official T20 Mega Auction Rules
                  </div>
                  <h3 className="mt-1 font-display text-2xl font-black text-white">
                    Game Rules &amp; Player Pool
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setShowRulesModal(false)}
                  aria-label="Close game rules"
                  className="flex h-9 w-9 items-center justify-center rounded-xl border border-white/15 bg-white/[0.05] text-sm font-black text-slate-200 hover:border-rose-400/50 hover:bg-rose-500/20 hover:text-rose-200"
                >
                  ✕
                </button>
              </div>

              {/* Live Pool Progress Pills */}
              <div className="mt-4 grid grid-cols-3 gap-2.5 sm:grid-cols-4">
                <div className="rounded-xl border border-white/10 bg-[#060912] p-3 text-center">
                  <div className="text-[9px] font-bold uppercase tracking-wider text-slate-400">Total</div>
                  <div className="mt-0.5 font-mono text-lg font-black text-white">{totalPool}</div>
                </div>
                <div className="rounded-xl border border-emerald-400/25 bg-emerald-500/10 p-3 text-center">
                  <div className="text-[9px] font-bold uppercase tracking-wider text-emerald-300">Sold</div>
                  <div className="mt-0.5 font-mono text-lg font-black text-emerald-200">{soldPool}</div>
                </div>
                <div className="rounded-xl border border-rose-400/25 bg-rose-500/10 p-3 text-center">
                  <div className="text-[9px] font-bold uppercase tracking-wider text-rose-300">Unsold</div>
                  <div className="mt-0.5 font-mono text-lg font-black text-rose-200">{unsoldPool}</div>
                </div>
                <div className="col-span-3 rounded-xl border border-orange-400/25 bg-orange-500/10 p-3 text-center sm:col-span-1">
                  <div className="text-[9px] font-bold uppercase tracking-wider text-orange-300">Remaining</div>
                  <div className="mt-0.5 font-mono text-lg font-black text-orange-200">{leftPool}</div>
                </div>
              </div>

              {/* All Configured Rules Grid */}
              <div className="mt-4 grid grid-cols-2 gap-2.5 sm:grid-cols-3">
                {rules.map((r) => (
                  <div key={r.label} className="rounded-xl border border-white/10 bg-[#060912] px-3.5 py-2.5">
                    <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                      {r.label}
                    </div>
                    <div className="mt-0.5 font-display text-xl font-black text-orange-200">
                      {r.value}
                    </div>
                  </div>
                ))}
              </div>

              {/* Concise Auction Gameplay Highlights */}
              <div className="mt-4 rounded-2xl border border-white/10 bg-[#060912] p-4 text-xs leading-relaxed text-slate-300">
                <div className="mb-2 text-[10px] font-extrabold uppercase tracking-[0.2em] text-orange-300">
                  How It Works
                </div>
                <ul className="space-y-1.5 list-disc pl-4">
                  <li><strong className="text-white">First Bid Priority:</strong> Exact FIFO server queue — whoever clicks Bid first holds Priority #1.</li>
                  <li><strong className="text-white">Auto-Advance:</strong> After every Sold or Unsold lot, the next player opens automatically.</li>
                  <li><strong className="text-white">Offline Protection:</strong> If any team disconnects, bidding pauses until everyone reconnects and marks Ready.</li>
                  <li><strong className="text-white">Unsold Round:</strong> Each team shortlists at least 7 unsold players, then only shortlisted players return for Round 2.</li>
                  <li><strong className="text-white">Playing XI &amp; Subs:</strong> After bidding, drag-and-drop your 11 (max {room.config.maxOverseasInXi ?? 4} overseas) + {room.config.maxSubstitutes ?? 4} substitutes, pick Captain, Vice-Captain &amp; Wicketkeeper.</li>
                  <li><strong className="text-white">Smart Auto-Fill:</strong> Any team below the minimum squad size is cleverly filled from missing roles automatically.</li>
                </ul>
              </div>
            </div>
          </div>
        );
      })()}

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
                className="flex-1 rounded-xl bg-gradient-to-r from-[#fed7aa] to-[#f59e0b] py-2.5 text-xs font-extrabold uppercase text-[#070b12]"
              >
                Save Name
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Franchise Rosters Modal */}
      {rosterModalTeamId && (() => {
        const modalTeam = room.teams.find((t) => t.id === rosterModalTeamId);
        if (!modalTeam) return null;
        const needs = getTeamNeeds(modalTeam, room.config);
        const remaining = modalTeam.initialPurse - modalTeam.spentAmount;
        return (
          <div
            className="fixed inset-0 z-[95] flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm"
            onClick={() => setRosterModalTeamId(null)}
          >
            <div
              className="flex max-h-[86vh] w-full max-w-2xl flex-col overflow-hidden rounded-3xl border bg-[#0b1221] shadow-2xl"
              style={{ borderColor: `${modalTeam.color || '#fb923c'}70` }}
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between gap-3 border-b border-[#94b3e0]/15 bg-[#070d1a] px-5 py-4">
                <div className="flex items-center gap-3">
                  <TeamLogo team={modalTeam} size="lg" />
                  <div>
                    <h2 className="font-display text-xl font-black text-white">
                      {modalTeam.name} ({modalTeam.code})
                    </h2>
                    <div className="mt-0.5 flex flex-wrap items-center gap-2 text-[11px] text-[#9fb2cc]">
                      <span>{modalTeam.ownerName || 'Owner'}</span>
                      <span>•</span>
                      <span className="font-mono font-bold text-[#fdba74]">
                        {formatInr(remaining)} left
                      </span>
                      <span>•</span>
                      <span>
                        {needs.squadCount}/{room.config.maxSquadSize} players (IN {needs.indianCount} • OS {needs.overseasCount})
                      </span>
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setRosterModalTeamId(null)}
                  aria-label="Close team roster"
                  className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-rose-400/40 bg-rose-500/15 text-sm font-black text-rose-200 transition hover:bg-rose-500/30 hover:text-white"
                >
                  ✕
                </button>
              </div>

              <div className="flex-1 space-y-4 overflow-y-auto p-5">
                {modalTeam.squad.length === 0 ? (
                  <div className="rounded-2xl border border-dashed border-[#94b3e0]/20 py-10 text-center text-sm text-[#7f97b8]">
                    {modalTeam.code} hasn't acquired any players yet.
                  </div>
                ) : (
                  ROLE_GROUPS.map((grp) => {
                    const groupPlayers = modalTeam.squad
                      .map((sq) => ({
                        ...sq,
                        full: room.players.find((rp) => rp.id === sq.id) || sq,
                      }))
                      .filter((item) => (item.full.role || item.role) === grp.key);
                    if (groupPlayers.length === 0) return null;
                    return (
                      <div key={grp.key} className="space-y-2">
                        <div className="flex items-center justify-between border-b border-[#94b3e0]/12 pb-1.5">
                          <span className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-0.5 text-xs font-extrabold uppercase tracking-wider ${grp.accent}`}>
                            <span>{grp.emoji}</span>
                            {grp.label}
                          </span>
                          <span className="font-mono text-xs font-bold text-[#9fb2cc]">
                            {groupPlayers.length}
                          </span>
                        </div>
                        <div className="grid gap-2 sm:grid-cols-2">
                          {groupPlayers.map((item) => (
                            <div
                              key={item.id}
                              className="flex items-center justify-between gap-2.5 rounded-xl border border-[#94b3e0]/14 bg-[#060a14]/85 p-2.5"
                            >
                              <div className="flex min-w-0 items-center gap-2.5">
                                <PlayerThumb player={item.full} size="md" />
                                <div className="min-w-0">
                                  <div className="flex items-center gap-1.5">
                                    <span className="truncate text-xs font-bold text-white">
                                      {item.name}
                                    </span>
                                    <span
                                      className={`shrink-0 rounded px-1 py-0.5 text-[8px] font-bold uppercase ${
                                        item.overseas
                                          ? 'bg-orange-500/20 text-orange-300'
                                          : 'bg-[#fb923c]/15 text-[#fdba74]'
                                      }`}
                                    >
                                      {item.overseas ? 'OS' : 'IN'}
                                    </span>
                                  </div>
                                  <PlayerProfilePills player={item.full} size="xs" className="mt-1" />
                                </div>
                              </div>
                              <span className="shrink-0 font-mono text-xs font-extrabold text-[#fdba74] tabular-nums">
                                {formatInr(item.price)}
                              </span>
                            </div>
                          ))}
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          </div>
        );
      })()}

      {showSquads && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm">
          <div className="flex max-h-[88vh] w-full max-w-6xl flex-col overflow-hidden rounded-3xl border border-[#fb923c]/35 bg-[#0b1221] shadow-2xl">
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
                  className="rounded-xl bg-gradient-to-r from-[#f97316] to-[#dc2626] px-4 py-2 text-xs font-extrabold uppercase tracking-wider text-[#fff7ed] transition hover:brightness-105"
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
                        <div className="font-mono text-sm font-extrabold text-[#fdba74]">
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
                        IN <strong className="text-[#fdba74]">{needs.indianCount}</strong> • OS <strong className="text-orange-300">{needs.overseasCount}</strong>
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
                                          ? 'bg-orange-500/20 text-orange-300'
                                          : 'bg-[#fb923c]/15 text-[#fdba74]'
                                      }`}
                                    >
                                      {p.overseas ? 'OS' : 'IN'}
                                    </span>
                                  </div>
                                  <PlayerProfilePills player={fullP} size="xs" className="mt-1" />
                                </div>
                              </div>
                              <span className="shrink-0 font-mono text-xs font-bold text-[#fdba74]">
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
                  ? 'bg-[#fb923c]/22 text-[#fff7ed]'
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
            {(room.status === 'lobby' || !room.teams.some((t) => t.ownerId === selfId)
              ? room.teams
              : room.teams.filter((t) => Boolean(t.ownerId))
            ).map((t) => {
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
                      ? 'border-[#fb923c]/65 bg-[#fb923c]/14'
                      : isMine
                      ? 'border-[#fb923c]/40 bg-[#111b30]'
                      : isClaimed
                      ? 'border-[#94b3e0]/20 bg-[#0b1221]/80'
                      : 'border-[#94b3e0]/12 bg-[#060a14]/60 hover:border-[#fb923c]/40'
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
                          {t.ownerId && voicePeerMap.has(t.ownerId) && (() => {
                            const vp = voicePeerMap.get(t.ownerId);
                            const isSpk = !vp.muted && voice.speakingIds?.has(t.ownerId);
                            return isSpk ? (
                              <SpeakingBars active level={voice.audioLevels?.[t.ownerId] || 0.6} />
                            ) : (
                              <span className="text-[10px]">
                                {vp.muted ? '🔇' : '🎙'}
                              </span>
                            );
                          })()}
                        </div>
                        <div className="text-[10px] text-[#8da3c4]">
                          {needs.squadCount}/{room.config.minSquadSize}–{room.config.maxSquadSize} players
                          {isClaimed ? ` • IN ${needs.indianCount} • OS ${needs.overseasCount}` : ''}
                        </div>
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="font-mono font-bold text-[#fdba74] tabular-nums">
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
                        <span className="font-bold uppercase tracking-wider text-[#fdba74]">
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
                        <div className="max-h-72 space-y-2.5 overflow-y-auto pr-1">
                          {ROLE_GROUPS.map((grp) => {
                            const grpPlayers = t.squad
                              .map((sq) => ({
                                ...sq,
                                fullP: room.players.find((rp) => rp.id === sq.id) || sq,
                              }))
                              .filter((item) => (item.fullP.role || item.role) === grp.key);
                            if (grpPlayers.length === 0) return null;
                            return (
                              <div key={grp.key} className="space-y-1">
                                <div className="flex items-center justify-between px-0.5 text-[10px] font-extrabold uppercase tracking-wider text-[#cbd5e1]">
                                  <span>
                                    {grp.emoji} {grp.label}
                                  </span>
                                  <span className="font-mono text-[#7f97b8]">{grpPlayers.length}</span>
                                </div>
                                {grpPlayers.map(({ fullP, ...p }) => (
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
                                                ? 'bg-orange-500/20 text-orange-300'
                                                : 'bg-[#fb923c]/15 text-[#fdba74]'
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
                                    <span className="shrink-0 font-mono text-[11px] font-bold text-[#fdba74]">
                                      {formatInr(p.price)}
                                    </span>
                                  </div>
                                ))}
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
                className="flex-1 rounded-xl border border-[#94b3e0]/20 bg-[#060a14] px-3 py-2 text-xs text-white focus:border-[#fb923c] focus:outline-none"
              />
              <button
                type="submit"
                className="rounded-xl bg-[#fb923c] px-3.5 py-2 text-xs font-extrabold text-[#fff7ed]"
              >
                Send
              </button>
            </form>
          </div>
        )}

        {activeTab === 'voice' && (() => {
          const drawerSpeakers = (room.voicePeers || []).filter(
            (vp) => !vp.muted && voice.speakingIds?.has(vp.id)
          );
          const firstSpk = drawerSpeakers[0]
            ? room.participants.find((x) => x.id === drawerSpeakers[0].id)
            : null;
          return (
          <div className="space-y-4">
            {/* Google Meet–style Call Controls Card */}
            <div className="rounded-2xl border border-emerald-400/25 bg-gradient-to-b from-[#0d1729] to-[#060a14] p-4 text-center shadow-inner">
              <div className="flex items-center justify-center gap-2">
                <span className={`h-2.5 w-2.5 rounded-full ${voice.joined ? 'bg-emerald-400 animate-pulse' : 'bg-slate-600'}`} />
                <div className="text-sm font-extrabold text-white">
                  {voice.joined ? 'Live Voice Meeting' : 'Room Voice Meeting'}
                </div>
              </div>
              <p className="mt-1 text-[11px] text-[#9fb2cc]">
                {voice.joined
                  ? `${room.voicePeers?.length || 1} connected • ${firstSpk ? `${firstSpk.id === selfId ? 'You are' : `${firstSpk.name} is`} speaking` : 'Quiet right now'}`
                  : 'Google Meet–style P2P voice chat — see who is talking and who is muted live!'}
              </p>

              <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
                {voice.joined ? (
                  <>
                    <button
                      type="button"
                      onClick={voice.toggleMute}
                      className={`inline-flex items-center gap-1.5 rounded-full border px-4 py-2.5 text-xs font-extrabold transition active:scale-95 ${
                        voice.muted
                          ? 'border-rose-400/60 bg-rose-500 text-white shadow-[0_6px_18px_-6px_rgba(244,63,94,0.7)]'
                          : 'border-emerald-400/50 bg-emerald-500/20 text-emerald-100 hover:bg-emerald-500/30'
                      }`}
                    >
                      <span>{voice.muted ? '🔇' : '🎙'}</span>
                      <span>{voice.muted ? 'Unmute Mic' : 'Mute Mic'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={voice.toggleDeafen}
                      className={`inline-flex items-center gap-1.5 rounded-full border px-3.5 py-2.5 text-xs font-bold transition active:scale-95 ${
                        voice.deafened
                          ? 'border-amber-400/60 bg-amber-500/25 text-amber-100'
                          : 'border-white/15 bg-[#111b30] text-slate-200 hover:bg-white/10'
                      }`}
                      title="Mute/unmute incoming voice audio only"
                    >
                      <span>{voice.deafened ? '🔕' : '🎧'}</span>
                      <span>{voice.deafened ? 'Deafened' : 'Speaker On'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={voice.leaveVoice}
                      className="inline-flex items-center gap-1.5 rounded-full border border-rose-500/50 bg-rose-600/90 px-4 py-2.5 text-xs font-extrabold text-white transition hover:bg-rose-500 active:scale-95"
                    >
                      Leave Call
                    </button>
                  </>
                ) : (
                  <button
                    type="button"
                    onClick={voice.joinVoice}
                    className="btn-sheen inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-emerald-500 to-teal-600 px-6 py-2.5 text-xs font-black uppercase tracking-wider text-white shadow-[0_8px_24px_-8px_rgba(16,185,129,0.7)] transition hover:brightness-110 active:scale-95"
                  >
                    <span>🎧</span>
                    <span>Join Voice Call</span>
                  </button>
                )}
              </div>

              {voice.joined && voice.autoplayBlocked && (
                <button
                  type="button"
                  onClick={voice.unlockAudio}
                  className="mt-3 w-full rounded-xl border border-amber-400/50 bg-amber-500/15 px-3 py-2 text-[11px] font-bold text-amber-100 hover:bg-amber-500/25"
                >
                  🔊 Tap to Enable Incoming Voice Audio
                </button>
              )}
            </div>

            {/* Google Meet–Style Participant Grid */}
            <div className="space-y-2">
              <div className="flex items-center justify-between px-0.5 text-[10px] font-bold uppercase tracking-[0.18em] text-[#8da3c4]">
                <span>Participants in Voice ({room.voicePeers?.length || 0})</span>
                <span className="text-emerald-300">
                  {(room.voicePeers || []).filter((vp) => !vp.muted).length} unmuted •{' '}
                  {(room.voicePeers || []).filter((vp) => vp.muted).length} muted
                </span>
              </div>

              {!room.voicePeers || room.voicePeers.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-[#94b3e0]/20 py-8 text-center text-xs text-[#6f85a6]">
                  No one is in the voice call yet. Tap <strong>Join Voice Call</strong> above!
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  {room.voicePeers.map((vp) => {
                    const p = room.participants.find((x) => x.id === vp.id);
                    const team = p ? room.teams.find((t) => t.id === p.teamId) : null;
                    const isSelf = vp.id === selfId;
                    const isSpeaking = !vp.muted && voice.speakingIds?.has(vp.id);
                    const level = voice.audioLevels?.[vp.id] || 0;
                    const connState = isSelf
                      ? 'self'
                      : voice.peerStates?.[vp.id] || (voice.joined ? 'connecting' : 'remote');
                    return (
                      <div
                        key={vp.id}
                        className={`relative flex flex-col justify-between overflow-hidden rounded-2xl border p-3.5 transition-all duration-150 ${
                          isSpeaking
                            ? 'border-emerald-400 bg-gradient-to-br from-emerald-500/20 via-[#0b1520] to-[#060a14] ring-2 ring-emerald-400/50 shadow-[0_0_24px_-6px_rgba(16,185,129,0.75)]'
                            : vp.muted
                            ? 'border-rose-400/25 bg-[#090d16]/90'
                            : 'border-[#94b3e0]/18 bg-[#0b1221]/90'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="relative">
                            <div
                              className={`flex h-11 w-11 items-center justify-center rounded-full border-2 transition ${
                                isSpeaking
                                  ? 'border-emerald-300 shadow-[0_0_16px_rgba(52,211,153,0.7)]'
                                  : vp.muted
                                  ? 'border-rose-400/40 opacity-85'
                                  : 'border-white/20'
                              }`}
                            >
                              {team ? (
                                <TeamLogo team={team} size="sm" />
                              ) : (
                                <span className="font-display text-sm font-black text-white">
                                  {(p?.name || 'G').slice(0, 1).toUpperCase()}
                                </span>
                              )}
                            </div>
                          </div>

                          {/* Live Mic Status Pill */}
                          <div
                            className={`inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wider ${
                              isSpeaking
                                ? 'border-emerald-300/70 bg-emerald-500/25 text-emerald-100'
                                : vp.muted
                                ? 'border-rose-400/45 bg-rose-500/20 text-rose-200'
                                : 'border-emerald-400/30 bg-emerald-500/12 text-emerald-300'
                            }`}
                          >
                            {isSpeaking ? (
                              <>
                                <SpeakingBars active level={level} />
                                <span>Talking</span>
                              </>
                            ) : vp.muted ? (
                              <>
                                <span>🔇</span>
                                <span>Muted</span>
                              </>
                            ) : (
                              <>
                                <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
                                <span>Mic On</span>
                              </>
                            )}
                          </div>
                        </div>

                        <div className="mt-3 flex items-end justify-between gap-2">
                          <div className="min-w-0">
                            <div className="truncate text-xs font-extrabold text-white">
                              {p?.name || 'Guest'}
                              {isSelf ? ' (You)' : ''}
                            </div>
                            <div className="flex items-center gap-1.5 text-[10px] text-[#8da3c4]">
                              {team && <span className="font-bold text-[#fdba74]">{team.code}</span>}
                              {!isSelf && connState === 'connected' && (
                                <span className="text-emerald-300">• Connected</span>
                              )}
                              {!isSelf && connState === 'connecting' && (
                                <span className="text-amber-300">• Connecting…</span>
                              )}
                              {!isSelf && connState === 'reconnecting' && (
                                <span className="text-amber-300">• Reconnecting…</span>
                              )}
                              {!isSelf && connState === 'failed' && (
                                <span className="text-rose-300">• Audio dropped</span>
                              )}
                            </div>
                          </div>

                          {!isSelf && voice.joined && (connState === 'failed' || connState === 'reconnecting') && (
                            <button
                              type="button"
                              onClick={() => voice.reconnectPeer(vp.id)}
                              className="shrink-0 rounded-lg border border-amber-400/40 bg-amber-500/20 px-2 py-1 text-[10px] font-bold text-amber-100 hover:bg-amber-500/30"
                            >
                              Retry
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
          );
        })()}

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
                        className="rounded-lg border border-[#fb923c]/35 bg-[#fb923c]/12 px-2.5 py-1 text-[10px] font-bold text-[#fff7ed] hover:bg-[#fb923c]/22"
                      >
                        Skip Set
                      </button>
                    )}
                  </div>

                  {isOpen && (
                    <div className="max-h-96 space-y-2 overflow-y-auto border-t border-[#94b3e0]/10 p-2.5">
                      {Boolean(room.currentLot) && isAdmin && (
                        <div className="rounded-lg border border-[#fb923c]/20 bg-[#fb923c]/[0.07] px-2.5 py-1.5 text-[10px] font-medium text-[#fdba74]">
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
                                ? 'border-[#fb923c]/65 bg-[#fb923c]/14 shadow-md'
                                : p.status === 'sold'
                                ? 'border-emerald-500/20 bg-emerald-500/[0.06] opacity-85'
                                : isPlayerOpen
                                ? 'border-[#fb923c]/50 bg-[#121e36]'
                                : 'border-[#94b3e0]/14 bg-[#0b1221]/90 hover:border-[#fb923c]/40'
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
                                          ? 'bg-orange-500/25 text-orange-200'
                                          : 'bg-[#fb923c]/20 text-[#fff7ed]'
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
                                  <span className="rounded-lg bg-[#fb923c] px-2.5 py-1 text-[10px] font-black uppercase text-[#fff7ed]">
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
                                  <span className="font-mono text-sm font-black text-[#fff7ed]">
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
                                  <div className="relative h-36 w-28 shrink-0 overflow-hidden rounded-2xl border-2 border-[#fb923c]/50 bg-[#0b1221] shadow-xl">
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
                                      <span className="rounded-lg border border-[#fb923c]/35 bg-[#fb923c]/12 px-2.5 py-1 font-mono text-xs font-black text-[#fff7ed]">
                                        Base {formatInr(p.basePrice)}
                                      </span>
                                      <span
                                        className={`rounded-lg px-2.5 py-1 text-xs font-bold uppercase ${
                                          p.overseas
                                            ? 'bg-orange-500/20 text-orange-200'
                                            : 'bg-[#111b30] text-[#fff7ed]'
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
                                        <div className="rounded-xl border border-[#fb923c]/25 bg-[#0b1221] p-2.5 text-center">
                                          <div className="text-[9px] font-bold text-[#7f97b8]">WKTS</div>
                                          <div className="mt-0.5 font-mono text-sm font-black text-[#fff7ed]">{ps.wickets}</div>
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
                                        <div className="rounded-xl border border-[#fb923c]/25 bg-[#0b1221] p-2.5 text-center">
                                          <div className="text-[9px] font-bold text-[#7f97b8]">RUNS</div>
                                          <div className="mt-0.5 font-mono text-sm font-black text-[#fff7ed]">{Number(ps.runs).toLocaleString('en-IN')}</div>
                                        </div>
                                        <div className="rounded-xl border border-[#94b3e0]/12 bg-[#0b1221] p-2.5 text-center">
                                          <div className="text-[9px] font-bold text-[#7f97b8]">SR</div>
                                          <div className="mt-0.5 font-mono text-sm font-black text-white">{ps.strikeRate}</div>
                                        </div>
                                        <div className="rounded-xl border border-[#fb923c]/25 bg-[#0b1221] p-2.5 text-center">
                                          <div className="text-[9px] font-bold text-[#7f97b8]">WKTS</div>
                                          <div className="mt-0.5 font-mono text-sm font-black text-[#fff7ed]">{ps.wickets}</div>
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
                                        <div className="rounded-xl border border-[#fb923c]/25 bg-[#0b1221] p-2.5 text-center">
                                          <div className="text-[9px] font-bold text-[#7f97b8]">RUNS</div>
                                          <div className="mt-0.5 font-mono text-sm font-black text-[#fff7ed]">{Number(ps.runs).toLocaleString('en-IN')}</div>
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
                                    className="mt-3 w-full rounded-xl bg-gradient-to-r from-[#f97316] to-[#dc2626] py-2.5 text-xs font-extrabold uppercase tracking-wider text-[#fff7ed] shadow-lg transition hover:brightness-105"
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

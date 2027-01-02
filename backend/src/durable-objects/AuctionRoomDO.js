import { DurableObject } from 'cloudflare:workers';
import {
  addUserChat,
  autoAdvanceNextPlayer,
  autoAssignMissingPlayers,
  buildClientSnapshot,
  claimTeam,
  completeAuction,
  createInitialRoomState,
  createReaction,
  enterLineupPhase,
  finalizeCurrentLot,
  finishResumeCountdown,
  forceStartUnsoldAuction,
  hydrateRoomPool,
  kickParticipant,
  nextPlayer,
  nominatePlayer,
  openUnsoldInterestRound,
  passCurrentPlayer,
  passSet,
  pauseAuction,
  pauseForDisconnect,
  reauctionUnsold,
  renameParticipant,
  resumeAuction,
  revealRankings,
  saveTeamLineup,
  setParticipantOnline,
  setResumeReady,
  setUnsoldInterest,
  setUnsoldReady,
  startAuction,
  submitBid,
  transferAdmin,
  undoLastBid,
  updateRoomRules,
  upsertParticipant,
} from '../services/roomEngine.js';
import { rankTeamsWithGemini } from '../services/geminiRanker.js';

/**
 * SQLite-backed Durable Object managing ONE live T20 auction room.
 * - Uses WebSocket Hibernation API (free-tier optimal, zero idle GB-s burn).
 * - Processes bids strictly sequentially (FIFO queue priority #1 guaranteed!).
 * - Uses Durable Object Alarms for authoritative server-side timer expiry.
 * - Relays real-time text chat AND WebRTC voice chat signaling over the same socket.
 */
export class AuctionRoomDO extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.ctx = ctx;
    this.env = env;
    this.state = null;
    this.voiceMap = new Map(); // participantId -> { muted: boolean }
  }

  async ensureLoaded() {
    if (!this.state) {
      this.state = (await this.ctx.storage.get('room_state')) || null;
      if (this.state && hydrateRoomPool(this.state)) {
        await this.saveState();
      }
      const savedVoice = await this.ctx.storage.get('voice_peers');
      if (savedVoice && typeof savedVoice === 'object') {
        this.voiceMap = new Map(Object.entries(savedVoice));
      }
    }
    return this.state;
  }

  async saveState() {
    if (this.state) {
      await this.ctx.storage.put('room_state', this.state);
    }
  }

  async saveVoiceState() {
    await this.ctx.storage.put('voice_peers', Object.fromEntries(this.voiceMap.entries()));
  }

  getVoicePeersList() {
    return Array.from(this.voiceMap.entries()).map(([id, info]) => ({
      id,
      muted: Boolean(info.muted),
    }));
  }

  async syncAlarm() {
    if (this.state?.status === 'countdown' && typeof this.state.countdownEndsAtMs === 'number') {
      await this.ctx.storage.setAlarm(this.state.countdownEndsAtMs);
      return;
    }
    if (this.state && this.state.status === 'live') {
      if (this.state.currentLot && typeof this.state.currentLot.deadlineAtMs === 'number') {
        await this.ctx.storage.setAlarm(this.state.currentLot.deadlineAtMs);
        return;
      }
      if (typeof this.state.nextPlayerAtMs === 'number') {
        await this.ctx.storage.setAlarm(this.state.nextPlayerAtMs);
        return;
      }
    }
    await this.ctx.storage.deleteAlarm();
  }

  broadcast(payload, excludeId = null) {
    const raw = JSON.stringify(payload);
    for (const ws of this.ctx.getWebSockets()) {
      try {
        const meta = ws.deserializeAttachment?.();
        if (excludeId && meta?.participantId === excludeId) continue;
        ws.send(raw);
      } catch {
        // Ignore broken sockets; webSocketClose handles cleanup
      }
    }
  }

  broadcastState() {
    if (!this.state) return;
    this.broadcast({
      type: 'room:state',
      state: buildClientSnapshot(this.state, this.getVoicePeersList(), Date.now()),
    });
  }

  sendTo(participantId, payload) {
    const raw = JSON.stringify(payload);
    for (const ws of this.ctx.getWebSockets()) {
      try {
        const meta = ws.deserializeAttachment?.();
        if (meta?.participantId === participantId) {
          ws.send(raw);
        }
      } catch {
        // ignore
      }
    }
  }

  async fetch(request) {
    const url = new URL(request.url);

    // 1. Create a new room (called by Worker POST /api/rooms)
    if (request.method === 'POST' && url.pathname.endsWith('/init')) {
      const body = await request.json();
      await this.ensureLoaded();
      if (this.state) {
        return Response.json(
          { error: { code: 'ROOM_EXISTS', message: 'Room code already exists.' } },
          { status: 409 }
        );
      }
      this.state = createInitialRoomState(body);
      await this.saveState();
      return Response.json({
        ok: true,
        room: buildClientSnapshot(this.state, [], Date.now()),
      });
    }

    // 2. Get public room metadata (for joining preview)
    if (request.method === 'GET' && url.pathname.endsWith('/meta')) {
      await this.ensureLoaded();
      if (!this.state) {
        return Response.json(
          { error: { code: 'ROOM_NOT_FOUND', message: 'Room not found.' } },
          { status: 404 }
        );
      }
      return Response.json({
        code: this.state.code,
        name: this.state.name,
        status: this.state.status,
        participantCount: this.state.participants.length,
        claimedTeams: this.state.teams.filter((t) => t.ownerId).length,
      });
    }

    // 3. Upgrade WebSocket connection (no login needed — participantId & name from query!)
    if (request.headers.get('Upgrade') === 'websocket') {
      await this.ensureLoaded();
      if (!this.state) {
        return new Response('Room not found', { status: 404 });
      }

      const participantId = (url.searchParams.get('pid') || '').trim().slice(0, 64);
      const name = (url.searchParams.get('name') || 'Guest').trim().slice(0, 30);
      if (!participantId) {
        return new Response('Missing participant ID', { status: 400 });
      }

      const pair = new WebSocketPair();
      const [client, server] = Object.values(pair);

      // Accept via WebSocket Hibernation API
      this.ctx.acceptWebSocket(server);
      server.serializeAttachment({ participantId, name });

      upsertParticipant(this.state, { id: participantId, name }, Date.now());
      await this.saveState();

      // Send authoritative state snapshot to the newly connected socket immediately
      server.send(
        JSON.stringify({
          type: 'room:state',
          selfId: participantId,
          state: buildClientSnapshot(this.state, this.getVoicePeersList(), Date.now()),
        })
      );

      // Notify everyone else
      this.broadcastState();
      return new Response(null, { status: 101, webSocket: client });
    }

    return Response.json({ error: { code: 'NOT_FOUND', message: 'Unknown room endpoint.' } }, { status: 404 });
  }

  async webSocketMessage(ws, message) {
    await this.ensureLoaded();
    if (!this.state) return;

    let msg;
    try {
      msg = JSON.parse(typeof message === 'string' ? message : new TextDecoder().decode(message));
    } catch {
      ws.send(JSON.stringify({ type: 'error', message: 'Invalid JSON message.' }));
      return;
    }

    const meta = ws.deserializeAttachment?.() || {};
    const participantId = meta.participantId;
    if (!participantId) return;

    const nowMs = Date.now();
    const replyError = (code, errMsg) => {
      ws.send(JSON.stringify({ type: 'action:error', code, message: errMsg }));
    };

    switch (msg.type) {
      case 'ping': {
        ws.send(JSON.stringify({ type: 'pong', serverTimeMs: nowMs }));
        return;
      }

      case 'team:claim': {
        const res = claimTeam(this.state, participantId, msg.teamId, nowMs);
        if (!res.ok) return replyError(res.code, res.message);
        await this.saveState();
        this.broadcastState();
        return;
      }

      case 'bid:submit': {
        const clientClickAtMs =
          typeof msg.clientClickAtMs === 'number' && Number.isFinite(msg.clientClickAtMs)
            ? msg.clientClickAtMs
            : null;
        const res = submitBid(this.state, participantId, msg.amount, nowMs, clientClickAtMs);
        if (!res.ok) {
          ws.send(
            JSON.stringify({
              type: 'bid:rejected',
              code: res.code,
              message: res.message,
              minNextBid: res.minNextBid,
              deltaMs: res.deltaMs,
            })
          );
          return;
        }
        await this.saveState();
        await this.syncAlarm();
        this.broadcast({
          type: 'bid:accepted',
          bid: res.bid,
          deadlineAtMs: res.deadlineAtMs,
          serverTimeMs: nowMs,
        });
        this.broadcastState();
        return;
      }

      case 'admin:update_rules': {
        const res = updateRoomRules(this.state, participantId, msg.rules || {}, nowMs);
        if (!res.ok) return replyError(res.code, res.message);
        await this.saveState();
        this.broadcastState();
        return;
      }

      case 'reaction:send': {
        const res = createReaction(this.state, participantId, msg.emoji, nowMs);
        if (!res.ok) return replyError('REACTION_ERROR', res.error);
        this.broadcast({ type: 'reaction:burst', reaction: res.reaction });
        return;
      }

      case 'admin:start': {
        const res = startAuction(this.state, participantId, nowMs);
        if (!res.ok) return replyError(res.code, res.message);
        await this.saveState();
        await this.syncAlarm();
        this.broadcastState();
        return;
      }

      case 'admin:next': {
        const res = nextPlayer(this.state, participantId, nowMs);
        if (!res.ok) return replyError(res.code, res.message);
        await this.saveState();
        await this.syncAlarm();
        this.broadcastState();
        return;
      }

      case 'admin:nominate': {
        const res = nominatePlayer(this.state, participantId, msg.playerId, nowMs);
        if (!res.ok) return replyError(res.code, res.message);
        await this.saveState();
        await this.syncAlarm();
        this.broadcastState();
        return;
      }

      case 'admin:force_sold': {
        const res = finalizeCurrentLot(this.state, {
          actorId: participantId,
          requireAdmin: true,
          nowMs,
        });
        if (!res.ok) return replyError(res.code, res.message);
        await this.saveState();
        await this.syncAlarm();
        this.broadcast({ type: 'lot:result', result: res.result });
        this.broadcastState();
        return;
      }

      case 'admin:pass_player': {
        const res = passCurrentPlayer(this.state, participantId, nowMs);
        if (!res.ok) return replyError(res.code, res.message);
        await this.saveState();
        await this.syncAlarm();
        this.broadcast({ type: 'lot:result', result: res.result });
        this.broadcastState();
        return;
      }

      case 'admin:pass_set': {
        const res = passSet(this.state, participantId, msg.setId, nowMs);
        if (!res.ok) return replyError(res.code, res.message);
        await this.saveState();
        await this.syncAlarm();
        this.broadcastState();
        return;
      }

      case 'admin:undo_bid': {
        const res = undoLastBid(this.state, participantId, nowMs);
        if (!res.ok) return replyError(res.code, res.message);
        await this.saveState();
        await this.syncAlarm();
        this.broadcastState();
        return;
      }

      case 'admin:pause': {
        const res = pauseAuction(this.state, participantId, nowMs);
        if (!res.ok) return replyError(res.code, res.message);
        await this.saveState();
        await this.syncAlarm();
        this.broadcastState();
        return;
      }

      case 'participant:rename': {
        const res = renameParticipant(this.state, participantId, msg.name, nowMs);
        if (!res.ok) return replyError(res.code, res.message);
        ws.serializeAttachment({ ...meta, name: res.name });
        await this.saveState();
        this.broadcastState();
        return;
      }

      case 'resume:ready': {
        const res = setResumeReady(this.state, participantId, msg.ready !== false, nowMs);
        if (!res.ok) return replyError(res.code, res.message);
        await this.saveState();
        await this.syncAlarm();
        this.broadcastState();
        return;
      }

      case 'admin:resume': {
        const res = resumeAuction(this.state, participantId, nowMs, { withCountdown: true });
        if (!res.ok) return replyError(res.code, res.message);
        await this.saveState();
        await this.syncAlarm();
        this.broadcastState();
        return;
      }

      case 'admin:reauction': {
        const res = reauctionUnsold(this.state, participantId, nowMs);
        if (!res.ok) return replyError(res.code, res.message);
        await this.saveState();
        await this.syncAlarm();
        this.broadcastState();
        return;
      }

      case 'admin:auto_fill': {
        const res = autoAssignMissingPlayers(this.state, participantId, nowMs);
        if (!res.ok) return replyError(res.code, res.message);
        await this.saveState();
        this.broadcast({
          type: 'lot:result',
          result: {
            type: 'auto_filled',
            assignedCount: res.assignedCount,
            atMs: nowMs,
          },
        });
        this.broadcastState();
        return;
      }

      case 'admin:complete': {
        const res = completeAuction(this.state, participantId, nowMs);
        if (!res.ok) return replyError(res.code, res.message);
        const aiRank = await rankTeamsWithGemini(this.state, this.env);
        this.state.rankings = aiRank.rankings;
        this.state.rankingMeta = aiRank.rankingMeta;
        await this.saveState();
        await this.syncAlarm();
        this.broadcastState();
        return;
      }

      case 'admin:open_unsold_round': {
        const res = openUnsoldInterestRound(this.state, participantId, nowMs);
        if (!res.ok) return replyError(res.code, res.message);
        await this.saveState();
        await this.syncAlarm();
        this.broadcastState();
        return;
      }

      case 'unsold:select': {
        const res = setUnsoldInterest(this.state, participantId, msg.playerIds, nowMs);
        if (!res.ok) return replyError(res.code, res.message);
        await this.saveState();
        this.broadcastState();
        return;
      }

      case 'unsold:ready': {
        const res = setUnsoldReady(this.state, participantId, msg.ready !== false, nowMs);
        if (!res.ok) return replyError(res.code, res.message);
        await this.saveState();
        await this.syncAlarm();
        this.broadcastState();
        return;
      }

      case 'admin:start_unsold_round': {
        const res = forceStartUnsoldAuction(this.state, participantId, nowMs);
        if (!res.ok) return replyError(res.code, res.message);
        await this.saveState();
        await this.syncAlarm();
        this.broadcastState();
        return;
      }

      case 'admin:start_lineup': {
        const res = enterLineupPhase(this.state, participantId, nowMs);
        if (!res.ok) return replyError(res.code, res.message);
        await this.saveState();
        await this.syncAlarm();
        this.broadcastState();
        return;
      }

      case 'lineup:save': {
        const wasCompleted = this.state.status === 'completed';
        const res = saveTeamLineup(this.state, participantId, msg, nowMs);
        if (!res.ok) return replyError(res.code, res.message);
        if (!wasCompleted && this.state.status === 'completed') {
          const aiRank = await rankTeamsWithGemini(this.state, this.env);
          this.state.rankings = aiRank.rankings;
          this.state.rankingMeta = aiRank.rankingMeta;
        }
        await this.saveState();
        this.broadcastState();
        return;
      }

      case 'admin:reveal_rankings': {
        const res = revealRankings(this.state, participantId, nowMs);
        if (!res.ok) return replyError(res.code, res.message);
        const aiRank = await rankTeamsWithGemini(this.state, this.env);
        this.state.rankings = aiRank.rankings;
        this.state.rankingMeta = aiRank.rankingMeta;
        await this.saveState();
        await this.syncAlarm();
        this.broadcastState();
        return;
      }

      case 'admin:transfer': {
        const res = transferAdmin(this.state, participantId, msg.targetId, nowMs);
        if (!res.ok) return replyError(res.code, res.message);
        await this.saveState();
        this.broadcastState();
        return;
      }

      case 'admin:kick': {
        const res = kickParticipant(this.state, participantId, msg.targetId, nowMs);
        if (!res.ok) return replyError(res.code, res.message);
        this.voiceMap.delete(msg.targetId);
        await this.saveState();
        await this.saveVoiceState();
        this.sendTo(msg.targetId, { type: 'kicked', message: 'You were removed by the room admin.' });
        this.broadcastState();
        return;
      }

      case 'chat:send': {
        const res = addUserChat(this.state, participantId, msg.text, nowMs);
        if (!res.ok) return replyError('CHAT_ERROR', res.error);
        await this.saveState();
        this.broadcast({ type: 'chat:message', message: res.message });
        return;
      }

      // ---- WebRTC Voice Chat Signaling (₹0 P2P audio!) ----
      case 'voice:join': {
        this.voiceMap.set(participantId, { muted: Boolean(msg.muted) });
        await this.saveVoiceState();
        this.broadcast({
          type: 'voice:peers',
          voicePeers: this.getVoicePeersList(),
          joinedId: participantId,
        });
        return;
      }

      case 'voice:leave': {
        this.voiceMap.delete(participantId);
        await this.saveVoiceState();
        this.broadcast({
          type: 'voice:peers',
          voicePeers: this.getVoicePeersList(),
          leftId: participantId,
        });
        return;
      }

      case 'voice:mute': {
        if (this.voiceMap.has(participantId)) {
          this.voiceMap.set(participantId, { muted: Boolean(msg.muted) });
          await this.saveVoiceState();
          this.broadcast({
            type: 'voice:peers',
            voicePeers: this.getVoicePeersList(),
          });
        }
        return;
      }

      case 'rtc:offer':
      case 'rtc:answer':
      case 'rtc:ice': {
        if (!msg.targetId) return;
        this.sendTo(msg.targetId, {
          type: msg.type,
          fromId: participantId,
          payload: msg.payload,
        });
        return;
      }

      default:
        return replyError('UNKNOWN_ACTION', `Unsupported action: ${msg.type}`);
    }
  }

  async webSocketClose(ws) {
    await this.ensureLoaded();
    if (!this.state) return;

    const meta = ws.deserializeAttachment?.() || {};
    const participantId = meta.participantId;
    if (!participantId) return;

    // Only mark offline if no other active tab belongs to this participant
    const stillConnected = this.ctx.getWebSockets().some((other) => {
      if (other === ws) return false;
      try {
        return other.deserializeAttachment?.()?.participantId === participantId;
      } catch {
        return false;
      }
    });

    if (!stillConnected) {
      setParticipantOnline(this.state, participantId, false);
      // Automatically pause bidding if ANY participating team owner goes offline!
      const paused = pauseForDisconnect(this.state, participantId, Date.now());
      if (this.voiceMap.has(participantId)) {
        this.voiceMap.delete(participantId);
        await this.saveVoiceState();
        this.broadcast({
          type: 'voice:peers',
          voicePeers: this.getVoicePeersList(),
          leftId: participantId,
        });
      }
      await this.saveState();
      if (paused.ok) await this.syncAlarm();
      this.broadcastState();
    }
  }

  async webSocketError(ws) {
    await this.webSocketClose(ws);
  }

  async alarm() {
    await this.ensureLoaded();
    if (!this.state) return;

    const nowMs = Date.now();

    // Case 0: 5-4-3-2-1-GO! resume countdown finished -> go LIVE!
    if (this.state.status === 'countdown') {
      if (nowMs + 150 < (this.state.countdownEndsAtMs || 0)) {
        await this.ctx.storage.setAlarm(this.state.countdownEndsAtMs);
        return;
      }
      finishResumeCountdown(this.state, nowMs);
      await this.saveState();
      await this.syncAlarm();
      this.broadcastState();
      return;
    }

    if (this.state.status !== 'live') return;

    // Case 1: Active bidding lot expired -> finalize SOLD/UNSOLD & schedule auto-next!
    if (this.state.currentLot) {
      if (nowMs + 250 < this.state.currentLot.deadlineAtMs) {
        await this.ctx.storage.setAlarm(this.state.currentLot.deadlineAtMs);
        return;
      }

      const res = finalizeCurrentLot(this.state, { requireAdmin: false, nowMs });
      if (res.ok) {
        await this.saveState();
        await this.syncAlarm();
        this.broadcast({ type: 'lot:result', result: res.result });
        this.broadcastState();
      }
      return;
    }

    // Case 2: Celebration finished -> automatically bring the next player on the block!
    if (typeof this.state.nextPlayerAtMs === 'number') {
      if (nowMs + 150 < this.state.nextPlayerAtMs) {
        await this.ctx.storage.setAlarm(this.state.nextPlayerAtMs);
        return;
      }
      const nextRes = autoAdvanceNextPlayer(this.state, nowMs);
      await this.saveState();
      await this.syncAlarm();
      if (nextRes.ok) {
        this.broadcastState();
      } else {
        this.broadcastState();
      }
    }
  }
}

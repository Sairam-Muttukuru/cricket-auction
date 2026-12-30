import { Hono } from 'hono';
import { INR_CRORE, INR_LAKH } from '@cricket-auction/shared';
import { errorResponse } from '../utils/errors.js';

export const roomRoutes = new Hono();

const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const ROOM_CODE_PATTERN = /^[A-Za-z0-9]{4,10}$/;

function generateRoomCode(length = 6) {
  const bytes = new Uint8Array(length);
  crypto.getRandomValues(bytes);
  let out = '';
  for (let i = 0; i < length; i += 1) {
    out += CODE_CHARS[bytes[i] % CODE_CHARS.length];
  }
  return out;
}

function getRoomStub(env, code) {
  const normalized = code.trim().toUpperCase();
  const id = env.AUCTION_ROOM.idFromName(normalized);
  return { stub: env.AUCTION_ROOM.get(id), code: normalized };
}

function clampConfig(body) {
  const purseCr = Math.min(200, Math.max(20, Number(body.purseCr) || 100));
  const timerSec = Math.min(60, Math.max(8, Number(body.timerSec) || 20));
  const incrementLakhs = Math.min(100, Math.max(10, Number(body.incrementLakhs) || 20));
  const maxSquadSize = Number(body.maxSquadSize) === 20 ? 20 : 15;
  const rawMin = Number(body.minSquadSize);
  const minSquadSize = Number.isFinite(rawMin)
    ? Math.min(maxSquadSize, Math.max(5, Math.trunc(rawMin)))
    : Math.min(maxSquadSize, 11);
  const maxOverseasInSquad = Math.min(
    10,
    Math.max(2, Number(body.maxOverseasInSquad) || (maxSquadSize === 20 ? 8 : 6))
  );
  const maxOverseasInXi = Math.min(6, Math.max(2, Number(body.maxOverseasInXi) || 4));
  const maxSubstitutes = Math.min(4, Math.max(0, Number(body.maxSubstitutes ?? 4)));

  return {
    startingPurse: purseCr * INR_CRORE,
    bidTimerSeconds: timerSec,
    bidIncrement: incrementLakhs * INR_LAKH,
    minSquadSize,
    maxSquadSize,
    maxOverseasInSquad,
    maxOverseasInXi,
    minDomesticInXi: 11 - maxOverseasInXi,
    maxSubstitutes,
  };
}

// Create a private T20 auction room (creator becomes Admin, no login required)
roomRoutes.post('/api/rooms', async (c) => {
  const body = await c.req.json().catch(() => null);
  if (!body || typeof body !== 'object') {
    return errorResponse(c, 400, 'INVALID_JSON', 'Request body must be valid JSON.');
  }

  const adminName = String(body.adminName || '').trim().slice(0, 30);
  const adminId = String(body.adminId || '').trim().slice(0, 64);
  const roomName = String(body.name || 'T20 Mega Auction').trim().slice(0, 50) || 'T20 Mega Auction';

  if (!adminName) {
    return errorResponse(c, 400, 'NAME_REQUIRED', 'Enter your display name.');
  }
  if (!adminId) {
    return errorResponse(c, 400, 'PARTICIPANT_ID_REQUIRED', 'Missing participant ID.');
  }

  const config = clampConfig(body);

  for (let attempt = 0; attempt < 5; attempt += 1) {
    const code = generateRoomCode(6);
    const { stub } = getRoomStub(c.env, code);
    const initRes = await stub.fetch('https://room.internal/init', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ code, name: roomName, adminId, adminName, config }),
    });

    if (initRes.status === 409) continue;

    const data = await initRes.json();
    if (!initRes.ok) {
      return errorResponse(
        c,
        initRes.status,
        'CREATE_FAILED',
        data?.error?.message || 'Could not create room.'
      );
    }
    return c.json({ code, room: data.room }, 201);
  }

  return errorResponse(
    c,
    500,
    'CODE_COLLISION',
    'Could not generate a unique room code. Please try again.'
  );
});

// Check room metadata before joining
roomRoutes.get('/api/rooms/:code', async (c) => {
  const rawCode = c.req.param('code');
  if (!ROOM_CODE_PATTERN.test(rawCode)) {
    return errorResponse(c, 400, 'INVALID_CODE', 'Invalid room code format.');
  }

  const { stub } = getRoomStub(c.env, rawCode);
  const res = await stub.fetch('https://room.internal/meta');
  const data = await res.json();
  return c.json(data, res.status);
});

// Upgrade live WebSocket directly into the room's SQLite Durable Object
roomRoutes.get('/ws/rooms/:code', async (c) => {
  const rawCode = c.req.param('code');
  if (!ROOM_CODE_PATTERN.test(rawCode)) {
    return errorResponse(c, 400, 'INVALID_CODE', 'Invalid room code format.');
  }

  if (c.req.header('Upgrade')?.toLowerCase() !== 'websocket') {
    return errorResponse(c, 426, 'UPGRADE_REQUIRED', 'Expected a WebSocket upgrade request.');
  }

  const { stub } = getRoomStub(c.env, rawCode);
  return stub.fetch(c.req.raw);
});

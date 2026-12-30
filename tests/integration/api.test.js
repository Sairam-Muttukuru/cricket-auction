import { describe, it, expect, beforeEach } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { createApp } from '../../backend/src/app.js';
import {
  buildClientSnapshot,
  createInitialRoomState,
} from '../../backend/src/services/roomEngine.js';

function createTestD1() {
  const sqlite = new DatabaseSync(':memory:');
  sqlite.exec('PRAGMA foreign_keys = ON;');
  sqlite.exec(readFileSync(resolve('database/migrations/0001_initial_schema.sql'), 'utf8'));
  sqlite.exec(readFileSync(resolve('database/seed/0001_players.sql'), 'utf8'));

  const makeStmt = (sql, params = []) => ({
    bind: (...args) => makeStmt(sql, args),
    async first() {
      return sqlite.prepare(sql).get(...params) ?? null;
    },
    async all() {
      return { results: sqlite.prepare(sql).all(...params) };
    },
    async run() {
      const info = sqlite.prepare(sql).run(...params);
      return { success: true, meta: { changes: info.changes } };
    },
  });

  return {
    prepare: (sql) => makeStmt(sql),
  };
}

function createMockAuctionRoomNamespace() {
  const rooms = new Map();
  return {
    idFromName: (name) => name,
    get: (id) => ({
      async fetch(input, init = {}) {
        const url = new URL(typeof input === 'string' ? input : input.url);
        const state = rooms.get(id);

        if (url.pathname.endsWith('/init')) {
          if (state) {
            return Response.json(
              { error: { code: 'ROOM_EXISTS', message: 'Room exists.' } },
              { status: 409 }
            );
          }
          const body = typeof input === 'string' ? JSON.parse(init.body) : await input.json();
          const created = createInitialRoomState(body);
          rooms.set(id, created);
          return Response.json({ ok: true, room: buildClientSnapshot(created, [], Date.now()) });
        }

        if (url.pathname.endsWith('/meta')) {
          if (!state) {
            return Response.json(
              { error: { code: 'ROOM_NOT_FOUND', message: 'Room not found.' } },
              { status: 404 }
            );
          }
          return Response.json({
            code: state.code,
            name: state.name,
            status: state.status,
            participantCount: state.participants.length,
            claimedTeams: state.teams.filter((t) => t.ownerId).length,
          });
        }

        return Response.json({ error: { code: 'NOT_FOUND', message: 'Unknown.' } }, { status: 404 });
      },
    }),
  };
}

describe('Backend REST & WebSocket guard tests', () => {
  let app;
  let env;

  beforeEach(() => {
    app = createApp();
    env = {
      DB: createTestD1(),
      AUCTION_ROOM: createMockAuctionRoomNamespace(),
      APP_ENV: 'test',
    };
  });

  it('GET /api/health returns ok with 240 seeded IPL players', async () => {
    const res = await app.request('/api/health', {}, env);
    expect(res.status).toBe(200);
    const data = await res.json();
    expect(data.status).toBe('ok');
    expect(data.db).toBe('ok');
    expect(data.playersSeeded).toBe(240);
  });

  it('GET /api/health degrades cleanly (503) if D1 is unavailable', async () => {
    const res = await app.request('/api/health', {}, { ...env, DB: null });
    expect(res.status).toBe(503);
    const data = await res.json();
    expect(data.status).toBe('degraded');
    expect(data.db).toBe('unavailable');
  });

  it('POST /api/rooms validates inputs and creates a room with 11 teams & clamped rules', async () => {
    const badJson = await app.request(
      '/api/rooms',
      { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: 'not-json' },
      env
    );
    expect(badJson.status).toBe(400);

    const missingName = await app.request(
      '/api/rooms',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ adminId: 'p_1' }),
      },
      env
    );
    expect(missingName.status).toBe(400);

    const okRes = await app.request(
      '/api/rooms',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: 'Mega IPL Night',
          adminName: 'Arjun',
          adminId: 'p_admin',
          purseCr: 120,
          minSquadSize: 18, // intentionally > maxSquadSize 15 -> must clamp!
          maxSquadSize: 15,
          maxOverseasInSquad: 6,
          maxSubstitutes: 4,
        }),
      },
      env
    );
    expect(okRes.status).toBe(201);
    const data = await okRes.json();
    expect(data.code).toMatch(/^[A-Z0-9]{6}$/);
    expect(data.room.teams).toHaveLength(11);
    expect(data.room.config.minSquadSize).toBe(15);
    expect(data.room.config.maxSquadSize).toBe(15);
    expect(data.room.config.maxSubstitutes).toBe(4);

    // Metadata lookup works
    const metaRes = await app.request(`/api/rooms/${data.code}`, {}, env);
    expect(metaRes.status).toBe(200);
    const meta = await metaRes.json();
    expect(meta.name).toBe('Mega IPL Night');
    expect(meta.status).toBe('lobby');
  });

  it('rejects malformed room codes, non-existent rooms, and non-WebSocket upgrades', async () => {
    const badCode = await app.request('/api/rooms/x!', {}, env);
    expect(badCode.status).toBe(400);

    const missingRoom = await app.request('/api/rooms/NOPE99', {}, env);
    expect(missingRoom.status).toBe(404);

    const nonWs = await app.request('/ws/rooms/ABC123', {}, env);
    expect(nonWs.status).toBe(426);

    const notFoundApi = await app.request('/api/does-not-exist', {}, env);
    expect(notFoundApi.status).toBe(404);
  });
});

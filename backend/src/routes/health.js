import { Hono } from 'hono';

export const healthRoutes = new Hono();

healthRoutes.get('/health', async (c) => {
  const startedAt = Date.now();
  let dbStatus = 'ok';
  let playerCount = null;

  try {
    const row = await c.env.DB.prepare('SELECT COUNT(*) AS count FROM players').first();
    playerCount = row?.count ?? 0;
  } catch {
    dbStatus = 'unavailable';
  }

  const ok = dbStatus === 'ok';
  return c.json(
    {
      status: ok ? 'ok' : 'degraded',
      service: 'cricket-auction-arena',
      environment: c.env.APP_ENV || 'development',
      db: dbStatus,
      playersSeeded: playerCount,
      latencyMs: Date.now() - startedAt,
      timestamp: new Date().toISOString(),
    },
    ok ? 200 : 503
  );
});

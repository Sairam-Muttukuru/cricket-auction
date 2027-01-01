import { Hono } from 'hono';
import { cors } from 'hono/cors';
import { healthRoutes } from './routes/health.js';
import { roomRoutes } from './routes/rooms.js';
import { ttsRoutes } from './routes/tts.js';
import { AppError, errorResponse } from './utils/errors.js';

export function createApp() {
  const app = new Hono();

  // CORS only when frontend and backend are on separate origins during development
  app.use('/api/*', async (c, next) => {
    const origin = c.req.header('Origin');
    const allowedOrigin = c.env?.ALLOWED_ORIGIN;
    if (origin && (allowedOrigin ? origin === allowedOrigin : c.env?.APP_ENV !== 'production')) {
      return cors({
        origin,
        allowMethods: ['GET', 'POST', 'OPTIONS'],
        allowHeaders: ['Content-Type'],
      })(c, next);
    }
    return next();
  });

  app.onError((err, c) => {
    if (err instanceof AppError) {
      return errorResponse(c, err.status, err.code, err.message, err.details);
    }
    console.error('Unhandled API error:', err);
    return errorResponse(
      c,
      500,
      'INTERNAL_ERROR',
      'An unexpected server error occurred. Please try again.'
    );
  });

  app.route('/api', healthRoutes);
  app.route('/api', ttsRoutes);
  app.route('/', roomRoutes);

  app.notFound((c) => {
    if (c.req.path.startsWith('/api/') || c.req.path.startsWith('/ws/')) {
      return errorResponse(c, 404, 'NOT_FOUND', 'Endpoint not found.');
    }
    if (c.env?.ASSETS) {
      return c.env.ASSETS.fetch(c.req.raw);
    }
    return c.text('Not Found', 404);
  });

  return app;
}

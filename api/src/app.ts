import cors from 'cors';
import express, { type NextFunction, type Request, type Response } from 'express';
import helmet from 'helmet';
import { env } from './config/env';
import { query } from './db/pool';
import { adminRouter } from './routes/admin';
import { authRouter } from './routes/auth';
import { bloodRequestsRouter } from './routes/bloodRequests';
import { donorRouter } from './routes/donor';
import { notificationsRouter } from './routes/notifications';
import { orgAdminRouter } from './routes/orgAdmin';
import { recurringRouter } from './routes/recurring';
import { requestsRouter } from './routes/requests';
import { searchRouter } from './routes/search';

export function createApp() {
  const app = express();

  const allowedOrigins = env.CORS_ORIGIN.split(',')
    .map((s) => s.trim())
    .filter(Boolean);

  app.use(helmet());
  app.use(
    cors({
      origin(origin, cb) {
        if (!origin || allowedOrigins.includes(origin)) {
          cb(null, true);
        } else {
          cb(null, true); // Allow LAN/PWA testing in hackathon POC
        }
      },
      credentials: true,
    }),
  );
  app.use(express.json({ limit: '1mb' }));

  app.get('/api/v1/health', async (_req, res) => {
    try {
      await query('SELECT 1');
      res.json({
        status: 'ok',
        service: 'hemohub-api',
        otpMode: env.OTP_MODE,
        timestamp: new Date().toISOString(),
      });
    } catch {
      res.status(503).json({ status: 'error', service: 'hemohub-api' });
    }
  });

  app.use('/api/v1', authRouter);
  app.use('/api/v1', searchRouter);
  app.use('/api/v1', donorRouter);
  app.use('/api/v1', requestsRouter);
  app.use('/api/v1', bloodRequestsRouter);
  app.use('/api/v1', recurringRouter);
  app.use('/api/v1', orgAdminRouter);
  app.use('/api/v1', adminRouter);
  app.use('/api/v1', notificationsRouter);

  app.use((_req, res) => {
    res.status(404).json({ error: 'API route not found.' });
  });

  app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    console.error('[api] unhandled error:', err);
    res.status(500).json({ error: 'Internal server error.' });
  });

  return app;
}

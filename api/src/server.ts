import http from 'http';
import { createApp } from './app';
import { env } from './config/env';
import { runMigrations } from './db/migrate';
import { seedDatabase } from './db/seed';
import { runWaveTick } from './services/matching';
import { runRecurringReminderTick } from './services/recurring';
import { attachWebSocketHub } from './ws/hub';

async function bootstrap() {
  await runMigrations();
  await seedDatabase();

  const app = createApp();
  const server = http.createServer(app);
  attachWebSocketHub(server);

  server.listen(env.PORT, '0.0.0.0', () => {
    console.log(`[hemohub-api] listening on http://0.0.0.0:${env.PORT}`);
  });

  // Widen quiet donor waves (3 → 5 → 10 → 20 → 40 km) and expire old requests.
  let ticking = false;
  let lastRecurringTickAt = 0;
  setInterval(() => {
    if (ticking) return;
    ticking = true;
    runWaveTick(env.WAVE_INTERVAL_SECONDS)
      .then(async () => {
        const now = Date.now();
        if (now - lastRecurringTickAt >= 5 * 60 * 1000) {
          lastRecurringTickAt = now;
          await runRecurringReminderTick();
        }
      })
      .catch((err) => console.error('[waves] tick failed:', err))
      .finally(() => {
        ticking = false;
      });
  }, 30_000);
}

bootstrap().catch((err) => {
  console.error('[hemohub-api] failed to start:', err);
  process.exit(1);
});

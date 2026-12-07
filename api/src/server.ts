import http from 'http';
import { createApp } from './app';
import { env } from './config/env';
import { runMigrations } from './db/migrate';
import { seedDatabase } from './db/seed';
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
}

bootstrap().catch((err) => {
  console.error('[hemohub-api] failed to start:', err);
  process.exit(1);
});

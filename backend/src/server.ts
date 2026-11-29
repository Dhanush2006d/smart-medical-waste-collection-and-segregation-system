import http from 'http';
import { createApp } from './app';
import { connectDatabase } from './config/database';
import { env } from './config/env';
import { initSocketIO } from './sockets/socketManager';
import { logger } from './utils/logger';

const startServer = async () => {
  await connectDatabase();
  const app = createApp();
  const server = http.createServer(app);
  initSocketIO(server);

  server.listen(env.port, () => {
    logger.info(`Backend server running on http://localhost:${env.port}`, {
      swagger: `http://localhost:${env.port}/api-docs`,
      env: env.nodeEnv
    });
  });
};

startServer().catch((err) => {
  logger.error('Failed to start server', { message: err instanceof Error ? err.message : String(err) });
  process.exit(1);
});

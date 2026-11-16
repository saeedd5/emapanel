// backend/src/server.ts
import app from './app';
import { ENV } from './config/env';
import { prisma } from './utils/prisma';
import {
  startTelegramUserBotPolling,
  stopTelegramUserBotPolling,
} from './modules/telegram/telegram-bot.worker';

const startServer = async () => {
  try {
    await prisma.$connect();
    console.log('✅ PostgreSQL connected successfully via Prisma.');

    const server = app.listen(ENV.PORT, () => {
      console.log(`🚀 EmaPanel Backend Service running on port http://localhost:${ENV.PORT}`);
      startTelegramUserBotPolling();
    });

    const shutdown = async () => {
      console.log('Stopping server gracefully...');
      stopTelegramUserBotPolling();
      server.closeAllConnections?.();
      server.close(async () => {
        await prisma.$disconnect();
        console.log('Server stopped cleanly.');
        process.exit(0);
      });
      setTimeout(() => process.exit(0), 1000).unref();
    };

    process.on('SIGTERM', shutdown);
    process.on('SIGINT', shutdown);
  } catch (error) {
    console.error('❌ Failed to start server:', error);
    process.exit(1);
  }
};

startServer();
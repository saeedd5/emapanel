//backend/src/server.ts
import app from './app';
import { ENV } from './config/env';
import { prisma } from './utils/prisma';

const startServer = async () => {
  try {
    // بررسی کانکشن دیتابیس
    await prisma.$connect();
    console.log('✅ PostgreSQL connected successfully via Prisma.');

    const server = app.listen(ENV.PORT, () => {
      console.log(`🚀 EmaPanel Backend Service running on port http://localhost:${ENV.PORT}`);
    });

    // Graceful Shutdown
    const shutdown = async () => {
      console.log('Stopping server gracefully...');
      server.close(async () => {
        await prisma.$disconnect();
        console.log('Server stopped cleanly.');
        process.exit(0);
      });
    };

    process.on('SIGTERM', shutdown);
    process.on('SIGINT', shutdown);
  } catch (error) {
    console.error('❌ Failed to start server:', error);
    process.exit(1);
  }
};

startServer();
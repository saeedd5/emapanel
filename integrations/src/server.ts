// emapanel/integrations/src/server.ts
import app from './app';
import { ENV } from './config/env';
import { prisma } from './utils/prisma';

const start = async () => {
  try {
    await prisma.$connect();
    console.log('✅ Integrations Service DB connected.');

    app.listen(ENV.PORT, () => {
      console.log(`🚀 [Integration Engine] Running on port http://localhost:${ENV.PORT}`);
    });
  } catch (error) {
    console.error('❌ Failed to start Integrations Service:', error);
    process.exit(1);
  }
};

start();
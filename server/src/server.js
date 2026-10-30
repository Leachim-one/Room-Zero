import { env } from './config/env.js';
import { connectDB } from './config/db.js';
import app from './app.js';

const boot = async () => {
  try {
    // 1. Establish database connection
    await connectDB();

    // 2. Start Express HTTP server
    const server = app.listen(env.PORT, () => {
      console.log(`\n======================================================`);
      console.log(`🏛️  ROOM ZERO SERVER OPERATIONAL`);
      console.log(`📡 Port:        ${env.PORT}`);
      console.log(`🌍 Environment: ${env.NODE_ENV}`);
      console.log(`🕒 Timezone:    ${env.DEFAULT_TZ}`);
      console.log(`🔗 Health:      http://localhost:${env.PORT}/api/v1/health`);
      console.log(`======================================================\n`);
    });

    // Graceful shutdown handling
    const shutdown = async (signal) => {
      console.log(`\nReceived ${signal}. Shutting down Room Zero server gracefully...`);
      server.close(() => {
        console.log('HTTP server closed.');
        process.exit(0);
      });
    };

    process.on('SIGTERM', () => shutdown('SIGTERM'));
    process.on('SIGINT', () => shutdown('SIGINT'));
  } catch (error) {
    console.error('❌ Failed to boot Room Zero server:', error);
    process.exit(1);
  }
};

boot();

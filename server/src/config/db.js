import mongoose from 'mongoose';
import { env } from './env.js';

export const connectDB = async (retries = 8, initialDelay = 3000) => {
  let currentDelay = initialDelay;

  for (let i = 0; i < retries; i++) {
    try {
      const conn = await mongoose.connect(env.MONGODB_URI, {
        serverSelectionTimeoutMS: 30000,
        connectTimeoutMS: 45000,
        socketTimeoutMS: 45000,
        heartbeatFrequencyMS: 10000,
        minPoolSize: 2,
        maxPoolSize: 10,
        maxIdleTimeMS: 60000,
      });
      console.log(`✅ MongoDB Connected: ${conn.connection.host}/${conn.connection.name}`);
      return conn;
    } catch (error) {
      console.error(`❌ MongoDB Connection Attempt ${i + 1}/${retries} Error: ${error.message}`);
      
      if (i === retries - 1) {
        console.error(`\n🚨 CRITICAL: Unable to establish connection to MongoDB Atlas after ${retries} attempts.`);
        console.error(`📌 Likely Root Causes:`);
        console.error(`   1. Atlas IP Access List: Your current IP may not be whitelisted.`);
        console.error(`      -> Go to https://cloud.mongodb.com -> Network Access -> Add IP Address.`);
        console.error(`      -> For development convenience, add 0.0.0.0/0 ("Allow Access From Anywhere").`);
        console.error(`   2. Transient Network Jitter: Cellular/Wi-Fi connection latency exceeded socket timeout.`);
        
        if (env.NODE_ENV === 'production') {
          process.exit(1);
        } else {
          console.warn(`⚠️ Development Mode: Retrying connection in 15 seconds instead of crashing nodemon...\n`);
          await new Promise((res) => setTimeout(res, 15000));
          return connectDB(retries, initialDelay);
        }
      }

      await new Promise((res) => setTimeout(res, currentDelay));
      currentDelay = Math.min(currentDelay * 1.5, 12000);
    }
  }
};

mongoose.connection.on('disconnected', () => {
  console.log('📡 MongoDB connection pool refreshing socket...');
});

mongoose.connection.on('reconnected', () => {
  console.log('✅ MongoDB connection pool ready.');
});

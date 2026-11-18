import '../config/env.js';
import mongoose from 'mongoose';
import { migrateExistingUsdToNaira } from '../services/csCurrency.service.js';

async function main() {
  const uri = process.env.MONGODB_URI;
  if (!uri) {
    console.error('MONGODB_URI is required to run migration');
    process.exit(1);
  }
  await mongoose.connect(uri);
  const result = await migrateExistingUsdToNaira({ applyToAll: true });
  console.log('✅ Migrated existing Room Zero CS money values to Naira (₦):', JSON.stringify(result, null, 2));
  await mongoose.disconnect();
}

main().catch((err) => {
  console.error('Migration failed:', err);
  process.exit(1);
});

import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import { connectDB } from '../src/config/db.js';
import { User } from '../src/models/User.js';
import { CURATED_SCENT_CATALOG } from '../src/modules/scent-guide/scentCatalog.data.js';
import {
  ensureSeededScentCatalog,
  recommendScents,
  getMyselfBudgetCheck,
  logScentPurchaseToTreasury,
} from '../src/modules/scent-guide/scentGuide.service.js';
import { UserScentShelf } from '../src/modules/scent-guide/UserScentShelf.model.js';
import { TreasuryTransaction } from '../src/modules/treasury/TreasuryTransaction.model.js';

describe('P9 Scent Guide: Verified 3,500-35,000 NGN Catalogue, Multi-Tier Recommender & Treasury Bridge', () => {
  let testUser;

  before(async () => {
    await connectDB();
    await ensureSeededScentCatalog();
    const ts = Date.now();
    testUser = await User.create({
      name: `P9 Scent User ${ts}`,
      email: `p9_scent_${ts}@example.com`,
      password: 'Password123!',
      signupDate: new Date(),
    });
  });

  after(async () => {
    if (testUser?._id) {
      await UserScentShelf.deleteMany({ userId: testUser._id });
      await TreasuryTransaction.deleteMany({ userId: testUser._id });
      await User.deleteOne({ _id: testUser._id });
    }
    await mongoose.disconnect();
  });

  it('keeps every catalog item strictly inside 3,500-35,000 NGN with grounded source, date, and similar-in-spirit label', () => {
    assert.ok(CURATED_SCENT_CATALOG.length >= 16);
    const tiers = new Set();
    for (const item of CURATED_SCENT_CATALOG) {
      assert.ok(item.minNgn >= 3500, `${item.name} below 3500 NGN`);
      assert.ok(item.maxNgn <= 35000, `${item.name} above 35000 NGN`);
      assert.ok(item.sourceName && item.sourceUrl.startsWith('https://'), `${item.name} missing source`);
      assert.match(item.lastVerifiedDate, /^\d{4}-\d{2}-\d{2}$/, `${item.name} missing ISO date`);
      if (item.similarInSpiritTo) {
        assert.match(item.similarInSpiritTo, /similar in spirit, not identical/i);
      }
      tiers.add(item.tier);
    }
    assert.equal(tiers.size, 4, 'Catalog must span all 4 budget tiers');
  });

  it('always returns 3-5 options spread across >=3 tiers strictly inside 3,500-35,000 NGN with honesty notes', async () => {
    const combos = [
      { occasion: 'office', climate: 'heat', family: 'fresh_citrus', genderStyle: 'masculine', maxBudgetNgn: 35000 },
      { occasion: 'date', climate: 'harmattan', family: 'amber_sweet', genderStyle: 'unisex', maxBudgetNgn: 25000 },
      { occasion: 'daily', climate: 'humid', family: 'any', genderStyle: 'any', maxBudgetNgn: 15000 },
    ];

    for (const filter of combos) {
      const res = await recommendScents(testUser._id, filter);
      assert.ok(res.recommendations.length >= 3 && res.recommendations.length <= 5);
      assert.ok(res.tiersCovered.length >= 3, `Expected >=3 tiers, got ${res.tiersCovered.length}`);
      for (const rec of res.recommendations) {
        assert.ok(rec.minNgn >= 3500 && rec.maxNgn <= 35000);
      }
      assert.match(res.honesty.subjectivity, /subjective/i);
    }
  });

  it('learns from compliments, checks Treasury Myself budget, and logs purchases cleanly', async () => {
    await UserScentShelf.create({
      userId: testUser._id,
      scentSlug: 'lattafa-fakhar-black',
      status: 'owned',
      rating: 5,
      complimentsCount: 4,
      couldSellInVenture: true,
    });

    const budget = await getMyselfBudgetCheck(testUser._id);
    assert.equal(budget.categoryName, 'Myself');

    const purchase = await logScentPurchaseToTreasury(testUser._id, {
      scentSlug: 'al-rehab-silver-oil-6ml',
      amountNgn: 4500,
    });
    assert.equal(purchase.shelf.status, 'owned');
    assert.equal(purchase.shelf.purchasedNgn, 4500);
  });
});

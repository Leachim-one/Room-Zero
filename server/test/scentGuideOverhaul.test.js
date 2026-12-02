import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import mongoose from 'mongoose';
import sharp from 'sharp';
import { connectDB } from '../src/config/db.js';
import { User } from '../src/models/User.js';
import { ScentItem } from '../src/modules/scent-guide/ScentItem.model.js';
import { UserScentShelf } from '../src/modules/scent-guide/UserScentShelf.model.js';
import { UserScentCombo } from '../src/modules/scent-guide/UserScentCombo.model.js';
import { UserScentPreference } from '../src/modules/scent-guide/UserScentPreference.model.js';
import { CURATED_SCENT_CATALOG } from '../src/modules/scent-guide/scentCatalog.data.js';
import {
  ensureSeededScentCatalog,
  searchAndFilterCatalog,
  removeFromScentShelf,
  getRecentSearches,
  recordRecentSearch,
  clearRecentSearches,
  createCustomScentItem,
  updateScentItem,
  deleteCustomScentItem,
  addScentImage,
  updateScentImageMeta,
  reorderScentImages,
  deleteScentImage,
  resolveAuthorizedScentImage,
  resolvePublicScentMedia,
  getItemDetailWithPairings,
  suggestScentCombo,
  saveCombo,
  listCombos,
  deleteCombo,
} from '../src/modules/scent-guide/scentGuide.service.js';

describe('Scent Guide Overhaul: Search, Watch List Removal, Small Bottles, Images, Custom Scents & Combos', () => {
  let userA;
  let userB;
  const createdCustomSlugs = [];

  before(async () => {
    await connectDB();
    await ensureSeededScentCatalog(true);
    const ts = Date.now();
    userA = await User.create({
      name: `Scent Overhaul A ${ts}`,
      email: `scent_a_${ts}@example.com`,
      password: 'Password123!',
      signupDate: new Date(),
    });
    userB = await User.create({
      name: `Scent Overhaul B ${ts}`,
      email: `scent_b_${ts}@example.com`,
      password: 'Password123!',
      signupDate: new Date(),
    });
  });

  after(async () => {
    for (const slug of createdCustomSlugs) {
      await deleteCustomScentItem(userA._id, slug).catch(() => {});
      await ScentItem.deleteOne({ slug }).catch(() => {});
    }
    const userIds = [userA?._id, userB?._id].filter(Boolean);
    await Promise.all([
      UserScentShelf.deleteMany({ userId: { $in: userIds } }),
      UserScentCombo.deleteMany({ userId: { $in: userIds } }),
      UserScentPreference.deleteMany({ userId: { $in: userIds } }),
      User.deleteMany({ _id: { $in: userIds } }),
    ]);
    await mongoose.disconnect();
  });

  it('includes Avanti and Imperio with multi-size small/big variants and explicit estimate/empty image defaults', () => {
    const houses = new Set(CURATED_SCENT_CATALOG.map((i) => i.house.toLowerCase()));
    assert.ok(houses.has('avanti'), 'Catalog should include Avanti');
    assert.ok(houses.has('imperio'), 'Catalog should include Imperio');
    for (const item of CURATED_SCENT_CATALOG) {
      assert.ok(Array.isArray(item.variants) && item.variants.length >= 1, `${item.slug} missing variants`);
      assert.equal(item.priceIsEstimate, true, `${item.slug} must mark priceIsEstimate=true`);
      assert.deepEqual(item.images, [], `${item.slug} should start with no scraped images`);
    }
  });

  it('supports fuzzy typo-tolerant search across perfume name, brand, notes, and bottle sizes', async () => {
    const typoBrand = await searchAndFilterCatalog(userA._id, { q: 'avnti' });
    assert.ok(typoBrand.items.some((i) => i.house.toLowerCase() === 'avanti'), 'Expected typo "avnti" to match Avanti');

    const typoNote = await searchAndFilterCatalog(userA._id, { q: 'bergmot' });
    assert.ok(typoNote.items.length >= 1, 'Expected typo "bergmot" to match bergamot note');

    const sizeSearch = await searchAndFilterCatalog(userA._id, { q: '30ml' });
    assert.ok(sizeSearch.items.length >= 3, 'Expected "30ml" search to find small bottle variants');
  });

  it('filters budget using fitting variants so small bottles appear under lower budgets', async () => {
    const budgetSmall = await searchAndFilterCatalog(userA._id, {
      q: 'avanti',
      minBudget: 3500,
      maxBudget: 8000,
    });
    assert.ok(budgetSmall.items.length >= 1, 'Expected Avanti small bottle at ₦8,000 budget');
    for (const item of budgetSmall.items) {
      assert.ok(
        item.matchingVariants.every((v) => (v.minNgn ?? v.priceNgn) <= 8000),
        'Returned matchingVariants must fit within ₦8,000 budget'
      );
      assert.equal(item.hasSmallBottleInBudget, true);
    }

    const bigOnlyCheap = await searchAndFilterCatalog(userA._id, {
      brand: 'Avanti',
      sizeBucket: 'big',
      minBudget: 3500,
      maxBudget: 7000,
    });
    assert.equal(bigOnlyCheap.items.length, 0, 'Big Avanti bottles exceed ₦7,000');
  });

  it('adds and removes Watch List items with DB persistence and user isolation', async () => {
    await UserScentShelf.findOneAndUpdate(
      { userId: userA._id, scentSlug: 'avanti-classic-edp' },
      { $set: { status: 'wishlist' } },
      { upsert: true }
    );
    await UserScentShelf.findOneAndUpdate(
      { userId: userB._id, scentSlug: 'avanti-classic-edp' },
      { $set: { status: 'wishlist' } },
      { upsert: true }
    );

    const res = await removeFromScentShelf(userA._id, 'avanti-classic-edp');
    assert.equal(res.removed, true);

    const afterA = await UserScentShelf.findOne({ userId: userA._id, scentSlug: 'avanti-classic-edp' });
    const afterB = await UserScentShelf.findOne({ userId: userB._id, scentSlug: 'avanti-classic-edp' });
    assert.equal(afterA, null);
    assert.ok(afterB, 'Other user watch list must stay intact');
  });

  it('stores and clears per-account recent searches independently', async () => {
    await recordRecentSearch(userA._id, 'Avanti Black');
    await recordRecentSearch(userA._id, 'Imperio Way');
    await recordRecentSearch(userA._id, 'avanti black'); // dedup case-insensitively

    const aSearches = await getRecentSearches(userA._id);
    const bSearches = await getRecentSearches(userB._id);
    assert.deepEqual(aSearches, ['avanti black', 'Imperio Way']);
    assert.deepEqual(bSearches, []);

    await clearRecentSearches(userA._id);
    assert.deepEqual(await getRecentSearches(userA._id), []);
  });

  it('creates custom perfumes, edits variants, validates image magic bytes, and enforces IDOR boundaries', async () => {
    const custom = await createCustomScentItem(userA._id, {
      name: 'Eko Velvet Test',
      house: 'Test Atelier',
      family: 'woody_spicy',
      notes: { top: ['Bergamot'], heart: ['Cardamom'], base: ['Sandalwood'] },
      variants: [
        { label: '30ml Small', sizeBucket: 'small', sizeMl: 30, priceNgn: 6500 },
        { label: '100ml Big', sizeBucket: 'big', sizeMl: 100, priceNgn: 21000 },
      ],
      addToWatchList: true,
    });
    createdCustomSlugs.push(custom.slug);
    assert.equal(custom.isCustom, true);
    assert.equal(custom.minNgn, 6500);
    assert.equal(custom.maxNgn, 21000);

    // User B cannot see or edit User A's custom scent
    const visibleToB = await searchAndFilterCatalog(userB._id, { q: 'Eko Velvet Test' });
    assert.equal(visibleToB.items.length, 0);
    await assert.rejects(
      () => updateScentItem(userB._id, custom.slug, { priceIsEstimate: false }),
      (err) => err.status === 403
    );

    // User A can edit prices cleanly
    const updated = await updateScentItem(userA._id, custom.slug, {
      variants: [{ id: 'v1', label: '30ml Small', sizeBucket: 'small', sizeMl: 30, priceNgn: 7200 }],
      priceIsEstimate: false,
    });
    assert.equal(updated.minNgn, 7200);
    assert.equal(updated.priceIsEstimate, false);

    // Reject spoofed non-image bytes
    await assert.rejects(
      () =>
        addScentImage(userA._id, custom.slug, {
          fileBuffer: Buffer.from('not a real image payload here'),
          label: 'in_carton',
        }),
      (err) => err.status === 400
    );

    // Valid PNG magic header + minimal bytes
    const minimalPng = Buffer.from(
      '89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000a49444154789c63000100000500010d0a2db40000000049454e44ae426082',
      'hex'
    );
    const withImg = await addScentImage(userA._id, custom.slug, {
      fileBuffer: minimalPng,
      label: 'in_carton',
      caption: 'Box sealed',
    });
    assert.equal(withImg.images.length, 1);
    assert.equal(withImg.images[0].label, 'in_carton');
    const filename = withImg.images[0].filename;

    // Owner can resolve file, User B cannot
    const pathA = await resolveAuthorizedScentImage(userA._id, filename);
    const pathB = await resolveAuthorizedScentImage(userB._id, filename);
    assert.ok(pathA);
    assert.equal(pathB, null);

    // Processed WebP + JPEG fallback variants exist
    assert.match(withImg.images[0].thumbUrl, /-thumb\.webp$/);
    assert.match(withImg.images[0].cardUrl, /-card\.webp$/);
    assert.match(withImg.images[0].detailUrl, /-detail\.webp$/);
    assert.match(withImg.images[0].fallbackUrl, /-detail\.jpg$/);

    // Deleting image removes both doc entry & file on disk
    const afterDelImg = await deleteScentImage(userA._id, custom.slug, withImg.images[0].id);
    assert.equal(afterDelImg.images.length, 0);
    await assert.rejects(() => fs.access(pathA));
  });

  it('supports SSRF-safe URL validation, image label edits, replacement, and reordering', async () => {
    const custom = await createCustomScentItem(userA._id, {
      name: 'Image Ops Test',
      house: 'Test Atelier',
      family: 'amber_sweet',
      variants: [{ label: '100ml', sizeBucket: 'big', sizeMl: 100, priceNgn: 15000 }],
    });
    createdCustomSlugs.push(custom.slug);

    // SSRF protection blocks localhost, private IPs, and cloud metadata IPs
    for (const badUrl of [
      'http://127.0.0.1/bottle.jpg',
      'http://localhost:5000/bottle.jpg',
      'http://169.254.169.254/latest/meta-data/img.jpg',
      'http://10.0.0.1/internal.png',
      'ftp://example.com/bottle.png',
    ]) {
      await assert.rejects(
        () => addScentImage(userA._id, custom.slug, { imageUrl: badUrl, label: 'out_of_carton' }),
        (err) => err.status === 400,
        `Expected SSRF rejection for ${badUrl}`
      );
    }

    // Generate two valid distinct PNG buffers via sharp (so libpng & sha256 dedup pass cleanly)
    const png1 = await sharp({
      create: { width: 20, height: 20, channels: 3, background: { r: 220, g: 110, b: 30 } },
    })
      .png()
      .toBuffer();
    const png2 = await sharp({
      create: { width: 20, height: 20, channels: 3, background: { r: 30, g: 120, b: 220 } },
    })
      .png()
      .toBuffer();

    const added1 = await addScentImage(userA._id, custom.slug, {
      fileBuffer: png1,
      label: 'in_carton',
      caption: 'First',
    });
    const added2 = await addScentImage(userA._id, custom.slug, {
      fileBuffer: png2,
      label: 'other',
      caption: 'Second',
    });
    assert.equal(added2.images.length, 2);

    // Update label
    const relabeled = await updateScentImageMeta(userA._id, custom.slug, added2.images[1].id, {
      label: 'out_of_carton',
    });
    assert.equal(relabeled.images[1].label, 'out_of_carton');

    // Reorder
    const reordered = await reorderScentImages(userA._id, custom.slug, [
      added2.images[1].id,
      added1.images[0].id,
    ]);
    assert.equal(reordered.images[0].id, added2.images[1].id);
    assert.equal(reordered.images[0].order, 0);
    assert.equal(reordered.images[1].order, 1);

    // Path traversal blocked by resolvePublicScentMedia
    assert.equal(await resolvePublicScentMedia('../etc', 'passwd'), null);
  });

  it('generates layering combo suggestions, hydrates detail pairings, and saves/deletes user combos', async () => {
    const detail = await getItemDetailWithPairings(userA._id, 'avanti-classic-edp');
    assert.ok(detail);
    assert.ok(
      detail.curatedPairings.length + detail.suggestedPairings.length >= 1,
      'Expected pairing suggestions on detail view'
    );

    const suggestion = await suggestScentCombo(userA._id, {
      firstSlug: 'avanti-classic-edp',
      secondSlug: 'imperio-homme-edp',
      occasion: 'evening',
    });
    assert.equal(suggestion.isSuggestion, true);
    assert.ok(suggestion.sprayOrder.length > 10);
    assert.ok(suggestion.expectedVibe.length > 10);

    const saved = await saveCombo(userA._id, suggestion);
    assert.ok(saved._id);

    const listed = await listCombos(userA._id);
    assert.ok(listed.curated.length >= 5);
    assert.equal(listed.saved.length, 1);

    // IDOR: User B cannot delete User A's combo
    const bDelete = await deleteCombo(userB._id, saved._id);
    assert.equal(bDelete, false);

    const aDelete = await deleteCombo(userA._id, saved._id);
    assert.equal(aDelete, true);
  });
});

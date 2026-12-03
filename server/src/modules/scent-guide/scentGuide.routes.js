import { Router } from 'express';
import multer from 'multer';
import { z } from 'zod';
import { requireAuth } from '../../middleware/auth.middleware.js';
import { validate } from '../../middleware/validate.middleware.js';
import { requireModule } from '../navigation/requireModule.middleware.js';
import { ScentItem } from './ScentItem.model.js';
import { UserScentShelf } from './UserScentShelf.model.js';
import {
  ensureSeededScentCatalog,
  searchAndFilterCatalog,
  recommendScents,
  getMyselfBudgetCheck,
  logScentPurchaseToTreasury,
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
  listCombos,
  saveCombo,
  deleteCombo,
  SCENT_TIERS,
  SCENT_HONESTY_NOTES,
} from './scentGuide.service.js';

const router = Router();
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 },
});

router.use(requireAuth, requireModule('scent_lab'));

router.get('/catalog', async (req, res, next) => {
  try {
    const [catalogData, budgetCheck, recentSearches] = await Promise.all([
      searchAndFilterCatalog(req.user._id, {
        q: req.query.q || '',
        brand: req.query.brand || 'all',
        family: req.query.family || 'all',
        sizeBucket: req.query.sizeBucket || 'all',
        minBudget: req.query.minBudget ?? null,
        maxBudget: req.query.maxBudget ?? null,
        sort: req.query.sort || 'relevance',
        page: req.query.page ? Number(req.query.page) : 1,
        limit: req.query.limit ? Number(req.query.limit) : 60,
      }),
      getMyselfBudgetCheck(req.user._id),
      getRecentSearches(req.user._id),
    ]);

    res.json({
      success: true,
      data: {
        items: catalogData.items,
        totalCount: catalogData.totalCount,
        page: catalogData.page,
        limit: catalogData.limit,
        totalPages: catalogData.totalPages,
        brands: catalogData.brands,
        recentSearches,
        tiers: SCENT_TIERS,
        honesty: SCENT_HONESTY_NOTES,
        budgetCheck,
      },
    });
  } catch (err) {
    next(err);
  }
});

router.get('/items/:slug', async (req, res, next) => {
  try {
    const data = await getItemDetailWithPairings(req.user._id, req.params.slug);
    if (!data) return res.status(404).json({ success: false, message: 'Perfume not found.' });
    res.json({ success: true, data });
  } catch (err) {
    next(err);
  }
});

const scentItemWriteSchema = z.object({
  body: z
    .object({
      name: z.string().trim().min(1).max(160).optional(),
      brand: z.string().trim().max(120).optional(),
      house: z.string().trim().max(120).optional(),
      family: z.string().trim().max(80).optional(),
      notesSummary: z.string().trim().max(800).optional(),
      priceNgn: z.coerce.number().min(0).max(50000000).optional(),
    })
    .passthrough(),
});

router.post('/items', validate(scentItemWriteSchema), async (req, res, next) => {
  try {
    const item = await createCustomScentItem(req.user._id, req.body || {});
    res.status(201).json({ success: true, data: item });
  } catch (err) {
    if (err.status) return res.status(err.status).json({ success: false, message: err.message });
    next(err);
  }
});

router.patch('/items/:slug', validate(scentItemWriteSchema), async (req, res, next) => {
  try {
    const item = await updateScentItem(req.user._id, req.params.slug, req.body || {});
    if (!item) return res.status(404).json({ success: false, message: 'Perfume not found.' });
    res.json({ success: true, data: item });
  } catch (err) {
    if (err.status) return res.status(err.status).json({ success: false, message: err.message });
    next(err);
  }
});

router.delete('/items/:slug', async (req, res, next) => {
  try {
    const result = await deleteCustomScentItem(req.user._id, req.params.slug);
    if (!result) return res.status(404).json({ success: false, message: 'Perfume not found.' });
    res.json({ success: true, data: result });
  } catch (err) {
    if (err.status) return res.status(err.status).json({ success: false, message: err.message });
    next(err);
  }
});

router.post('/items/:slug/images', upload.single('image'), async (req, res, next) => {
  try {
    const updated = await addScentImage(req.user._id, req.params.slug, {
      fileBuffer: req.file?.buffer || null,
      imageUrl: req.body?.imageUrl || '',
      label: req.body?.label || 'other',
      caption: req.body?.caption || '',
      replaceImageId: req.body?.replaceImageId || null,
    });
    if (!updated) return res.status(404).json({ success: false, message: 'Perfume not found.' });
    res.status(201).json({ success: true, data: updated });
  } catch (err) {
    if (err.status) return res.status(err.status).json({ success: false, message: err.message });
    next(err);
  }
});

router.patch('/items/:slug/images/reorder', async (req, res, next) => {
  try {
    const updated = await reorderScentImages(req.user._id, req.params.slug, req.body?.imageIds);
    if (!updated) return res.status(404).json({ success: false, message: 'Perfume not found.' });
    res.json({ success: true, data: updated });
  } catch (err) {
    if (err.status) return res.status(err.status).json({ success: false, message: err.message });
    next(err);
  }
});

router.patch('/items/:slug/images/:imageId', async (req, res, next) => {
  try {
    const updated = await updateScentImageMeta(req.user._id, req.params.slug, req.params.imageId, {
      label: req.body?.label,
      caption: req.body?.caption,
    });
    if (!updated) return res.status(404).json({ success: false, message: 'Perfume not found.' });
    res.json({ success: true, data: updated });
  } catch (err) {
    if (err.status) return res.status(err.status).json({ success: false, message: err.message });
    next(err);
  }
});

router.delete('/items/:slug/images/:imageId', async (req, res, next) => {
  try {
    const updated = await deleteScentImage(req.user._id, req.params.slug, req.params.imageId);
    if (!updated) return res.status(404).json({ success: false, message: 'Perfume not found.' });
    res.json({ success: true, data: updated });
  } catch (err) {
    if (err.status) return res.status(err.status).json({ success: false, message: err.message });
    next(err);
  }
});

router.get('/media/:slug/:filename', async (req, res, next) => {
  try {
    const filePath = await resolvePublicScentMedia(req.params.slug, req.params.filename);
    if (!filePath) return res.status(404).json({ success: false, message: 'Image not found.' });
    res.setHeader('Cache-Control', 'private, max-age=604800');
    res.sendFile(filePath);
  } catch (err) {
    next(err);
  }
});

router.get('/images/:filename', async (req, res, next) => {
  try {
    const filePath = await resolveAuthorizedScentImage(req.user._id, req.params.filename);
    if (!filePath) return res.status(404).json({ success: false, message: 'Image not found.' });
    res.setHeader('Cache-Control', 'private, max-age=86400');
    res.sendFile(filePath);
  } catch (err) {
    next(err);
  }
});

router.get('/recommend', async (req, res, next) => {
  try {
    const data = await recommendScents(req.user._id, {
      occasion: req.query.occasion || 'any',
      climate: req.query.climate || 'any',
      family: req.query.family || 'any',
      genderStyle: req.query.genderStyle || 'any',
      maxBudgetNgn: req.query.maxBudgetNgn ? Number(req.query.maxBudgetNgn) : 35000,
    });
    const budgetCheck = await getMyselfBudgetCheck(req.user._id);
    res.json({ success: true, data: { ...data, budgetCheck } });
  } catch (err) {
    next(err);
  }
});

router.get('/budget-check', async (req, res, next) => {
  try {
    const data = await getMyselfBudgetCheck(req.user._id);
    res.json({ success: true, data });
  } catch (err) {
    next(err);
  }
});

router.put('/shelf/:slug', async (req, res, next) => {
  try {
    await ensureSeededScentCatalog();
    const exists = await ScentItem.findOne({
      slug: req.params.slug,
      $or: [{ isCustom: { $ne: true } }, { createdByUserId: req.user._id }],
    }).lean();
    if (!exists) return res.status(404).json({ success: false, message: 'Scent not found.' });

    const { status, rating, couldSellInVenture, addComplimentNote } = req.body || {};
    const update = {};
    if (['wishlist', 'owned', 'tested'].includes(status)) update.status = status;
    if (rating !== undefined && rating !== null) {
      update.rating = Math.max(1, Math.min(5, Number(rating) || 3));
    }
    if (typeof couldSellInVenture === 'boolean') update.couldSellInVenture = couldSellInVenture;

    const ops = {};
    if (Object.keys(update).length) ops.$set = update;
    if (req.body?.incrementCompliment) {
      ops.$inc = { complimentsCount: 1 };
      if (addComplimentNote && String(addComplimentNote).trim()) {
        ops.$push = { complimentNotes: String(addComplimentNote).trim().slice(0, 200) };
      }
    }

    const doc = await UserScentShelf.findOneAndUpdate(
      { userId: req.user._id, scentSlug: req.params.slug },
      Object.keys(ops).length ? ops : { $setOnInsert: { status: 'wishlist' } },
      { upsert: true, new: true }
    ).lean();

    res.json({ success: true, data: doc });
  } catch (err) {
    next(err);
  }
});

router.delete('/shelf/:slug', async (req, res, next) => {
  try {
    const result = await removeFromScentShelf(req.user._id, req.params.slug);
    res.json({ success: true, data: result });
  } catch (err) {
    next(err);
  }
});

router.get('/recent-searches', async (req, res, next) => {
  try {
    const searches = await getRecentSearches(req.user._id);
    res.json({ success: true, data: { searches } });
  } catch (err) {
    next(err);
  }
});

router.post('/recent-searches', async (req, res, next) => {
  try {
    const searches = await recordRecentSearch(req.user._id, req.body?.query || '');
    res.json({ success: true, data: { searches } });
  } catch (err) {
    next(err);
  }
});

router.delete('/recent-searches', async (req, res, next) => {
  try {
    const searches = await clearRecentSearches(req.user._id);
    res.json({ success: true, data: { searches } });
  } catch (err) {
    next(err);
  }
});

router.get('/combos', async (req, res, next) => {
  try {
    const data = await listCombos(req.user._id);
    res.json({ success: true, data });
  } catch (err) {
    next(err);
  }
});

router.post('/combos/suggest', async (req, res, next) => {
  try {
    const suggestion = await suggestScentCombo(req.user._id, {
      firstSlug: req.body?.firstSlug,
      secondSlug: req.body?.secondSlug,
      occasion: req.body?.occasion || 'versatile',
    });
    res.json({ success: true, data: suggestion });
  } catch (err) {
    if (err.status) return res.status(err.status).json({ success: false, message: err.message });
    next(err);
  }
});

router.post('/combos', async (req, res, next) => {
  try {
    const combo = await saveCombo(req.user._id, req.body || {});
    res.status(201).json({ success: true, data: combo });
  } catch (err) {
    if (err.status) return res.status(err.status).json({ success: false, message: err.message });
    next(err);
  }
});

router.delete('/combos/:id', async (req, res, next) => {
  try {
    const removed = await deleteCombo(req.user._id, req.params.id);
    if (!removed) return res.status(404).json({ success: false, message: 'Combo not found.' });
    res.json({ success: true, data: { deleted: true } });
  } catch (err) {
    next(err);
  }
});

router.post('/log-purchase', async (req, res, next) => {
  try {
    const { scentSlug, amountNgn, note } = req.body || {};
    if (!scentSlug) return res.status(400).json({ success: false, message: 'scentSlug is required.' });
    const data = await logScentPurchaseToTreasury(req.user._id, { scentSlug, amountNgn, note });
    if (!data) return res.status(404).json({ success: false, message: 'Scent not found.' });
    res.status(201).json({ success: true, data });
  } catch (err) {
    next(err);
  }
});

router.get('/venture-candidates', async (req, res, next) => {
  try {
    await ensureSeededScentCatalog();
    const flagged = await UserScentShelf.find({ userId: req.user._id, couldSellInVenture: true }).lean();
    const slugs = flagged.map((f) => f.scentSlug);
    const items = await ScentItem.find({ slug: { $in: slugs } }).lean();
    res.json({ success: true, data: items });
  } catch (err) {
    next(err);
  }
});

export default router;

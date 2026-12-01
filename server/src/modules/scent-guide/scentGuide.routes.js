import { Router } from 'express';
import { requireAuth } from '../../middleware/auth.middleware.js';
import { requireModule } from '../navigation/requireModule.middleware.js';
import { ScentItem } from './ScentItem.model.js';
import { UserScentShelf } from './UserScentShelf.model.js';
import {
  ensureSeededScentCatalog,
  recommendScents,
  getMyselfBudgetCheck,
  logScentPurchaseToTreasury,
  SCENT_TIERS,
  SCENT_HONESTY_NOTES,
} from './scentGuide.service.js';

const router = Router();
router.use(requireAuth, requireModule('scent_lab'));

router.get('/catalog', async (req, res, next) => {
  try {
    await ensureSeededScentCatalog();
    const [items, shelfDocs, budgetCheck] = await Promise.all([
      ScentItem.find({}).sort({ minNgn: 1 }).lean(),
      UserScentShelf.find({ userId: req.user._id }).lean(),
      getMyselfBudgetCheck(req.user._id),
    ]);
    const shelfMap = new Map(shelfDocs.map((s) => [s.scentSlug, s]));
    const merged = items.map((it) => ({ ...it, shelf: shelfMap.get(it.slug) || null }));
    res.json({
      success: true,
      data: {
        items: merged,
        tiers: SCENT_TIERS,
        honesty: SCENT_HONESTY_NOTES,
        budgetCheck,
      },
    });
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
    const exists = await ScentItem.findOne({ slug: req.params.slug }).lean();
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

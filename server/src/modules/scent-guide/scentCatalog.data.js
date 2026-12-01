import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const SEED_JSON_PATH = path.join(__dirname, 'scentCatalog.seed.json');

const parsedSeed = JSON.parse(fs.readFileSync(SEED_JSON_PATH, 'utf8'));

export const SCENT_TIERS = Object.freeze([
  { id: '3500-8000', label: '₦3,500 – ₦8,000 (Small Bottles, Oils & Decants)', min: 3500, max: 8000 },
  { id: '8000-15000', label: '₦8,000 – ₦15,000 (Everyday Value Sprays)', min: 8000, max: 15000 },
  { id: '15000-25000', label: '₦15,000 – ₦25,000 (Middle Eastern Standouts)', min: 15000, max: 25000 },
  { id: '25000-35000', label: '₦25,000 – ₦35,000 (Signature Beast-Mode Tier)', min: 25000, max: 35000 },
]);

export const SCENT_HONESTY_NOTES = Object.freeze({
  subjectivity:
    'Fragrance taste is deeply subjective and chemistry varies by skin. No perfume guarantees turning heads — test on your own skin first.',
  fxDisclaimer:
    'All listed NGN prices are approximate retail/decant estimates (2026-12-01) for Lagos/Nigeria markets and shift with exchange rates — edit any price anytime or verify with your vendor.',
  authenticityChecklist: [
    'Verify the printed batch code on the box AND bottle match, then check manufacture date on CheckFresh or CheckCosmetic.',
    'Check the Middle Eastern hologram sticker (Lattafa, Armaf, Afnan, Rasasi) — crisp 3D foil, never blurry photocopies.',
    'Inspect the atomizer collar and glass seams: real bottles sit flush with clean crimping and zero leaking around the neck.',
    'Be wary of ₦10,000–₦18,000 listings claiming to be full 100ml Dior, Creed, or Tom Ford — those are almost certainly counterfeits.',
    'Prefer established Nigerian fragrance retailers or 5ml/10ml decants from trusted splitters before committing to a full bottle.',
  ],
  decantStrategy:
    'Before spending ₦20,000–₦35,000 on a blind buy, get a 5ml–10ml decant or 30ml small bottle (₦3,500–₦8,000) and wear it in real Lagos heat/AC for 3 days to verify skin performance.',
});

export const CURATED_SCENT_CATALOG = (parsedSeed.catalog || []).map((item) => ({
  ...item,
  priceIsEstimate: item.priceIsEstimate !== false,
  images: Array.isArray(item.images) ? item.images : [],
}));

export const CURATED_SCENT_COMBOS = (parsedSeed.combos || []).map((c) => ({
  ...c,
  expectedVibe: c.expectedVibe || c.vibe || '',
  sprayOrder: c.sprayOrder || c.sprayInstructions || '',
  blendedNotes: Array.isArray(c.blendedNotes)
    ? c.blendedNotes
    : String(c.notesBlend || '')
        .split(/[,+]|\band\b/i)
        .map((s) => s.trim())
        .filter(Boolean)
        .slice(0, 6),
}));
export const SCENT_CATALOG_METADATA = parsedSeed.metadata || {};

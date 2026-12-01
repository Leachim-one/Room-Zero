import React, { useEffect, useState } from 'react';
import {
  Sparkles,
  ShieldCheck,
  Heart,
  Star,
  Wallet,
  ShoppingBag,
  ExternalLink,
  AlertTriangle,
  ThumbsUp,
  Store,
} from 'lucide-react';
import api from '../../api/axios';
import { useToast } from '../../context/ToastContext';

function formatNgn(n) {
  return `₦${Number(n || 0).toLocaleString()}`;
}

export default function ScentLabPage() {
  const toast = useToast();
  const [tab, setTab] = useState('recommend'); // 'recommend' | 'catalog' | 'shelf' | 'authenticity'
  const [loading, setLoading] = useState(true);
  const [catalogData, setCatalogData] = useState({ items: [], tiers: [], honesty: null, budgetCheck: null });
  const [recData, setRecData] = useState({ recommendations: [], tiersCovered: [], honesty: null, budgetCheck: null });

  // Filters
  const [occasion, setOccasion] = useState('any');
  const [climate, setClimate] = useState('heat');
  const [family, setFamily] = useState('any');
  const [genderStyle, setGenderStyle] = useState('masculine');
  const [maxBudgetNgn, setMaxBudgetNgn] = useState(35000);

  const loadAll = async () => {
    try {
      const [catRes, recRes] = await Promise.all([
        api.get('/scent-guide/catalog'),
        api.get('/scent-guide/recommend', {
          params: { occasion, climate, family, genderStyle, maxBudgetNgn },
        }),
      ]);
      setCatalogData(catRes.data?.data || { items: [], tiers: [], honesty: null, budgetCheck: null });
      setRecData(recRes.data?.data || { recommendations: [], tiersCovered: [], honesty: null, budgetCheck: null });
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to load Scent Guide.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll();
  }, []);

  const refreshRecommendations = async (overrides = {}) => {
    const params = {
      occasion: overrides.occasion ?? occasion,
      climate: overrides.climate ?? climate,
      family: overrides.family ?? family,
      genderStyle: overrides.genderStyle ?? genderStyle,
      maxBudgetNgn: overrides.maxBudgetNgn ?? maxBudgetNgn,
    };
    try {
      const res = await api.get('/scent-guide/recommend', { params });
      setRecData(res.data?.data || recData);
    } catch {
      toast.error('Could not update recommendations.');
    }
  };

  const updateShelf = async (slug, patch, successMsg = 'Shelf updated.') => {
    try {
      await api.put(`/scent-guide/shelf/${slug}`, patch);
      toast.success(successMsg);
      await loadAll();
    } catch {
      toast.error('Could not update shelf.');
    }
  };

  const handleLogPurchase = async (item) => {
    const estPrice = Math.round((item.minNgn + item.maxNgn) / 2);
    try {
      const res = await api.post('/scent-guide/log-purchase', {
        scentSlug: item.slug,
        amountNgn: estPrice,
      });
      const logged = res.data?.data?.treasuryLogged;
      toast.success(
        logged
          ? `Marked owned & logged ${formatNgn(estPrice)} in Treasury (Myself)!`
          : `Marked "${item.name}" as owned.`
      );
      await loadAll();
    } catch {
      toast.error('Failed to log purchase.');
    }
  };

  if (loading) {
    return (
      <div className="p-6 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-sm text-[var(--text-secondary)]">
        Loading Scent Guide (₦3,500 – ₦35,000)...
      </div>
    );
  }

  const shelfItems = (catalogData.items || []).filter((i) => i.shelf);
  const ventureCandidates = shelfItems.filter((i) => i.shelf?.couldSellInVenture);
  const honesty = recData.honesty || catalogData.honesty;
  const budgetCheck = recData.budgetCheck || catalogData.budgetCheck;

  const renderScentCard = (item) => (
    <div
      key={item.slug}
      className="p-4 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] shadow-[var(--shadow-sm)] flex flex-col justify-between gap-3"
    >
      <div className="space-y-2">
        <div className="flex items-start justify-between gap-2">
          <div>
            <span className="text-[11px] font-semibold uppercase tracking-wide text-[var(--accent)]">
              {item.house} • {item.sizeMl}ml {item.type.replace('_', ' ')}
            </span>
            <h3 className="font-display text-base font-bold text-[var(--text-primary)]">{item.name}</h3>
          </div>
          <span className="px-2.5 py-1 rounded-lg bg-[var(--success-soft)] text-[var(--success)] text-xs font-bold font-mono shrink-0">
            {formatNgn(item.minNgn)}–{formatNgn(item.maxNgn)}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
          <span className="px-2 py-0.5 rounded bg-[var(--bg-inset)] text-[var(--text-secondary)]">
            Tier: ₦{item.tier}
          </span>
          <span className="px-2 py-0.5 rounded bg-[var(--bg-inset)] text-[var(--text-secondary)]">
            Projection {item.projectionScore}/5
          </span>
          <span className="px-2 py-0.5 rounded bg-[var(--bg-inset)] text-[var(--text-secondary)]">
            ~{item.longevityHours}h longevity
          </span>
          <span className="px-2 py-0.5 rounded bg-[var(--bg-inset)] text-[var(--text-secondary)]">
            {item.climateFit?.join(', ')}
          </span>
        </div>

        <div className="p-2.5 rounded-xl bg-[var(--bg-inset)] text-xs space-y-1">
          <p>
            <strong className="text-[var(--text-primary)]">Top:</strong>{' '}
            <span className="text-[var(--text-secondary)]">{item.notes?.top?.join(', ')}</span>
          </p>
          <p>
            <strong className="text-[var(--text-primary)]">Heart:</strong>{' '}
            <span className="text-[var(--text-secondary)]">{item.notes?.heart?.join(', ')}</span>
          </p>
          <p>
            <strong className="text-[var(--text-primary)]">Base:</strong>{' '}
            <span className="text-[var(--text-secondary)]">{item.notes?.base?.join(', ')}</span>
          </p>
        </div>

        {item.similarInSpiritTo && (
          <p className="text-[11px] text-[var(--text-secondary)] italic">
            Reference vibe: {item.similarInSpiritTo}
          </p>
        )}

        {item.matchReasons?.length > 0 && (
          <p className="text-[11px] text-[var(--accent)] font-medium">Why picked: {item.matchReasons.join(' • ')}</p>
        )}

        <p className="text-[11px] text-[var(--text-tertiary)]">
          Decant/Wear tip: {item.decantTip}
        </p>

        <div className="flex items-center justify-between text-[11px] text-[var(--text-tertiary)] pt-1 border-t border-[var(--border-subtle)]">
          <span>Verified: {item.lastVerifiedDate}</span>
          <a
            href={item.sourceUrl}
            target="_blank"
            rel="noreferrer"
            className="text-[var(--accent)] hover:underline inline-flex items-center gap-1"
          >
            Source <ExternalLink className="w-3 h-3" />
          </a>
        </div>
      </div>

      {/* Actions */}
      <div className="flex flex-wrap items-center gap-1.5 pt-1">
        <button
          type="button"
          onClick={() => updateShelf(item.slug, { status: 'wishlist' }, `Added ${item.name} to wishlist.`)}
          className={`min-h-[36px] px-2.5 py-1 rounded-lg text-xs font-semibold inline-flex items-center gap-1 border ${
            item.shelf?.status === 'wishlist'
              ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
              : 'border-[var(--border-subtle)] bg-[var(--bg-inset)] text-[var(--text-secondary)]'
          }`}
        >
          <Heart className="w-3.5 h-3.5" /> Wishlist
        </button>

        <button
          type="button"
          onClick={() => handleLogPurchase(item)}
          className={`min-h-[36px] px-2.5 py-1 rounded-lg text-xs font-semibold inline-flex items-center gap-1 ${
            item.shelf?.status === 'owned'
              ? 'bg-[var(--success)] text-white'
              : 'bg-[var(--accent)] text-[var(--text-on-accent)]'
          }`}
        >
          <ShoppingBag className="w-3.5 h-3.5" />
          {item.shelf?.status === 'owned' ? 'Owned' : 'Bought → Log Treasury'}
        </button>

        <button
          type="button"
          onClick={() =>
            updateShelf(
              item.slug,
              { incrementCompliment: true },
              `Logged compliment for ${item.name}! Recommender updated.`
            )
          }
          className="min-h-[36px] px-2.5 py-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-inset)] text-xs font-medium text-[var(--text-primary)] inline-flex items-center gap-1"
          title="Log a real compliment — feeds into your future recommendations"
        >
          <ThumbsUp className="w-3.5 h-3.5 text-[var(--accent)]" />
          +1 ({item.shelf?.complimentsCount || 0})
        </button>

        <button
          type="button"
          onClick={() =>
            updateShelf(
              item.slug,
              { couldSellInVenture: !item.shelf?.couldSellInVenture },
              item.shelf?.couldSellInVenture
                ? 'Removed from Perfume Venture list.'
                : 'Flagged "Could sell this" for Perfume E-commerce Venture!'
            )
          }
          className={`min-h-[36px] px-2.5 py-1 rounded-lg text-xs font-medium inline-flex items-center gap-1 border ${
            item.shelf?.couldSellInVenture
              ? 'border-[var(--warning)] bg-[var(--warning-soft)] text-[var(--warning)]'
              : 'border-[var(--border-subtle)] bg-[var(--bg-inset)] text-[var(--text-secondary)]'
          }`}
        >
          <Store className="w-3.5 h-3.5" />
          {item.shelf?.couldSellInVenture ? 'Venture Pick' : 'Could Sell'}
        </button>
      </div>
    </div>
  );

  return (
    <div className="space-y-5 max-w-6xl mx-auto min-w-0" data-testid="scent-guide-page">
      {/* Header */}
      <div className="p-5 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] shadow-[var(--shadow-sm)] space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h1 className="font-display text-2xl font-bold text-[var(--text-primary)] flex items-center gap-2">
              <Sparkles className="w-6 h-6 text-[var(--accent)]" />
              Scent Guide (₦3,500 – ₦35,000)
            </h1>
            <p className="text-xs sm:text-sm text-[var(--text-secondary)] mt-0.5">
              Grounded fragrance recommendations across 4 real Nigerian budget tiers — with climate fit, authenticity checks, and Treasury &ldquo;Myself&rdquo; budget awareness.
            </p>
          </div>
          <div className="flex items-center gap-1.5 flex-wrap">
            {[
              { id: 'recommend', label: 'Recommender' },
              { id: 'catalog', label: `Catalogue (${catalogData.items?.length || 0})` },
              { id: 'shelf', label: `My Shelf (${shelfItems.length})` },
              { id: 'authenticity', label: 'Fake Check & Decants' },
            ].map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id)}
                className={`min-h-[38px] px-3 py-1.5 rounded-xl text-xs font-semibold transition-colors ${
                  tab === t.id
                    ? 'bg-[var(--accent)] text-[var(--text-on-accent)]'
                    : 'bg-[var(--bg-inset)] text-[var(--text-secondary)]'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
        </div>

        {/* Treasury Myself Budget Check Banner */}
        {budgetCheck && (
          <div className="p-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-inset)] text-xs flex items-center gap-2 text-[var(--text-secondary)]">
            <Wallet className="w-4 h-4 text-[var(--accent)] shrink-0" />
            <span>
              <strong className="text-[var(--text-primary)]">Treasury &ldquo;Myself&rdquo; Check:</strong> {budgetCheck.note}
            </span>
          </div>
        )}

        {/* Honesty Banner */}
        {honesty && (
          <div className="p-3 rounded-xl border border-[var(--warning-border)] bg-[var(--warning-soft)] text-xs text-[var(--text-primary)] flex items-start gap-2">
            <AlertTriangle className="w-4 h-4 text-[var(--warning)] shrink-0 mt-0.5" />
            <span>
              {honesty.subjectivity} {honesty.fxDisclaimer}
            </span>
          </div>
        )}
      </div>

      {/* TAB 1: RECOMMENDER */}
      {tab === 'recommend' && (
        <div className="space-y-4">
          <div className="p-4 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] grid grid-cols-2 sm:grid-cols-5 gap-2.5">
            <label className="text-xs space-y-1">
              <span className="text-[var(--text-secondary)] font-medium">Occasion</span>
              <select
                value={occasion}
                onChange={(e) => {
                  setOccasion(e.target.value);
                  refreshRecommendations({ occasion: e.target.value });
                }}
                className="w-full min-h-[38px] px-2.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-inset)] text-xs"
              >
                <option value="any">Any Occasion</option>
                <option value="daily">Daily</option>
                <option value="office">Office / Meetings</option>
                <option value="date">Date / Evening</option>
                <option value="church_formal">Church / Formal</option>
                <option value="hot_day">Hot Day</option>
              </select>
            </label>

            <label className="text-xs space-y-1">
              <span className="text-[var(--text-secondary)] font-medium">Climate</span>
              <select
                value={climate}
                onChange={(e) => {
                  setClimate(e.target.value);
                  refreshRecommendations({ climate: e.target.value });
                }}
                className="w-full min-h-[38px] px-2.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-inset)] text-xs"
              >
                <option value="heat">Lagos Heat</option>
                <option value="humid">Humid Rainy</option>
                <option value="harmattan">Harmattan Cool</option>
                <option value="evening">Evening / AC</option>
                <option value="any">Any Weather</option>
              </select>
            </label>

            <label className="text-xs space-y-1">
              <span className="text-[var(--text-secondary)] font-medium">Family</span>
              <select
                value={family}
                onChange={(e) => {
                  setFamily(e.target.value);
                  refreshRecommendations({ family: e.target.value });
                }}
                className="w-full min-h-[38px] px-2.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-inset)] text-xs"
              >
                <option value="any">Any Family</option>
                <option value="fresh_citrus">Fresh Citrus</option>
                <option value="woody_spicy">Woody Spicy</option>
                <option value="amber_sweet">Amber Sweet</option>
                <option value="aquatic_clean">Aquatic Clean</option>
                <option value="aromatic_fougere">Aromatic Fougère</option>
              </select>
            </label>

            <label className="text-xs space-y-1">
              <span className="text-[var(--text-secondary)] font-medium">Style</span>
              <select
                value={genderStyle}
                onChange={(e) => {
                  setGenderStyle(e.target.value);
                  refreshRecommendations({ genderStyle: e.target.value });
                }}
                className="w-full min-h-[38px] px-2.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-inset)] text-xs"
              >
                <option value="masculine">Masculine</option>
                <option value="unisex">Unisex</option>
                <option value="any">Both</option>
              </select>
            </label>

            <label className="text-xs space-y-1">
              <span className="text-[var(--text-secondary)] font-medium">Preferred Cap</span>
              <select
                value={maxBudgetNgn}
                onChange={(e) => {
                  const val = Number(e.target.value);
                  setMaxBudgetNgn(val);
                  refreshRecommendations({ maxBudgetNgn: val });
                }}
                className="w-full min-h-[38px] px-2.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-inset)] text-xs"
              >
                <option value={8000}>Up to ₦8,000</option>
                <option value={15000}>Up to ₦15,000</option>
                <option value={25000}>Up to ₦25,000</option>
                <option value={35000}>Up to ₦35,000</option>
              </select>
            </label>
          </div>

          <p className="text-xs text-[var(--text-secondary)]">
            Showing <strong>{recData.recommendations?.length || 0}</strong> options spread across{' '}
            <strong>{recData.tiersCovered?.length || 0}</strong> price tiers (all strictly within ₦3,500–₦35,000).
          </p>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {(recData.recommendations || []).map(renderScentCard)}
          </div>
        </div>
      )}

      {/* TAB 2: FULL CATALOGUE */}
      {tab === 'catalog' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {(catalogData.items || []).map(renderScentCard)}
        </div>
      )}

      {/* TAB 3: MY SHELF & VENTURE BRIDGE */}
      {tab === 'shelf' && (
        <div className="space-y-4">
          {ventureCandidates.length > 0 && (
            <div className="p-4 rounded-2xl border border-[var(--warning-border)] bg-[var(--warning-soft)] space-y-2">
              <h3 className="font-display text-sm font-bold text-[var(--text-primary)] flex items-center gap-1.5">
                <Store className="w-4 h-4 text-[var(--warning)]" />
                Perfume E-Commerce Venture Shortlist ({ventureCandidates.length})
              </h3>
              <p className="text-xs text-[var(--text-secondary)]">
                Scents you marked &ldquo;Could Sell&rdquo; — ready to reuse as test SKUs in your Ventures Perfume track.
              </p>
              <div className="flex flex-wrap gap-2">
                {ventureCandidates.map((c) => (
                  <span
                    key={c.slug}
                    className="px-2.5 py-1 rounded-lg bg-[var(--bg-surface)] text-xs font-semibold text-[var(--text-primary)]"
                  >
                    {c.house} {c.name} ({formatNgn(c.minNgn)}–{formatNgn(c.maxNgn)})
                  </span>
                ))}
              </div>
            </div>
          )}

          {shelfItems.length === 0 ? (
            <p className="text-sm text-[var(--text-secondary)] p-6 rounded-2xl border border-dashed border-[var(--border-default)] text-center">
              No scents saved yet. Add wishlist items, log purchases, or tap +1 Compliment from the Recommender.
            </p>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {shelfItems.map((item) => (
                <div key={item.slug} className="space-y-2">
                  {renderScentCard(item)}
                  <div className="px-4 py-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-inset)] flex items-center justify-between text-xs">
                    <span className="text-[var(--text-secondary)]">Your Rating:</span>
                    <div className="flex items-center gap-1">
                      {[1, 2, 3, 4, 5].map((r) => (
                        <button
                          key={r}
                          type="button"
                          onClick={() => updateShelf(item.slug, { rating: r }, `Rated ${item.name} ${r}/5.`)}
                          className={`p-1 rounded ${
                            (item.shelf?.rating || 0) >= r ? 'text-amber-500' : 'text-[var(--text-tertiary)]'
                          }`}
                        >
                          <Star className="w-4 h-4 fill-current" />
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 4: AUTHENTICITY & DECANT STRATEGY */}
      {tab === 'authenticity' && honesty && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="p-5 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] space-y-3">
            <h2 className="font-display text-base font-bold text-[var(--text-primary)] flex items-center gap-2">
              <ShieldCheck className="w-5 h-5 text-[var(--success)]" />
              Avoiding Counterfeit Perfumes in Nigeria
            </h2>
            <ul className="space-y-2 text-xs sm:text-sm text-[var(--text-secondary)] list-disc pl-5">
              {honesty.authenticityChecklist.map((tip, i) => (
                <li key={i}>{tip}</li>
              ))}
            </ul>
          </div>

          <div className="p-5 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] space-y-3">
            <h2 className="font-display text-base font-bold text-[var(--text-primary)]">
              Smart Decant Strategy (Zero Blind-Buy Regret)
            </h2>
            <p className="text-xs sm:text-sm text-[var(--text-secondary)] leading-relaxed">
              {honesty.decantStrategy}
            </p>
            <div className="p-3.5 rounded-xl bg-[var(--bg-inset)] text-xs text-[var(--text-secondary)] space-y-1">
              <p className="font-semibold text-[var(--text-primary)]">3-Day Lagos Skin Test Rule:</p>
              <p>Day 1: Wear outdoors in midday heat (check if it turns sour or disappears).</p>
              <p>Day 2: Wear in AC/office (check projection politely — never choke a room).</p>
              <p>Day 3: Check shirt collar 12 hours later before committing ₦20k–₦35k to a full bottle.</p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

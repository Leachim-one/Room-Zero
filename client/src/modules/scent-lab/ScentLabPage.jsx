import React, { useEffect, useState, useRef, useCallback } from 'react';
import {
  Search,
  X,
  Plus,
  Sparkles,
  Wallet,
  Layers,
  Heart,
  ShieldCheck,
  SlidersHorizontal,
  History,
  Undo2,
  AlertTriangle,
  Store,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react';
import api from '../../api/axios';
import { useToast } from '../../context/ToastContext';
import ScentCard from './ScentCard';
import ScentDetailModal from './ScentDetailModal';
import AddCustomScentModal from './AddCustomScentModal';
import ScentCombinationsView from './ScentCombinationsView';
import {
  FAMILY_LABELS,
  TIER_QUICK_CARDS,
  formatNgn,
} from './scentUtils';

const TABS = [
  { id: 'budget', label: 'Budget Board', icon: Wallet },
  { id: 'catalog', label: 'Catalog & Search', icon: Search },
  { id: 'combos', label: 'Combinations', icon: Layers },
  { id: 'shelf', label: 'Watch List', icon: Heart },
  { id: 'authenticity', label: 'Fake Check & Decants', icon: ShieldCheck },
];

export default function ScentLabPage() {
  const toast = useToast();
  const [tab, setTab] = useState('budget');
  const [loading, setLoading] = useState(true);

  // Main data stores
  const [catalogState, setCatalogState] = useState({
    items: [],
    totalCount: 0,
    page: 1,
    totalPages: 1,
    brands: [],
    recentSearches: [],
    tiers: [],
    honesty: null,
    budgetCheck: null,
  });
  const [allShelfItems, setAllShelfItems] = useState([]);
  const [recData, setRecData] = useState({
    recommendations: [],
    tiersCovered: [],
    honesty: null,
    budgetCheck: null,
  });
  const [combosData, setCombosData] = useState({ curated: [], saved: [] });

  // Global search + catalog filter controls
  const [searchInput, setSearchInput] = useState('');
  const [debouncedQuery, setDebouncedQuery] = useState('');
  const [brandFilter, setBrandFilter] = useState('all');
  const [familyFilter, setFamilyFilter] = useState('all');
  const [sizeBucketFilter, setSizeBucketFilter] = useState('all'); // 'all' | 'small' | 'big'
  const [sortBy, setSortBy] = useState('relevance');
  const [page, setPage] = useState(1);

  // Budget board slider & recommender controls
  const [budgetCeiling, setBudgetCeiling] = useState(15000);
  const [minBudgetSlider, setMinBudgetSlider] = useState(3500);
  const [applyBudgetToCatalog, setApplyBudgetToCatalog] = useState(false);
  const [recOccasion, setRecOccasion] = useState('any');
  const [recClimate, setRecClimate] = useState('heat');
  const [recGender, setRecGender] = useState('any');

  // Watch list filter
  const [shelfStatusFilter, setShelfStatusFilter] = useState('all');

  // Modals & Undo toast
  const [detailSlug, setDetailSlug] = useState(null);
  const [showAddModal, setShowAddModal] = useState(false);
  const [comboSeedPair, setComboSeedPair] = useState(null);
  const [undoBanner, setUndoBanner] = useState(null);
  const undoTimerRef = useRef(null);

  // Debounce top search bar
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedQuery(searchInput.trim());
      setPage(1);
    }, 220);
    return () => clearTimeout(timer);
  }, [searchInput]);

  const fetchCatalog = useCallback(
    async (overrides = {}) => {
      const qVal = overrides.q ?? debouncedQuery;
      const activeBudgetMax =
        overrides.maxBudget !== undefined
          ? overrides.maxBudget
          : tab === 'budget' || applyBudgetToCatalog
            ? budgetCeiling
            : null;
      const activeBudgetMin =
        overrides.minBudget !== undefined
          ? overrides.minBudget
          : tab === 'budget' || applyBudgetToCatalog
            ? minBudgetSlider
            : null;

      try {
        const res = await api.get('/scent-guide/catalog', {
          params: {
            q: qVal,
            brand: overrides.brand ?? brandFilter,
            family: overrides.family ?? familyFilter,
            sizeBucket: overrides.sizeBucket ?? sizeBucketFilter,
            minBudget: activeBudgetMin || undefined,
            maxBudget: activeBudgetMax || undefined,
            sort: overrides.sort ?? sortBy,
            page: overrides.page ?? page,
            limit: 36,
          },
        });
        const data = res.data?.data;
        if (data) setCatalogState(data);
      } catch (err) {
        toast.error(err.response?.data?.message || 'Failed to load catalog.');
      }
    },
    [
      debouncedQuery,
      brandFilter,
      familyFilter,
      sizeBucketFilter,
      sortBy,
      page,
      tab,
      applyBudgetToCatalog,
      budgetCeiling,
      minBudgetSlider,
    ]
  );

  const fetchAllShelfSnapshot = useCallback(async () => {
    try {
      const res = await api.get('/scent-guide/catalog', {
        params: { limit: 100 },
      });
      const items = res.data?.data?.items || [];
      setAllShelfItems(items);
    } catch {
      // silent
    }
  }, []);

  const fetchRecommendations = useCallback(
    async (overrides = {}) => {
      try {
        const res = await api.get('/scent-guide/recommend', {
          params: {
            occasion: overrides.occasion ?? recOccasion,
            climate: overrides.climate ?? recClimate,
            family: overrides.family ?? familyFilter,
            genderStyle: overrides.genderStyle ?? recGender,
            maxBudgetNgn: overrides.maxBudgetNgn ?? budgetCeiling,
          },
        });
        if (res.data?.data) setRecData(res.data.data);
      } catch {
        // silent
      }
    },
    [recOccasion, recClimate, familyFilter, recGender, budgetCeiling]
  );

  const fetchCombos = useCallback(async () => {
    try {
      const res = await api.get('/scent-guide/combos');
      if (res.data?.data) setCombosData(res.data.data);
    } catch {
      // silent
    }
  }, []);

  useEffect(() => {
    let active = true;
    setLoading(true);
    Promise.all([fetchCatalog(), fetchAllShelfSnapshot(), fetchRecommendations(), fetchCombos()])
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  // Re-fetch filtered catalog when query/filters/tab change
  useEffect(() => {
    if (!loading) {
      fetchCatalog();
    }
  }, [
    debouncedQuery,
    brandFilter,
    familyFilter,
    sizeBucketFilter,
    sortBy,
    page,
    tab,
    budgetCeiling,
    minBudgetSlider,
    applyBudgetToCatalog,
  ]);

  const recordSearchTerm = async (term) => {
    const clean = String(term || '').trim();
    if (clean.length < 2) return;
    try {
      const res = await api.post('/scent-guide/recent-searches', { query: clean });
      setCatalogState((prev) => ({
        ...prev,
        recentSearches: res.data?.data?.searches || prev.recentSearches,
      }));
    } catch {
      // non-fatal
    }
  };

  const handleClearRecentSearches = async () => {
    const prev = catalogState.recentSearches;
    setCatalogState((s) => ({ ...s, recentSearches: [] }));
    try {
      await api.delete('/scent-guide/recent-searches');
    } catch {
      setCatalogState((s) => ({ ...s, recentSearches: prev }));
      toast.error('Could not clear recent searches.');
    }
  };

  const patchItemShelfLocally = (slug, nextShelf) => {
    const updater = (list) =>
      (list || []).map((it) => (it.slug === slug ? { ...it, shelf: nextShelf } : it));
    setCatalogState((prev) => ({ ...prev, items: updater(prev.items) }));
    setAllShelfItems((prev) => updater(prev));
    setRecData((prev) => ({
      ...prev,
      recommendations: updater(prev.recommendations),
    }));
  };

  const showUndoRemoval = (item, previousShelf) => {
    if (undoTimerRef.current) clearTimeout(undoTimerRef.current);
    setUndoBanner({
      slug: item.slug,
      name: `${item.house} ${item.name}`,
      previousShelf,
    });
    undoTimerRef.current = setTimeout(() => {
      setUndoBanner(null);
    }, 6000);
  };

  const handleUndoRemove = async () => {
    if (!undoBanner) return;
    const { slug, name, previousShelf } = undoBanner;
    if (undoTimerRef.current) clearTimeout(undoTimerRef.current);
    setUndoBanner(null);

    patchItemShelfLocally(slug, previousShelf || { status: 'wishlist', rating: 4 });
    try {
      const res = await api.put(`/scent-guide/shelf/${slug}`, {
        status: previousShelf?.status || 'wishlist',
        rating: previousShelf?.rating,
        couldSellInVenture: previousShelf?.couldSellInVenture,
      });
      patchItemShelfLocally(slug, res.data?.data || previousShelf);
      toast.success(`Restored ${name} to Watch List.`);
    } catch {
      patchItemShelfLocally(slug, null);
      toast.error('Could not restore item.');
    }
  };

  const handleToggleWatchList = async (item) => {
    const previousShelf = item.shelf || null;

    if (previousShelf) {
      // Optimistic removal
      patchItemShelfLocally(item.slug, null);
      try {
        await api.delete(`/scent-guide/shelf/${item.slug}`);
        showUndoRemoval(item, previousShelf);
      } catch {
        // Rollback on failure
        patchItemShelfLocally(item.slug, previousShelf);
        toast.error('Failed to remove from Watch List. Rolled back.');
      }
    } else {
      const optimisticShelf = {
        scentSlug: item.slug,
        status: 'wishlist',
        complimentsCount: 0,
        couldSellInVenture: false,
      };
      patchItemShelfLocally(item.slug, optimisticShelf);
      try {
        const res = await api.put(`/scent-guide/shelf/${item.slug}`, { status: 'wishlist' });
        patchItemShelfLocally(item.slug, res.data?.data || optimisticShelf);
        toast.success(`Added ${item.name} to Watch List.`);
      } catch {
        patchItemShelfLocally(item.slug, null);
        toast.error('Could not add to Watch List.');
      }
    }
  };

  const handleUpdateShelfField = async (item, patch, message) => {
    const previousShelf = item.shelf || null;
    const mergedOptimistic = { ...(previousShelf || { status: 'wishlist', complimentsCount: 0 }), ...patch };
    if (patch.incrementCompliment) {
      mergedOptimistic.complimentsCount = (previousShelf?.complimentsCount || 0) + 1;
    }
    patchItemShelfLocally(item.slug, mergedOptimistic);
    try {
      const res = await api.put(`/scent-guide/shelf/${item.slug}`, patch);
      patchItemShelfLocally(item.slug, res.data?.data || mergedOptimistic);
      if (message) toast.success(message);
    } catch {
      patchItemShelfLocally(item.slug, previousShelf);
      toast.error('Could not update shelf.');
    }
  };

  const handleLogPurchase = async (item) => {
    const defaultAmount = item.effectiveMinNgn ?? item.minNgn;
    try {
      const res = await api.post('/scent-guide/log-purchase', {
        scentSlug: item.slug,
        amountNgn: defaultAmount,
      });
      const updatedShelf = res.data?.data?.shelf;
      if (updatedShelf) patchItemShelfLocally(item.slug, updatedShelf);
      toast.success(
        res.data?.data?.treasuryLogged
          ? `Logged ${formatNgn(defaultAmount)} in Treasury & marked Owned.`
          : 'Marked Owned in your collection.'
      );
      fetchCatalog();
    } catch {
      toast.error('Failed to log purchase.');
    }
  };

  const handleItemUpdated = (updatedItem) => {
    const replaceIn = (list) =>
      (list || []).map((it) => (it.slug === updatedItem.slug ? updatedItem : it));
    setCatalogState((prev) => ({ ...prev, items: replaceIn(prev.items) }));
    setAllShelfItems((prev) => replaceIn(prev));
    setRecData((prev) => ({ ...prev, recommendations: replaceIn(prev.recommendations) }));
  };

  const handleItemDeleted = (deletedSlug) => {
    const removeFrom = (list) => (list || []).filter((it) => it.slug !== deletedSlug);
    setCatalogState((prev) => ({
      ...prev,
      items: removeFrom(prev.items),
      totalCount: Math.max(0, prev.totalCount - 1),
    }));
    setAllShelfItems((prev) => removeFrom(prev));
  };

  const savedItems = allShelfItems.filter((it) => Boolean(it.shelf));
  const filteredSavedItems = savedItems.filter((it) => {
    if (shelfStatusFilter === 'venture') return Boolean(it.shelf?.couldSellInVenture);
    if (shelfStatusFilter !== 'all') return it.shelf?.status === shelfStatusFilter;
    return true;
  });

  const budgetFittingCombos = (combosData.curated || []).filter(
    (c) => (c.combinedMinNgn || 0) <= budgetCeiling + 5000
  );

  const smallBottleHighlights = catalogState.items.filter((it) =>
    (it.matchingVariants || []).some((v) => v.sizeBucket === 'small') &&
    (it.variants || []).some((v) => v.sizeBucket === 'big' && (v.minNgn ?? v.priceNgn) > budgetCeiling)
  );

  const handleSearchSubmit = (e) => {
    e.preventDefault();
    if (searchInput.trim().length >= 2) {
      recordSearchTerm(searchInput.trim());
    }
    if (tab !== 'catalog') {
      setTab('catalog');
    }
  };

  const applyTierQuickJump = (tierCard) => {
    setMinBudgetSlider(tierCard.min);
    setBudgetCeiling(tierCard.max);
    fetchRecommendations({ maxBudgetNgn: tierCard.max });
  };

  const budgetCheck = catalogState.budgetCheck || recData.budgetCheck;
  const honesty = catalogState.honesty || recData.honesty;

  return (
    <div className="max-w-7xl mx-auto px-3 sm:px-6 py-4 sm:py-6 space-y-5 text-[var(--text-primary)]">
      {/* Header Title Row */}
      <header className="space-y-4">
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3">
          <div>
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight">Scent Guide</h1>
            <p className="text-xs sm:text-sm text-[var(--text-secondary)] mt-0.5">
              Nigeria-tuned fragrance organizer (₦3,500–₦35,000+), small &amp; big bottle pricing, layering combos, and bottle photos.
            </p>
          </div>

          <div className="flex items-center gap-2.5 flex-wrap">
            {budgetCheck?.available && budgetCheck?.hasBudgetSet && (
              <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-xs">
                <Wallet className="w-3.5 h-3.5 text-[var(--accent-text)]" />
                <span className="text-[var(--text-muted)]">Myself allowance:</span>
                <span className="font-bold tabular-nums">{formatNgn(budgetCheck.remainingNgn)}</span>
              </div>
            )}
            <button
              type="button"
              onClick={() => setShowAddModal(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold bg-[var(--accent)] text-[var(--accent-ink)] hover:bg-[var(--accent-hover)] shadow-sm transition-colors"
            >
              <Plus className="w-4 h-4" />
              Add Perfume
            </button>
          </div>
        </div>

        {/* Dedicated Full-Width Navigation Tab Bar (Fixes desktop tab wrapping/misalignment bug) */}
        <nav
          aria-label="Scent Guide sections"
          data-testid="scent-header-tabs"
          className="flex items-center gap-2 overflow-x-auto pb-1 border-b border-[var(--border-subtle)]"
        >
          {TABS.map(({ id, label, icon: Icon }) => {
            const active = tab === id;
            const badgeCount = id === 'shelf' ? savedItems.length : id === 'catalog' ? catalogState.totalCount : null;
            return (
              <button
                key={id}
                type="button"
                onClick={() => setTab(id)}
                aria-current={active ? 'page' : undefined}
                className={`shrink-0 h-10 px-3.5 rounded-xl inline-flex items-center gap-2 text-xs sm:text-sm font-medium whitespace-nowrap transition-colors border ${
                  active
                    ? 'bg-[var(--accent)] text-[var(--accent-ink)] border-[var(--accent)] shadow-sm'
                    : 'bg-[var(--bg-surface)] text-[var(--text-secondary)] border-[var(--border-subtle)] hover:text-[var(--text-primary)] hover:border-[var(--border-strong)]'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span>{label}</span>
                {badgeCount !== null && (
                  <span
                    className={`px-1.5 py-0.5 rounded-full text-[10px] font-bold tabular-nums ${
                      active ? 'bg-white/20 text-white' : 'bg-[var(--bg-inset)] text-[var(--text-muted)]'
                    }`}
                  >
                    {badgeCount}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        {/* Top Search Bar + Recent Searches */}
        <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3 sm:p-4 space-y-2.5 shadow-sm">
          <form onSubmit={handleSearchSubmit} className="flex flex-col sm:flex-row gap-2">
            <div className="relative flex-1">
              <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-[var(--text-muted)]" />
              <input
                type="search"
                value={searchInput}
                onChange={(e) => {
                  const val = e.target.value;
                  setSearchInput(val);
                  if (val.trim().length > 0 && tab !== 'catalog') {
                    setTab('catalog');
                  }
                }}
                placeholder="Search by perfume, brand (Avanti, Imperio, Lattafa), note (vanilla, oud), or size (30ml)..."
                aria-label="Search perfumes"
                className="w-full h-10 pl-10 pr-9 rounded-xl text-sm border border-[var(--border-subtle)] bg-[var(--bg-inset)] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:ring-2 focus:ring-[var(--accent)]"
              />
              {searchInput && (
                <button
                  type="button"
                  onClick={() => {
                    setSearchInput('');
                    setDebouncedQuery('');
                  }}
                  aria-label="Clear search"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>
            <button
              type="submit"
              className="h-10 px-4 rounded-xl text-xs sm:text-sm font-semibold bg-[var(--bg-elevated)] border border-[var(--border-subtle)] hover:border-[var(--accent)] transition-colors whitespace-nowrap"
            >
              Search Catalog
            </button>
          </form>

          {(catalogState.recentSearches || []).length > 0 && (
            <div className="flex items-center gap-1.5 flex-wrap text-xs">
              <span className="inline-flex items-center gap-1 text-[var(--text-muted)] mr-1">
                <History className="w-3.5 h-3.5" />
                Recent:
              </span>
              {catalogState.recentSearches.map((term) => (
                <button
                  key={term}
                  type="button"
                  onClick={() => {
                    setSearchInput(term);
                    setDebouncedQuery(term);
                    setTab('catalog');
                  }}
                  className="px-2.5 py-1 rounded-full bg-[var(--bg-inset)] border border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:border-[var(--border-strong)] transition-colors"
                >
                  {term}
                </button>
              ))}
              <button
                type="button"
                onClick={handleClearRecentSearches}
                className="ml-auto text-[11px] text-[var(--text-muted)] hover:text-[var(--danger)] underline"
              >
                Clear recent
              </button>
            </div>
          )}
        </div>
      </header>

      {/* TAB 1: BUDGET BOARD (₦3,500 – ₦35,000 + Small Bottles + Combos + Recommender) */}
      {tab === 'budget' && (
        <div className="space-y-6">
          {/* Interactive Budget Board */}
          <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 sm:p-5 space-y-4">
            <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3">
              <div>
                <h2 className="text-lg font-bold flex items-center gap-2">
                  <Wallet className="w-5 h-5 text-[var(--accent-text)]" />
                  Budget Board (₦3,500 – ₦35,000)
                </h2>
                <p className="text-xs text-[var(--text-secondary)] mt-0.5">
                  Small bottles &amp; decants keep big-name scents affordable — slide your max budget to see every size that fits.
                </p>
              </div>
              <div className="text-left md:text-right">
                <div className="text-xs text-[var(--text-muted)]">Active Budget Ceiling</div>
                <div className="text-2xl font-bold tabular-nums text-[var(--accent-text)]">
                  {formatNgn(minBudgetSlider)} – {formatNgn(budgetCeiling)}
                </div>
              </div>
            </div>

            {/* Slider */}
            <div className="space-y-1.5">
              <input
                type="range"
                min={3500}
                max={35000}
                step={500}
                value={budgetCeiling}
                onChange={(e) => {
                  const val = Number(e.target.value);
                  setMinBudgetSlider(3500);
                  setBudgetCeiling(val);
                }}
                onMouseUp={() => fetchRecommendations({ maxBudgetNgn: budgetCeiling })}
                onTouchEnd={() => fetchRecommendations({ maxBudgetNgn: budgetCeiling })}
                aria-label="Maximum perfume budget in Naira"
                className="w-full accent-[var(--accent)] cursor-pointer"
              />
              <div className="flex justify-between text-[11px] text-[var(--text-muted)] tabular-nums">
                <span>₦3,500 (Oils / 10–30ml)</span>
                <span>₦15,000</span>
                <span>₦25,000</span>
                <span>₦35,000 (Full Bottles)</span>
              </div>
            </div>

            {/* 4 Tier Quick-Jump Cards */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5">
              {TIER_QUICK_CARDS.map((t) => {
                const selected = budgetCeiling >= t.min && budgetCeiling <= t.max;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => applyTierQuickJump(t)}
                    className={`text-left rounded-xl p-3 border transition-all ${
                      selected
                        ? 'border-[var(--accent)] bg-[var(--accent-tint)]/50 shadow-sm'
                        : 'border-[var(--border-subtle)] bg-[var(--bg-inset)] hover:border-[var(--border-strong)]'
                    }`}
                  >
                    <div className="text-sm font-bold tabular-nums">{t.title}</div>
                    <div className="text-[11px] text-[var(--text-muted)] mt-0.5">{t.subtitle}</div>
                  </button>
                );
              })}
            </div>

            {/* Quick size/sort strip inside Budget Board */}
            <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[var(--border-subtle)]">
              <div className="flex items-center gap-1.5 flex-wrap">
                {[
                  { id: 'all', label: 'All Fitting Sizes' },
                  { id: 'small', label: 'Small Bottles Only (≤35ml)' },
                  { id: 'big', label: 'Big Bottles Only' },
                ].map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setSizeBucketFilter(opt.id)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors ${
                      sizeBucketFilter === opt.id
                        ? 'bg-[var(--accent)] text-[var(--accent-ink)] border-[var(--accent)]'
                        : 'bg-[var(--bg-inset)] text-[var(--text-secondary)] border-[var(--border-subtle)]'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
              <div className="text-xs text-[var(--text-muted)]">
                Showing <strong className="text-[var(--text-primary)]">{catalogState.items.length}</strong> fitting perfumes
                {smallBottleHighlights.length > 0 && (
                  <span className="ml-1.5 text-[var(--success)] font-medium">
                    ({smallBottleHighlights.length} via small-bottle sizes)
                  </span>
                )}
              </div>
            </div>
          </section>

          {/* Small-bottle spotlight if ceiling < 20,000 */}
          {smallBottleHighlights.length > 0 && (
            <div className="rounded-xl border border-[var(--success)]/30 bg-[var(--success-tint)] p-3.5 text-xs flex flex-wrap items-center justify-between gap-2">
              <div>
                <strong className="text-[var(--success)]">Small-Bottle Advantage: </strong>
                <span className="text-[var(--text-primary)]">
                  Perfumes like{' '}
                  {smallBottleHighlights
                    .slice(0, 3)
                    .map((s) => `${s.house} ${s.name}`)
                    .join(', ')}{' '}
                  have 30ml / decant options inside {formatNgn(budgetCeiling)} even when full 100ml bottles cost more.
                </span>
              </div>
            </div>
          )}

          {/* Budget Board Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {catalogState.items.map((item) => (
              <ScentCard
                key={item.slug}
                item={item}
                budgetCeiling={budgetCeiling}
                onToggleWatchList={handleToggleWatchList}
                onOpenDetail={(it) => setDetailSlug(it.slug)}
                onLogPurchase={handleLogPurchase}
                onIncrementCompliment={(it) =>
                  handleUpdateShelfField(it, { incrementCompliment: true }, 'Compliment logged!')
                }
                onToggleVenture={(it) =>
                  handleUpdateShelfField(
                    it,
                    { couldSellInVenture: !it.shelf?.couldSellInVenture },
                    it.shelf?.couldSellInVenture ? 'Removed from venture list.' : 'Flagged for Venture!'
                  )
                }
                onRate={(it, rating) => handleUpdateShelfField(it, { rating }, `Rated ${rating}/5`)}
              />
            ))}
          </div>

          {/* Budget-Fitting Layering Combos Strip */}
          {budgetFittingCombos.length > 0 && (
            <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold flex items-center gap-1.5">
                  <Layers className="w-4 h-4 text-[var(--accent-text)]" />
                  Layering Pairs Around Your Budget
                </h3>
                <button
                  type="button"
                  onClick={() => setTab('combos')}
                  className="text-xs font-medium text-[var(--accent-text)] hover:underline"
                >
                  Open Layering Studio →
                </button>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                {budgetFittingCombos.slice(0, 3).map((combo) => (
                  <div
                    key={combo.id}
                    className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-inset)] p-3 space-y-1"
                  >
                    <div className="flex items-center justify-between text-xs font-bold">
                      <span>{combo.title}</span>
                      <span className="text-[var(--accent-text)] tabular-nums">
                        {formatNgn(combo.combinedMinNgn)}
                      </span>
                    </div>
                    <p className="text-[11px] text-[var(--text-secondary)] line-clamp-2">
                      {combo.expectedVibe}
                    </p>
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* Smart Recommender Section */}
          <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 sm:p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-bold flex items-center gap-1.5">
                  <Sparkles className="w-4 h-4 text-[var(--accent-text)]" />
                  Multi-Tier Quick Recommender
                </h3>
                <p className="text-xs text-[var(--text-muted)]">
                  Balanced 3–5 suggestions across price tiers for Nigerian weather &amp; your logged compliments.
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <select
                  value={recOccasion}
                  onChange={(e) => {
                    setRecOccasion(e.target.value);
                    fetchRecommendations({ occasion: e.target.value });
                  }}
                  aria-label="Occasion filter"
                  className="px-2.5 py-1.5 rounded-lg text-xs border border-[var(--border-subtle)] bg-[var(--bg-inset)]"
                >
                  <option value="any">Any Occasion</option>
                  <option value="office">Office / Class</option>
                  <option value="date">Date / Evening</option>
                  <option value="daily">Daily Heat</option>
                  <option value="gym">Gym / Fresh</option>
                </select>
                <select
                  value={recClimate}
                  onChange={(e) => {
                    setRecClimate(e.target.value);
                    fetchRecommendations({ climate: e.target.value });
                  }}
                  aria-label="Climate filter"
                  className="px-2.5 py-1.5 rounded-lg text-xs border border-[var(--border-subtle)] bg-[var(--bg-inset)]"
                >
                  <option value="heat">Lagos Heat</option>
                  <option value="humid">Humid Rainy</option>
                  <option value="harmattan">Harmattan</option>
                  <option value="evening">AC / Evening</option>
                </select>
                <select
                  value={recGender}
                  onChange={(e) => {
                    setRecGender(e.target.value);
                    fetchRecommendations({ genderStyle: e.target.value });
                  }}
                  aria-label="Style filter"
                  className="px-2.5 py-1.5 rounded-lg text-xs border border-[var(--border-subtle)] bg-[var(--bg-inset)]"
                >
                  <option value="any">All Styles</option>
                  <option value="masculine">Masculine</option>
                  <option value="unisex">Unisex</option>
                  <option value="feminine">Feminine</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {(recData.recommendations || []).map((item) => (
                <ScentCard
                  key={item.slug}
                  item={item}
                  budgetCeiling={budgetCeiling}
                  onToggleWatchList={handleToggleWatchList}
                  onOpenDetail={(it) => setDetailSlug(it.slug)}
                  onLogPurchase={handleLogPurchase}
                  onIncrementCompliment={(it) =>
                    handleUpdateShelfField(it, { incrementCompliment: true }, 'Compliment logged!')
                  }
                  onToggleVenture={(it) =>
                    handleUpdateShelfField(
                      it,
                      { couldSellInVenture: !it.shelf?.couldSellInVenture },
                      'Venture status updated.'
                    )
                  }
                />
              ))}
            </div>
          </section>
        </div>
      )}

      {/* TAB 2: FULL CATALOG & SEARCH */}
      {tab === 'catalog' && (
        <div className="space-y-4">
          {/* Filter & Sort Controls */}
          <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3.5 flex flex-wrap items-center gap-2.5">
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--text-secondary)] mr-1">
              <SlidersHorizontal className="w-3.5 h-3.5" />
              Filters:
            </span>

            <select
              value={brandFilter}
              onChange={(e) => {
                setBrandFilter(e.target.value);
                setPage(1);
              }}
              aria-label="Filter by brand"
              className="h-9 px-2.5 rounded-lg text-xs border border-[var(--border-subtle)] bg-[var(--bg-inset)]"
            >
              <option value="all">All Brands ({catalogState.brands.length})</option>
              {catalogState.brands.map((b) => (
                <option key={b} value={b}>{b}</option>
              ))}
            </select>

            <select
              value={familyFilter}
              onChange={(e) => {
                setFamilyFilter(e.target.value);
                setPage(1);
              }}
              aria-label="Filter by family"
              className="h-9 px-2.5 rounded-lg text-xs border border-[var(--border-subtle)] bg-[var(--bg-inset)]"
            >
              <option value="all">All Scent Families</option>
              {Object.entries(FAMILY_LABELS).map(([k, v]) => (
                <option key={k} value={k}>{v}</option>
              ))}
            </select>

            <select
              value={sizeBucketFilter}
              onChange={(e) => {
                setSizeBucketFilter(e.target.value);
                setPage(1);
              }}
              aria-label="Filter by bottle size"
              className="h-9 px-2.5 rounded-lg text-xs border border-[var(--border-subtle)] bg-[var(--bg-inset)]"
            >
              <option value="all">All Bottle Sizes</option>
              <option value="small">Small Bottles (≤35ml)</option>
              <option value="big">Big Bottles (50–100ml)</option>
            </select>

            <label className="inline-flex items-center gap-1.5 px-2.5 h-9 rounded-lg text-xs border border-[var(--border-subtle)] bg-[var(--bg-inset)] cursor-pointer">
              <input
                type="checkbox"
                checked={applyBudgetToCatalog}
                onChange={(e) => {
                  setApplyBudgetToCatalog(e.target.checked);
                  setPage(1);
                }}
              />
              <span>Within {formatNgn(budgetCeiling)}</span>
            </label>

            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value)}
              aria-label="Sort perfumes"
              className="h-9 px-2.5 rounded-lg text-xs border border-[var(--border-subtle)] bg-[var(--bg-inset)] ml-auto"
            >
              <option value="relevance">Sort: Best Match</option>
              <option value="price_asc">Price: Low to High</option>
              <option value="price_desc">Price: High to Low</option>
              <option value="name_asc">Name: A to Z</option>
              <option value="rating">Your Rating</option>
            </select>
          </div>

          {loading ? (
            <div className="py-12 text-center text-sm text-[var(--text-muted)]">
              Loading perfume catalog...
            </div>
          ) : catalogState.items.length === 0 ? (
            <div
              data-testid="empty-search-state"
              className="rounded-2xl border border-dashed border-[var(--border-strong)] bg-[var(--bg-surface)] p-8 text-center space-y-3"
            >
              <div className="text-base font-semibold">
                {debouncedQuery
                  ? `No match for "${debouncedQuery}". Add it yourself?`
                  : 'No perfumes match these filters.'}
              </div>
              <p className="text-xs text-[var(--text-muted)] max-w-md mx-auto">
                Add any local oil, decant, or designer/Middle Eastern bottle with your own Naira pricing and photos so you can save it straight to your Watch List.
              </p>
              <div className="flex items-center justify-center gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={() => setShowAddModal(true)}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold bg-[var(--accent)] text-[var(--accent-ink)] hover:bg-[var(--accent-hover)]"
                >
                  <Plus className="w-4 h-4" />
                  Add Custom Perfume
                </button>
                {(debouncedQuery || brandFilter !== 'all' || sizeBucketFilter !== 'all' || applyBudgetToCatalog) && (
                  <button
                    type="button"
                    onClick={() => {
                      setSearchInput('');
                      setDebouncedQuery('');
                      setBrandFilter('all');
                      setFamilyFilter('all');
                      setSizeBucketFilter('all');
                      setApplyBudgetToCatalog(false);
                    }}
                    className="px-4 py-2 rounded-xl text-xs font-medium border border-[var(--border-subtle)] bg-[var(--bg-inset)]"
                  >
                    Reset Filters
                  </button>
                )}
              </div>
            </div>
          ) : (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {catalogState.items.map((item) => (
                  <ScentCard
                    key={item.slug}
                    item={item}
                    budgetCeiling={applyBudgetToCatalog ? budgetCeiling : null}
                    onToggleWatchList={handleToggleWatchList}
                    onOpenDetail={(it) => {
                      if (debouncedQuery) recordSearchTerm(debouncedQuery);
                      setDetailSlug(it.slug);
                    }}
                    onLogPurchase={handleLogPurchase}
                    onIncrementCompliment={(it) =>
                      handleUpdateShelfField(it, { incrementCompliment: true }, 'Compliment logged!')
                    }
                    onToggleVenture={(it) =>
                      handleUpdateShelfField(
                        it,
                        { couldSellInVenture: !it.shelf?.couldSellInVenture },
                        'Venture status updated.'
                      )
                    }
                    onRate={(it, rating) => handleUpdateShelfField(it, { rating }, `Rated ${rating}/5`)}
                  />
                ))}
              </div>

              {/* Pagination */}
              {catalogState.totalPages > 1 && (
                <div className="flex items-center justify-center gap-3 pt-2">
                  <button
                    type="button"
                    disabled={catalogState.page <= 1}
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                    className="px-3 py-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-xs font-medium inline-flex items-center gap-1 disabled:opacity-40"
                  >
                    <ChevronLeft className="w-4 h-4" />
                    Prev
                  </button>
                  <span className="text-xs text-[var(--text-muted)] tabular-nums">
                    Page {catalogState.page} of {catalogState.totalPages} ({catalogState.totalCount} scents)
                  </span>
                  <button
                    type="button"
                    disabled={catalogState.page >= catalogState.totalPages}
                    onClick={() => setPage((p) => p + 1)}
                    className="px-3 py-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-xs font-medium inline-flex items-center gap-1 disabled:opacity-40"
                  >
                    Next
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>
              )}
            </>
          )}
        </div>
      )}

      {/* TAB 3: COMBINATIONS */}
      {tab === 'combos' && (
        <ScentCombinationsView
          items={allShelfItems.length ? allShelfItems : catalogState.items}
          combosData={combosData}
          setCombosData={setCombosData}
          initialPair={comboSeedPair}
          api={api}
          toast={toast}
          onOpenDetail={(it) => setDetailSlug(it.slug)}
        />
      )}

      {/* TAB 4: WATCH LIST & MY SHELF */}
      {tab === 'shelf' && (
        <div className="space-y-4">
          <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3.5 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 flex-wrap">
              {[
                { id: 'all', label: `All Saved (${savedItems.length})` },
                { id: 'wishlist', label: 'Watch List' },
                { id: 'owned', label: 'Owned' },
                { id: 'venture', label: 'Could Sell (Venture)' },
              ].map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setShelfStatusFilter(f.id)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors ${
                    shelfStatusFilter === f.id
                      ? 'bg-[var(--accent)] text-[var(--accent-ink)] border-[var(--accent)]'
                      : 'bg-[var(--bg-inset)] text-[var(--text-secondary)] border-[var(--border-subtle)]'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
            <span className="text-xs text-[var(--text-muted)]">
              Tap &ldquo;Remove Watch&rdquo; or the heart anytime to remove from your Watch List.
            </span>
          </div>

          {filteredSavedItems.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-[var(--border-strong)] bg-[var(--bg-surface)] p-8 text-center space-y-3">
              <p className="text-sm font-medium">No perfumes in this shelf view yet.</p>
              <button
                type="button"
                onClick={() => setTab('catalog')}
                className="px-4 py-2 rounded-xl text-xs font-semibold bg-[var(--accent)] text-[var(--accent-ink)]"
              >
                Browse Catalog &amp; Search
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {filteredSavedItems.map((item) => (
                <ScentCard
                  key={item.slug}
                  item={item}
                  onToggleWatchList={handleToggleWatchList}
                  onOpenDetail={(it) => setDetailSlug(it.slug)}
                  onLogPurchase={handleLogPurchase}
                  onIncrementCompliment={(it) =>
                    handleUpdateShelfField(it, { incrementCompliment: true }, 'Compliment logged!')
                  }
                  onToggleVenture={(it) =>
                    handleUpdateShelfField(
                      it,
                      { couldSellInVenture: !it.shelf?.couldSellInVenture },
                      'Venture flag updated.'
                    )
                  }
                  onRate={(it, rating) => handleUpdateShelfField(it, { rating }, `Rated ${rating}/5`)}
                />
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 5: AUTHENTICITY & DECANT CHECKLIST */}
      {tab === 'authenticity' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 space-y-3">
            <div className="flex items-center gap-2 font-bold text-base">
              <ShieldCheck className="w-5 h-5 text-[var(--success)]" />
              Anti-Fake Nigerian Market Checklist
            </div>
            <ul className="space-y-2 text-xs sm:text-sm text-[var(--text-secondary)] list-disc pl-4">
              {(honesty?.authenticityChecklist || []).map((tip, i) => (
                <li key={i}>{tip}</li>
              ))}
            </ul>
          </div>

          <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 space-y-3">
            <div className="flex items-center gap-2 font-bold text-base">
              <AlertTriangle className="w-5 h-5 text-[var(--warning)]" />
              Honesty, Estimates &amp; Small-Bottle Strategy
            </div>
            <p className="text-xs sm:text-sm text-[var(--text-secondary)]">{honesty?.subjectivity}</p>
            <p className="text-xs sm:text-sm text-[var(--text-secondary)]">{honesty?.fxDisclaimer}</p>
            <p className="text-xs sm:text-sm text-[var(--text-secondary)]">{honesty?.decantStrategy}</p>

            <div className="pt-2 border-t border-[var(--border-subtle)] flex items-center justify-between text-xs">
              <span className="inline-flex items-center gap-1.5 font-medium">
                <Store className="w-4 h-4 text-[var(--accent-text)]" />
                Venture flagged scents:
              </span>
              <span className="font-bold tabular-nums">
                {savedItems.filter((s) => s.shelf?.couldSellInVenture).length}
              </span>
            </div>
          </div>
        </div>
      )}

      {/* Optimistic Watch List Removal Undo Banner */}
      {undoBanner && (
        <div
          role="status"
          data-testid="watchlist-undo-banner"
          className="fixed bottom-5 right-5 z-[75] flex items-center gap-3 px-4 py-3 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-elevated)] text-[var(--text-primary)] shadow-xl"
        >
          <span className="text-xs font-medium">
            Removed <strong>{undoBanner.name}</strong> from Watch List
          </span>
          <button
            type="button"
            onClick={handleUndoRemove}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold bg-[var(--accent)] text-[var(--accent-ink)] hover:bg-[var(--accent-hover)]"
          >
            <Undo2 className="w-3.5 h-3.5" />
            Undo
          </button>
          <button
            type="button"
            onClick={() => setUndoBanner(null)}
            aria-label="Dismiss undo notification"
            className="text-[var(--text-muted)] hover:text-[var(--text-primary)]"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Detail & Photos Modal */}
      {detailSlug && (
        <ScentDetailModal
          slug={detailSlug}
          onClose={() => setDetailSlug(null)}
          api={api}
          toast={toast}
          onItemUpdated={handleItemUpdated}
          onItemDeleted={handleItemDeleted}
          onToggleWatchList={handleToggleWatchList}
          onTryCombo={(firstSlug, secondSlug) => {
            setDetailSlug(null);
            setComboSeedPair({ firstSlug, secondSlug });
            setTab('combos');
          }}
        />
      )}

      {/* Add Custom Perfume Modal */}
      {showAddModal && (
        <AddCustomScentModal
          initialQuery={debouncedQuery}
          onClose={() => setShowAddModal(false)}
          api={api}
          toast={toast}
          onCreated={(created) => {
            setCatalogState((prev) => ({
              ...prev,
              items: [created, ...prev.items],
              totalCount: prev.totalCount + 1,
              brands: [...new Set([...prev.brands, created.house])].sort(),
            }));
            setAllShelfItems((prev) => [created, ...prev]);
          }}
        />
      )}
    </div>
  );
}

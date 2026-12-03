import React, { useState, useEffect } from 'react';
import api from '../../api/axios';
import { useToast } from '../../context/ToastContext';
import {
  Utensils,
  Search,
  Plus,
  Trash2,
  RefreshCw,
  Sparkles,
  ArrowRightLeft,
  CheckCircle2,
  AlertTriangle,
  Flame,
  ShieldAlert,
  ChevronDown,
  Info,
} from 'lucide-react';

const GOAL_OPTIONS = [
  { key: 'superhuman', label: 'Superhuman', subtitle: 'Athletic power & balance' },
  { key: 'bulk', label: 'Bulk', subtitle: 'Hypercaloric mass building' },
  { key: 'lean_bulk', label: 'Lean Bulk', subtitle: 'Tight surplus & high protein' },
  { key: 'lose_weight', label: 'Lose Weight', subtitle: 'Caloric deficit & muscle sparing' },
  { key: 'strength_calisthenics', label: 'Strength', subtitle: 'Connective tissue & tension' },
  { key: 'improve_cardio', label: 'Cardio', subtitle: 'Aerobic stamina & clean glycogen' },
];

const FREQUENT_FOODS = [
  { id: 'jollof_rice_nigerian', name: 'Nigerian Jollof Rice', defaultServings: 1 },
  { id: 'suya_beef_skewer', name: 'Beef Suya (2 Skewers)', defaultServings: 1 },
  { id: 'moi_moi_steamed', name: 'Steamed Moi Moi', defaultServings: 1 },
  { id: 'catfish_pepper_soup', name: 'Catfish Pepper Soup', defaultServings: 1 },
  { id: 'pounded_yam', name: 'Pounded Yam', defaultServings: 1 },
  { id: 'egusi_soup', name: 'Egusi Soup', defaultServings: 1 },
  { id: 'boiled_plantain', name: 'Boiled Plantain', defaultServings: 1 },
  { id: 'zobo_unsweetened', name: 'Unsweetened Zobo', defaultServings: 1 },
];

export const FoodGraderCard = ({
  onLogMeal,
  userGoal = 'superhuman',
  plateItems: controlledPlateItems,
  onPlateItemsChange,
}) => {
  const toast = useToast();
  const [selectedGoal, setSelectedGoal] = useState(userGoal);
  const [localPlateItems, setLocalPlateItems] = useState([
    { foodId: 'jollof_rice_nigerian', servings: 1 },
    { foodId: 'suya_beef_skewer', servings: 1 },
  ]);
  const plateItems = controlledPlateItems ?? localPlateItems;
  const setPlateItems = onPlateItemsChange ?? setLocalPlateItems;
  const [gradeResult, setGradeResult] = useState(null);
  const [isGrading, setIsGrading] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState([]);
  const [isSearching, setIsSearching] = useState(false);
  const [selectedCategory, setSelectedCategory] = useState('all');
  const [isLoggingPlate, setIsLoggingPlate] = useState(false);

  // Sync default user goal
  useEffect(() => {
    if (userGoal) setSelectedGoal(userGoal);
  }, [userGoal]);

  // Real-time evaluation of plate whenever items or goal change
  useEffect(() => {
    evaluatePlate();
  }, [plateItems, selectedGoal]);

  // Search foods when query or category changes
  useEffect(() => {
    const delayDebounce = setTimeout(() => {
      if (searchQuery.trim().length > 1 || selectedCategory !== 'all') {
        performSearch(searchQuery, selectedCategory);
      } else {
        setSearchResults([]);
      }
    }, 250);

    return () => clearTimeout(delayDebounce);
  }, [searchQuery, selectedCategory, selectedGoal]);

  const performSearch = async (query, category) => {
    try {
      setIsSearching(true);
      const res = await api.get(
        `/bodyweight/nutrition/foods/enriched?query=${encodeURIComponent(query)}&category=${category}&goal=${selectedGoal}&limit=12`
      );
      setSearchResults(res.data.data || []);
    } catch (err) {
      console.error('[FoodGraderCard] Search error:', err);
    } finally {
      setIsSearching(false);
    }
  };

  const evaluatePlate = async () => {
    if (plateItems.length === 0) {
      setGradeResult(null);
      return;
    }

    try {
      setIsGrading(true);
      const res = await api.post('/bodyweight/nutrition/grade-meal', {
        items: plateItems,
        goal: selectedGoal,
      });
      setGradeResult(res.data.data);
    } catch (err) {
      console.error('[FoodGraderCard] Grade error:', err);
    } finally {
      setIsGrading(false);
    }
  };

  const handleAddItem = (foodId, servings = 1) => {
    setPlateItems((prev) => {
      const existing = prev.find((i) => i.foodId === foodId);
      if (existing) {
        return prev.map((i) =>
          i.foodId === foodId ? { ...i, servings: Math.round((i.servings + servings) * 10) / 10 } : i
        );
      }
      return [...prev, { foodId, servings }];
    });
    setSearchQuery('');
    setSearchResults([]);
  };

  const handleUpdateServings = (index, newServings) => {
    const val = Math.max(0.25, Math.min(10, Math.round(Number(newServings) * 10) / 10));
    setPlateItems((prev) =>
      prev.map((item, i) => (i === index ? { ...item, servings: val } : item))
    );
  };

  const handleRemoveItem = (index) => {
    setPlateItems((prev) => prev.filter((_, i) => i !== index));
  };

  const handleApplySwap = (oldFoodId, newFoodId) => {
    setPlateItems((prev) =>
      prev.map((item) => (item.foodId === oldFoodId ? { ...item, foodId: newFoodId } : item))
    );
    toast.success('Healthier whole-food swap applied to your plate!');
  };

  const handleLogEntirePlate = async () => {
    if (!gradeResult || !gradeResult.items || gradeResult.items.length === 0) return;

    try {
      setIsLoggingPlate(true);
      for (const item of gradeResult.items) {
        await onLogMeal(
          {
            foodId: item.foodId,
            servings: item.servings,
          },
          { silent: true }
        );
      }
      toast.success(
        `Logged ${gradeResult.items.length} plate ${gradeResult.items.length === 1 ? 'item' : 'items'} to Daily Fuel!`
      );
    } catch (err) {
      toast.error('Failed to log plate items.');
    } finally {
      setIsLoggingPlate(false);
    }
  };

  // Grade color chip styling
  const getGradeBadgeStyle = (gradeKey) => {
    switch (gradeKey) {
      case 'very_good':
        return 'bg-[var(--success-soft)] border-[var(--success-border)] text-[var(--success)]';
      case 'good':
        return 'bg-[var(--success-soft)] border-[var(--success-border)] text-[var(--success)]';
      case 'okay':
        return 'bg-[var(--warning-soft)] border-[var(--warning-border)] text-[var(--warning)]';
      case 'bad':
        return 'bg-[var(--accent-soft)] border-[var(--accent-border)] text-[var(--accent)]';
      case 'very_bad':
        return 'bg-[var(--danger-soft)] border-[var(--danger-border)] text-[var(--danger)]';
      default:
        return 'bg-[var(--bg-elevated)] border-[var(--border-subtle)] text-[var(--text-secondary)]';
    }
  };

  return (
    <div className="p-5 sm:p-6 rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] space-y-6 shadow-[var(--shadow-sm)]">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-4 border-b border-[var(--border-subtle)]">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="font-bold text-base flex items-center gap-2 text-[var(--text-primary)]">
              <Utensils className="w-5 h-5 text-[var(--accent)] shrink-0" />
              Goal-Aware Meal Grader &amp; Plate Architect
            </h3>
            <span className="px-2.5 py-0.5 rounded-md bg-[var(--accent-soft)] border border-[var(--accent-border)] text-[var(--accent)] text-xs font-semibold">
              Deterministic 5-Tier
            </span>
          </div>
          <p className="text-xs text-[var(--text-secondary)] mt-1">
            Assemble multi-item Nigerian and global plates. Evaluates protein density, fiber, processing level, and caloric fit for your goal with zero shame.
          </p>
        </div>

        {/* Goal Selector Switcher */}
        <div className="flex items-center gap-1.5 flex-wrap">
          <span className="text-xs font-semibold text-[var(--text-secondary)] mr-1">
            Goal:
          </span>
          {GOAL_OPTIONS.map((g) => (
            <button
              key={g.key}
              type="button"
              onClick={() => setSelectedGoal(g.key)}
              className={`min-h-[44px] px-3 py-1.5 rounded-xl text-xs font-semibold transition-colors ${
                selectedGoal === g.key
                  ? 'bg-[var(--accent)] text-[var(--text-on-accent)]'
                  : 'bg-[var(--bg-elevated)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
              title={g.subtitle}
            >
              {g.label}
            </button>
          ))}
        </div>
      </div>

      {/* Quick Add Frequent Nigerian Staples */}
      <div className="space-y-2">
        <div className="text-xs font-semibold text-[var(--text-secondary)]">
          Frequent trainee staples (one-tap add)
        </div>
        <div className="flex flex-wrap gap-2">
          {FREQUENT_FOODS.map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => handleAddItem(f.id, f.defaultServings)}
              className="min-h-[44px] px-3 py-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-xs font-medium text-[var(--text-primary)] hover:border-[var(--accent)] hover:text-[var(--accent)] transition-colors flex items-center gap-1.5"
            >
              <Plus className="w-3.5 h-3.5 text-[var(--accent)] shrink-0" />
              {f.name}
            </button>
          ))}
        </div>
      </div>

      {/* Search Bar & Instant Filter */}
      <div className="space-y-3 relative">
        <div className="relative">
          <Search className="w-4 h-4 text-[var(--text-secondary)] absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            placeholder="Search 50+ Nigerian & global staples (e.g. Jollof, Eba, Suya, Plantain, Catfish, Zobo)..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full min-h-[44px] pl-10 pr-10 py-2.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-base text-[var(--text-primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
          />
          {isSearching && (
            <RefreshCw className="w-4 h-4 text-[var(--text-secondary)] animate-spin absolute right-3.5 top-1/2 -translate-y-1/2" />
          )}
        </div>

        {/* Search Results Dropdown */}
        {searchResults.length > 0 && (
          <div className="absolute top-full left-0 right-0 z-30 mt-1 max-h-72 overflow-y-auto rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] shadow-[var(--shadow-lg)] p-2 space-y-1">
            {searchResults.map((food) => (
              <div
                key={food.id}
                className="p-2.5 rounded-xl hover:bg-[var(--bg-elevated)] flex flex-wrap items-center justify-between gap-3 transition-colors text-xs"
              >
                <div className="space-y-0.5 min-w-0">
                  <div className="font-semibold text-[var(--text-primary)] flex flex-wrap items-center gap-2">
                    {food.name}
                    {food.region === 'nigerian' && (
                      <span className="px-2 py-0.5 rounded bg-[var(--success-soft)] text-[var(--success)] text-xs font-semibold">
                        NGR
                      </span>
                    )}
                    {food.isEstimated && (
                      <span className="px-2 py-0.5 rounded bg-[var(--warning-soft)] text-[var(--warning)] text-xs">
                        Estimated
                      </span>
                    )}
                  </div>
                  <div className="text-xs text-[var(--text-secondary)] font-mono tabular-nums">
                    {food.servingSize} • {food.calories} kcal • {food.protein}g protein • {food.carbs}g carbs • {food.fat}g fat
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <span
                    className={`px-2 py-0.5 rounded-md border text-xs font-semibold uppercase ${getGradeBadgeStyle(
                      food.goalGrade
                    )}`}
                  >
                    {food.goalShortLabel}
                  </span>
                  <button
                    type="button"
                    onClick={() => handleAddItem(food.id, 1)}
                    className="min-h-[44px] px-3 py-1.5 rounded-xl bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--text-on-accent)] font-semibold text-xs flex items-center gap-1 transition-colors"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Add
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Active Meal Plate Section */}
      <div className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-semibold text-[var(--text-primary)] flex items-center gap-2">
            <span>Current Plate Items</span>
            <span className="px-2 py-0.5 rounded-full bg-[var(--bg-elevated)] text-xs text-[var(--text-secondary)]">
              {plateItems.length} {plateItems.length === 1 ? 'item' : 'items'}
            </span>
          </span>

          {plateItems.length > 0 && (
            <button
              type="button"
              onClick={() => setPlateItems([])}
              className="min-h-[44px] px-2 text-xs text-[var(--text-secondary)] hover:text-[var(--danger)] transition-colors"
            >
              Clear plate
            </button>
          )}
        </div>

        {plateItems.length === 0 ? (
          <div className="p-8 text-center rounded-xl border border-dashed border-[var(--border-subtle)] text-xs text-[var(--text-secondary)]">
            Plate is empty. Search items above or tap a frequent staple to start grading.
          </div>
        ) : (
          <div className="space-y-2">
            {gradeResult?.items?.map((item, idx) => (
              <div
                key={item.foodId + idx}
                className="p-3.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] space-y-2 text-xs"
              >
                <div className="grid grid-cols-1 sm:grid-cols-[minmax(0,1fr)_292px] items-start sm:items-center gap-3">
                  <div className="space-y-0.5 min-w-0">
                    <div className="font-semibold text-[var(--text-primary)] flex flex-wrap items-center gap-2">
                      <span>{item.foodName}</span>
                      {item.isEstimated && (
                        <span className="px-2 py-0.5 rounded bg-[var(--warning-soft)] text-[var(--warning)] text-xs shrink-0">
                          Estimated
                        </span>
                      )}
                    </div>
                    <div className="text-xs text-[var(--text-secondary)] font-mono tabular-nums">
                      {item.servingSize} • {item.metrics.calories} kcal • {item.metrics.protein}g protein • {item.metrics.carbs}g carbs • {item.metrics.fat}g fat
                    </div>
                  </div>

                  <div className="grid grid-cols-[100px_132px_44px] items-center gap-2 shrink-0">
                    {/* Servings Stepper */}
                    <div className="flex items-center justify-between gap-1.5 bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-xl px-2.5 py-1 w-full">
                      <span className="text-xs text-[var(--text-secondary)] font-medium shrink-0">Qty:</span>
                      <input
                        type="number"
                        min="0.25"
                        max="10"
                        step="0.25"
                        value={item.servings}
                        onChange={(e) => handleUpdateServings(idx, e.target.value)}
                        className="w-12 min-h-[36px] bg-transparent text-base font-mono font-bold text-[var(--text-primary)] text-center focus:outline-none"
                        aria-label={`Quantity for ${item.foodName}`}
                      />
                    </div>

                    {/* Grade Chip */}
                    <span
                      className={`w-full px-2 py-1 rounded-lg border font-semibold text-xs uppercase text-center whitespace-nowrap ${getGradeBadgeStyle(
                        item.grade
                      )}`}
                    >
                      {item.shortLabel}
                    </span>

                    {/* Remove Button */}
                    <button
                      type="button"
                      onClick={() => handleRemoveItem(idx)}
                      className="min-h-[44px] min-w-[44px] w-[44px] h-[44px] flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--danger)] rounded-xl hover:bg-[var(--danger-soft)] transition-colors"
                      title="Remove item"
                      aria-label={`Remove ${item.foodName}`}
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                {/* Suboptimal Item Healthier Swap Action */}
                {['bad', 'very_bad', 'okay'].includes(item.grade) && item.swaps && item.swaps.length > 0 && (
                  <div className="pt-2 border-t border-[var(--border-subtle)] flex flex-wrap items-center gap-2 text-xs">
                    <span className="text-[var(--warning)] font-semibold flex items-center gap-1">
                      <Sparkles className="w-3.5 h-3.5 shrink-0" />
                      Recommended Swap:
                    </span>
                    {item.swaps.map((swap, sIdx) => (
                      <button
                        key={sIdx}
                        type="button"
                        onClick={() => handleApplySwap(item.foodId, swap.targetId)}
                        className="min-h-[44px] px-3 py-1 rounded-xl bg-[var(--warning-soft)] text-[var(--warning)] font-medium flex items-center gap-1.5 hover:opacity-90 transition-opacity"
                        title={swap.reason}
                      >
                        <ArrowRightLeft className="w-3.5 h-3.5 shrink-0" />
                        Swap to {swap.name}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Composite Plate Grade Banner */}
      {gradeResult && (
        <div className="p-5 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] space-y-4">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="flex items-center gap-3 min-w-0">
              <div
                data-testid="nutrition-score-badge"
                className={`min-w-[88px] h-16 px-2.5 py-2 rounded-2xl flex flex-col items-center justify-center gap-0.5 text-center border font-bold text-sm shrink-0 ${getGradeBadgeStyle(
                  gradeResult.overallGrade
                )}`}
              >
                <span className="text-base leading-none font-mono tabular-nums">{gradeResult.overallScore}</span>
                <span className="text-[11px] leading-tight whitespace-nowrap text-center">{gradeResult.shortLabel}</span>
              </div>

              <div className="min-w-0">
                <div className="text-xs font-semibold text-[var(--text-secondary)]">
                  Plate alignment for {GOAL_OPTIONS.find((g) => g.key === selectedGoal)?.label}
                </div>
                <div className="text-base font-bold text-[var(--text-primary)]">
                  {gradeResult.label} ({gradeResult.overallScore} / 100)
                </div>
                <p className="text-xs text-[var(--text-secondary)] mt-0.5">
                  {gradeResult.explanation}
                </p>
              </div>
            </div>

            {/* Log Graded Meal Button */}
            <button
              type="button"
              disabled={isLoggingPlate || plateItems.length === 0}
              onClick={handleLogEntirePlate}
              className="min-h-[44px] px-4 py-2.5 rounded-xl bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--text-on-accent)] font-semibold text-xs flex items-center justify-center gap-2 transition-colors shrink-0 disabled:opacity-50"
            >
              {isLoggingPlate ? (
                <RefreshCw className="w-4 h-4 animate-spin" />
              ) : (
                <CheckCircle2 className="w-4 h-4" />
              )}
              Log Graded Meal to Daily Fuel
            </button>
          </div>

          {/* Macro Summary Strip */}
          <div className="grid grid-cols-2 sm:grid-cols-6 gap-2 pt-3 border-t border-[var(--border-subtle)] text-center">
            <div className="p-2.5 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)]">
              <div className="text-xs text-[var(--text-secondary)] font-medium">Calories</div>
              <div className="text-sm font-bold text-[var(--text-primary)] font-mono tabular-nums">
                {gradeResult.totals.calories} kcal
              </div>
            </div>

            <div className="p-2.5 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)]">
              <div className="text-xs text-[var(--info)] font-medium">Protein</div>
              <div className="text-sm font-bold text-[var(--info)] font-mono tabular-nums">
                {gradeResult.totals.protein}g
              </div>
            </div>

            <div className="p-2.5 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)]">
              <div className="text-xs text-[var(--warning)] font-medium">Carbs</div>
              <div className="text-sm font-bold text-[var(--warning)] font-mono tabular-nums">
                {gradeResult.totals.carbs}g
              </div>
            </div>

            <div className="p-2.5 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)]">
              <div className="text-xs text-[var(--success)] font-medium">Fat</div>
              <div className="text-sm font-bold text-[var(--success)] font-mono tabular-nums">
                {gradeResult.totals.fat}g
              </div>
            </div>

            <div className="p-2.5 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)]">
              <div className="text-xs text-[var(--accent)] font-medium">Fiber</div>
              <div className="text-sm font-bold text-[var(--accent)] font-mono tabular-nums">
                {gradeResult.totals.fiber}g
              </div>
            </div>

            <div className="p-2.5 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)]">
              <div className="text-xs text-[var(--danger)] font-medium">Added Sugar</div>
              <div className="text-sm font-bold text-[var(--danger)] font-mono tabular-nums">
                {gradeResult.totals.addedSugar}g
              </div>
            </div>
          </div>

          {/* Biomechanical Drivers / Reasons */}
          {gradeResult.reasons && gradeResult.reasons.length > 0 && (
            <div className="pt-2 space-y-1">
              <div className="text-xs font-semibold text-[var(--text-secondary)]">
                Evaluation rationale:
              </div>
              <ul className="text-xs space-y-1 text-[var(--text-secondary)]">
                {gradeResult.reasons.map((r, i) => (
                  <li key={i} className="flex items-start gap-1.5">
                    <span className="text-[var(--accent)] mt-0.5">•</span>
                    <span>{r}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}
    </div>
  );
};

export default FoodGraderCard;

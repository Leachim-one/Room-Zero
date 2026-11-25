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
        return 'bg-emerald-500/10 border-emerald-500/30 text-emerald-600 dark:text-emerald-400';
      case 'good':
        return 'bg-green-500/10 border-green-500/30 text-green-600 dark:text-green-400';
      case 'okay':
        return 'bg-amber-500/10 border-amber-500/30 text-amber-600 dark:text-amber-400';
      case 'bad':
        return 'bg-orange-500/10 border-orange-500/30 text-orange-600 dark:text-orange-400';
      case 'very_bad':
        return 'bg-red-500/10 border-red-500/30 text-red-600 dark:text-red-400';
      default:
        return 'bg-slate-500/10 border-slate-500/30 text-slate-400';
    }
  };

  return (
    <div className="p-6 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-6 shadow-sm">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-4 border-b border-slate-100 dark:border-slate-800">
        <div>
          <div className="flex items-center gap-2">
            <h3 className="font-bold text-base flex items-center gap-2 text-slate-900 dark:text-white">
              <Utensils className="w-5 h-5 text-orange-600 dark:text-orange-400" />
              Goal-Aware Meal Grader & Plate Architect
            </h3>
            <span className="px-2 py-0.5 rounded-full bg-orange-500/10 border border-orange-500/20 text-orange-600 dark:text-orange-400 text-[10px] font-bold">
              Deterministic 5-Tier
            </span>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Assemble multi-item Nigerian and global plates. Evaluates protein density, fiber, processing level, and caloric fit for your goal with zero shame.
          </p>
        </div>

        {/* Goal Selector Switcher */}
        <div className="flex items-center gap-1.5 flex-wrap">
          <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 mr-1">
            Goal:
          </span>
          {GOAL_OPTIONS.map((g) => (
            <button
              key={g.key}
              type="button"
              onClick={() => setSelectedGoal(g.key)}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all ${
                selectedGoal === g.key
                  ? 'bg-orange-600 text-white shadow-sm ring-2 ring-orange-500/20'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 hover:bg-slate-200 dark:hover:bg-slate-700'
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
        <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
          Frequent Trainee Staples (One-Tap Add)
        </div>
        <div className="flex flex-wrap gap-2">
          {FREQUENT_FOODS.map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => handleAddItem(f.id, f.defaultServings)}
              className="px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 text-xs text-slate-700 dark:text-slate-300 hover:border-orange-500 dark:hover:border-orange-500 hover:text-orange-600 dark:hover:text-orange-400 transition-colors flex items-center gap-1.5"
            >
              <Plus className="w-3 h-3 text-orange-500" />
              {f.name}
            </button>
          ))}
        </div>
      </div>

      {/* Search Bar & Instant Filter */}
      <div className="space-y-3 relative">
        <div className="relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
          <input
            type="text"
            placeholder="Search 50+ Nigerian & global staples (e.g. Jollof, Eba, Suya, Plantain, Catfish, Zobo)..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-xs focus:outline-none focus:ring-2 focus:ring-orange-500/20 focus:border-orange-500 transition-all"
          />
          {isSearching && (
            <RefreshCw className="w-4 h-4 text-slate-400 animate-spin absolute right-3.5 top-3" />
          )}
        </div>

        {/* Search Results Dropdown */}
        {searchResults.length > 0 && (
          <div className="absolute top-full left-0 right-0 z-30 mt-1 max-h-72 overflow-y-auto rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-xl p-2 space-y-1">
            {searchResults.map((food) => (
              <div
                key={food.id}
                className="p-2.5 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800/60 flex items-center justify-between gap-3 transition-colors text-xs"
              >
                <div className="space-y-0.5">
                  <div className="font-bold text-slate-900 dark:text-white flex items-center gap-2">
                    {food.name}
                    {food.region === 'nigerian' && (
                      <span className="px-1.5 py-0.2 rounded bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 text-[9px] font-bold">
                        NGR
                      </span>
                    )}
                    {food.isEstimated && (
                      <span className="px-1.5 py-0.2 rounded bg-amber-500/10 text-amber-600 dark:text-amber-400 text-[9px]">
                        ESTIMATED
                      </span>
                    )}
                  </div>
                  <div className="text-[11px] text-slate-400">
                    {food.servingSize} • {food.calories} kcal • {food.protein}g protein • {food.carbs}g carbs • {food.fat}g fat
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <span
                    className={`px-2 py-0.5 rounded-md border text-[10px] font-bold uppercase tracking-wider ${getGradeBadgeStyle(
                      food.goalGrade
                    )}`}
                  >
                    {food.goalShortLabel}
                  </span>
                  <button
                    type="button"
                    onClick={() => handleAddItem(food.id, 1)}
                    className="px-2.5 py-1 rounded-lg bg-orange-600 hover:bg-orange-500 text-white font-bold text-xs flex items-center gap-1 transition-colors"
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
        <div className="flex items-center justify-between">
          <span className="text-xs font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <span>Current Plate Items</span>
            <span className="px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-[10px] text-slate-500">
              {plateItems.length} {plateItems.length === 1 ? 'item' : 'items'}
            </span>
          </span>

          {plateItems.length > 0 && (
            <button
              type="button"
              onClick={() => setPlateItems([])}
              className="text-[11px] text-slate-400 hover:text-red-500 transition-colors"
            >
              Clear plate
            </button>
          )}
        </div>

        {plateItems.length === 0 ? (
          <div className="p-8 text-center rounded-xl border border-dashed border-slate-200 dark:border-slate-800 text-xs text-slate-400">
            Plate is empty. Search items above or tap a frequent staple to start grading.
          </div>
        ) : (
          <div className="space-y-2">
            {gradeResult?.items?.map((item, idx) => (
              <div
                key={item.foodId + idx}
                className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/40 space-y-2 text-xs"
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div className="space-y-0.5">
                    <div className="font-bold text-slate-900 dark:text-white flex items-center gap-2">
                      {item.foodName}
                      {item.isEstimated && (
                        <span className="px-1.5 py-0.2 rounded bg-amber-500/10 text-amber-600 dark:text-amber-400 text-[9px]">
                          ESTIMATED
                        </span>
                      )}
                    </div>
                    <div className="text-[11px] text-slate-400">
                      {item.servingSize} • {item.metrics.calories} kcal • {item.metrics.protein}g protein • {item.metrics.carbs}g carbs • {item.metrics.fat}g fat
                    </div>
                  </div>

                  <div className="flex items-center gap-3">
                    {/* Servings Stepper */}
                    <div className="flex items-center gap-1.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg px-2 py-1">
                      <span className="text-[10px] text-slate-400 uppercase font-bold">Qty:</span>
                      <input
                        type="number"
                        min="0.25"
                        max="10"
                        step="0.25"
                        value={item.servings}
                        onChange={(e) => handleUpdateServings(idx, e.target.value)}
                        className="w-12 bg-transparent text-xs font-bold text-slate-900 dark:text-white text-center focus:outline-none"
                      />
                    </div>

                    {/* Grade Chip */}
                    <span
                      className={`px-2.5 py-1 rounded-lg border font-bold text-[10px] uppercase tracking-wider shrink-0 ${getGradeBadgeStyle(
                        item.grade
                      )}`}
                    >
                      {item.shortLabel}
                    </span>

                    {/* Remove Button */}
                    <button
                      type="button"
                      onClick={() => handleRemoveItem(idx)}
                      className="p-1.5 text-slate-400 hover:text-red-500 rounded-lg hover:bg-red-500/10 transition-colors"
                      title="Remove item"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                {/* Suboptimal Item Healthier Swap Action */}
                {['bad', 'very_bad', 'okay'].includes(item.grade) && item.swaps && item.swaps.length > 0 && (
                  <div className="pt-2 border-t border-slate-200/50 dark:border-slate-800/60 flex flex-wrap items-center gap-2 text-[11px]">
                    <span className="text-amber-600 dark:text-amber-400 font-bold flex items-center gap-1">
                      <Sparkles className="w-3 h-3" />
                      Recommended Swap:
                    </span>
                    {item.swaps.map((swap, sIdx) => (
                      <button
                        key={sIdx}
                        type="button"
                        onClick={() => handleApplySwap(item.foodId, swap.targetId)}
                        className="px-2 py-0.5 rounded-md bg-amber-500/10 hover:bg-amber-500/20 text-amber-700 dark:text-amber-300 font-medium flex items-center gap-1 transition-colors"
                        title={swap.reason}
                      >
                        <ArrowRightLeft className="w-3 h-3" />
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
        <div className="p-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/80 space-y-4">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <div
                className={`w-14 h-14 rounded-2xl flex flex-col items-center justify-center border font-bold text-sm shrink-0 ${getGradeBadgeStyle(
                  gradeResult.overallGrade
                )}`}
              >
                <span className="text-xs">{gradeResult.overallScore}</span>
                <span className="text-[9px] uppercase tracking-wider">{gradeResult.shortLabel}</span>
              </div>

              <div>
                <div className="text-xs font-bold text-slate-400 uppercase tracking-wider">
                  Plate Alignment for {GOAL_OPTIONS.find((g) => g.key === selectedGoal)?.label}
                </div>
                <div className="text-base font-bold text-slate-900 dark:text-white">
                  {gradeResult.label} ({gradeResult.overallScore} / 100)
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  {gradeResult.explanation}
                </p>
              </div>
            </div>

            {/* Log Graded Meal Button */}
            <button
              type="button"
              disabled={isLoggingPlate || plateItems.length === 0}
              onClick={handleLogEntirePlate}
              className="px-4 py-2.5 rounded-xl bg-orange-600 hover:bg-orange-500 text-white font-bold text-xs flex items-center justify-center gap-2 shadow-sm transition-all shrink-0 disabled:opacity-50"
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
          <div className="grid grid-cols-2 sm:grid-cols-6 gap-2 pt-3 border-t border-slate-200/60 dark:border-slate-800/80 text-center">
            <div className="p-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-100 dark:border-slate-800">
              <div className="text-[10px] text-slate-400 uppercase font-bold">Calories</div>
              <div className="text-sm font-bold text-slate-900 dark:text-white font-mono">
                {gradeResult.totals.calories} kcal
              </div>
            </div>

            <div className="p-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-100 dark:border-slate-800">
              <div className="text-[10px] text-blue-500 uppercase font-bold">Protein</div>
              <div className="text-sm font-bold text-blue-600 dark:text-blue-400 font-mono">
                {gradeResult.totals.protein}g
              </div>
            </div>

            <div className="p-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-100 dark:border-slate-800">
              <div className="text-[10px] text-amber-500 uppercase font-bold">Carbs</div>
              <div className="text-sm font-bold text-amber-600 dark:text-amber-400 font-mono">
                {gradeResult.totals.carbs}g
              </div>
            </div>

            <div className="p-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-100 dark:border-slate-800">
              <div className="text-[10px] text-emerald-500 uppercase font-bold">Fat</div>
              <div className="text-sm font-bold text-emerald-600 dark:text-emerald-400 font-mono">
                {gradeResult.totals.fat}g
              </div>
            </div>

            <div className="p-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-100 dark:border-slate-800">
              <div className="text-[10px] text-purple-500 uppercase font-bold">Fiber</div>
              <div className="text-sm font-bold text-purple-600 dark:text-purple-400 font-mono">
                {gradeResult.totals.fiber}g
              </div>
            </div>

            <div className="p-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-100 dark:border-slate-800">
              <div className="text-[10px] text-rose-500 uppercase font-bold">Added Sugar</div>
              <div className="text-sm font-bold text-rose-600 dark:text-rose-400 font-mono">
                {gradeResult.totals.addedSugar}g
              </div>
            </div>
          </div>

          {/* Biomechanical Drivers / Reasons */}
          {gradeResult.reasons && gradeResult.reasons.length > 0 && (
            <div className="pt-2 space-y-1">
              <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                Evaluation Rationale:
              </div>
              <ul className="text-xs space-y-1 text-slate-600 dark:text-slate-400">
                {gradeResult.reasons.map((r, i) => (
                  <li key={i} className="flex items-start gap-1.5">
                    <span className="text-orange-500 mt-0.5">•</span>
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

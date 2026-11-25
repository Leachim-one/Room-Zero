import React, { useState, useEffect } from 'react';
import api from '../../api/axios';
import {
  BookOpen,
  Search,
  Filter,
  AlertTriangle,
  Sparkles,
  ArrowRightLeft,
  Flame,
  CheckCircle2,
  ShieldAlert,
  Info,
  Plus,
} from 'lucide-react';

const CATEGORIES = [
  { key: 'all', label: 'All Foods' },
  { key: 'nigerian', label: '🇳🇬 Nigerian Staples' },
  { key: 'swallow_soup', label: 'Swallow & Soups' },
  { key: 'protein', label: 'Proteins & Suya' },
  { key: 'carbs', label: 'Carbs & Plantain' },
  { key: 'snacks_street_food', label: 'Snacks & Street Food' },
  { key: 'beverages', label: 'Beverages & Zobo' },
];

export const NigerianFoodDirectory = ({ onAddToPlate, userGoal = 'superhuman' }) => {
  const [foods, setFoods] = useState([]);
  const [avoidList, setAvoidList] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCat, setSelectedCat] = useState('all');
  const [activeTab, setActiveTab] = useState('catalogue'); // 'catalogue' | 'avoid_list'

  useEffect(() => {
    fetchDirectoryData();
  }, [userGoal]);

  const fetchDirectoryData = async () => {
    try {
      setIsLoading(true);
      const [foodsRes, avoidRes] = await Promise.all([
        api.get(`/bodyweight/nutrition/foods/enriched?goal=${userGoal}&limit=100`),
        api.get(`/bodyweight/nutrition/avoid-list?goal=${userGoal}`),
      ]);
      setFoods(foodsRes.data.data || []);
      setAvoidList(avoidRes.data.data?.avoidList || []);
    } catch (err) {
      console.error('[NigerianFoodDirectory] Fetch error:', err);
    } finally {
      setIsLoading(false);
    }
  };

  // Filtered foods for catalogue view
  const filteredFoods = foods.filter((food) => {
    const matchesCat =
      selectedCat === 'all'
        ? true
        : selectedCat === 'nigerian'
        ? food.region === 'nigerian'
        : food.category === selectedCat;

    const cleanQ = searchQuery.trim().toLowerCase();
    const matchesQuery =
      !cleanQ ||
      food.name.toLowerCase().includes(cleanQ) ||
      (food.fitTags && food.fitTags.some((t) => t.toLowerCase().includes(cleanQ)));

    return matchesCat && matchesQuery;
  });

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
              <BookOpen className="w-5 h-5 text-orange-600 dark:text-orange-400" />
              Nigerian Food Directory & Whole-Food Database
            </h3>
            <span className="px-2 py-0.5 rounded-full bg-emerald-500/10 border border-emerald-500/20 text-emerald-600 dark:text-emerald-400 text-[10px] font-bold">
              FAO/INFOODS & USDA
            </span>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Verified nutritional values, typical Nigerian portions, and objective goal alignments. Estimated market recipes are clearly cited.
          </p>
        </div>

        {/* View Toggle Tabs */}
        <div className="flex items-center bg-slate-100 dark:bg-slate-800 p-1 rounded-xl">
          <button
            type="button"
            onClick={() => setActiveTab('catalogue')}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
              activeTab === 'catalogue'
                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                : 'text-slate-500 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            All Staples ({foods.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('avoid_list')}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all flex items-center gap-1.5 ${
              activeTab === 'avoid_list'
                ? 'bg-red-500/10 text-red-600 dark:text-red-400 border border-red-500/20'
                : 'text-slate-500 hover:text-red-500'
            }`}
          >
            <ShieldAlert className="w-3.5 h-3.5" />
            Avoid / Limit for {userGoal} ({avoidList.length})
          </button>
        </div>
      </div>

      {activeTab === 'catalogue' ? (
        <div className="space-y-4">
          {/* Search & Filter Bar */}
          <div className="flex flex-col sm:flex-row gap-3">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
              <input
                type="text"
                placeholder="Filter by food name, ingredient, or tag (e.g. egusi, jollof, high_fiber)..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-xs focus:outline-none focus:ring-2 focus:ring-orange-500/20 focus:border-orange-500"
              />
            </div>

            {/* Category Pills */}
            <div className="flex items-center gap-1.5 overflow-x-auto pb-1 sm:pb-0">
              {CATEGORIES.map((cat) => (
                <button
                  key={cat.key}
                  type="button"
                  onClick={() => setSelectedCat(cat.key)}
                  className={`px-3 py-2 rounded-xl text-xs font-bold whitespace-nowrap transition-colors ${
                    selectedCat === cat.key
                      ? 'bg-orange-600 text-white shadow-sm'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 hover:bg-slate-200 dark:hover:bg-slate-700'
                  }`}
                >
                  {cat.label}
                </button>
              ))}
            </div>
          </div>

          {/* Foods Grid */}
          {isLoading ? (
            <div className="p-12 text-center text-xs text-slate-400 animate-pulse">
              Loading verified food catalogue...
            </div>
          ) : filteredFoods.length === 0 ? (
            <div className="p-8 text-center rounded-xl border border-dashed border-slate-200 dark:border-slate-800 text-xs text-slate-400">
              No matching foods found for your filter.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
              {filteredFoods.map((food) => (
                <div
                  key={food.id}
                  className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/40 space-y-2.5 flex flex-col justify-between text-xs"
                >
                  <div className="space-y-1.5">
                    <div className="flex items-start justify-between gap-2">
                      <div className="font-bold text-slate-900 dark:text-white leading-snug">
                        {food.name}
                      </div>
                      <span
                        className={`px-2 py-0.5 rounded-md border text-[10px] font-bold uppercase tracking-wider shrink-0 ${getGradeBadgeStyle(
                          food.goalGrade
                        )}`}
                      >
                        {food.goalShortLabel}
                      </span>
                    </div>

                    <div className="text-[11px] text-slate-400">
                      <strong>Portion:</strong> {food.servingSize}
                    </div>

                    {/* Macro Strip */}
                    <div className="grid grid-cols-4 gap-1 text-center py-1 px-2 rounded-lg bg-white dark:bg-slate-900 border border-slate-100 dark:border-slate-800 font-mono text-[11px]">
                      <div>
                        <span className="text-[9px] block text-slate-400 uppercase font-sans">Kcal</span>
                        <strong className="text-slate-900 dark:text-white">{food.calories}</strong>
                      </div>
                      <div>
                        <span className="text-[9px] block text-blue-500 uppercase font-sans">Prot</span>
                        <strong className="text-blue-600 dark:text-blue-400">{food.protein}g</strong>
                      </div>
                      <div>
                        <span className="text-[9px] block text-amber-500 uppercase font-sans">Carb</span>
                        <strong className="text-amber-600 dark:text-amber-400">{food.carbs}g</strong>
                      </div>
                      <div>
                        <span className="text-[9px] block text-emerald-500 uppercase font-sans">Fat</span>
                        <strong className="text-emerald-600 dark:text-emerald-400">{food.fat}g</strong>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5 pt-1 text-[10px]">
                      {food.region === 'nigerian' && (
                        <span className="px-1.5 py-0.5 rounded bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 font-bold">
                          🇳🇬 Nigerian Staple
                        </span>
                      )}
                      {food.isEstimated ? (
                        <span className="px-1.5 py-0.5 rounded bg-amber-500/10 text-amber-600 dark:text-amber-400">
                          Estimated Recipe
                        </span>
                      ) : (
                        <span className="px-1.5 py-0.5 rounded bg-slate-200 dark:bg-slate-800 text-slate-500">
                          Laboratory Standard
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Actions */}
                  <div className="pt-2 border-t border-slate-200/50 dark:border-slate-800/60 flex items-center justify-between gap-2">
                    <span className="text-[10px] text-slate-400 truncate max-w-[150px]" title={food.source}>
                      {food.source}
                    </span>
                    {onAddToPlate && (
                      <button
                        type="button"
                        onClick={() => onAddToPlate(food.id, 1)}
                        className="px-2.5 py-1 rounded-lg bg-orange-600 hover:bg-orange-500 text-white font-bold text-xs flex items-center gap-1 transition-colors shrink-0"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        Add to Plate
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      ) : (
        /* Avoid / Limit List for Active Goal */
        <div className="space-y-4">
          <div className="p-4 rounded-xl bg-red-500/10 border border-red-500/20 text-xs text-red-900 dark:text-red-300 flex items-start gap-3">
            <AlertTriangle className="w-5 h-5 text-red-500 shrink-0 mt-0.5" />
            <div className="space-y-1">
              <div className="font-bold uppercase tracking-wider text-[11px]">
                Caution & Avoid List for {userGoal.replace('_', ' ').toUpperCase()}
              </div>
              <p className="leading-relaxed">
                These foods receive a <strong>Bad</strong> or <strong>Very Bad</strong> rating because their macronutrient density, processing level, or added sugar directly conflicts with your active training goal. Body Forge never passes moral judgment on food; each item simply includes healthier swaps to keep your momentum high.
              </p>
            </div>
          </div>

          <div className="space-y-3">
            {avoidList.map((item) => (
              <div
                key={item.id}
                className="p-4 rounded-xl border border-red-200/60 dark:border-red-950/60 bg-red-50/40 dark:bg-red-950/10 space-y-3 text-xs"
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div>
                    <div className="font-bold text-slate-900 dark:text-white flex items-center gap-2">
                      {item.name}
                      <span className="px-2 py-0.5 rounded bg-red-500/10 text-red-600 dark:text-red-400 text-[10px] font-bold uppercase tracking-wider">
                        {item.label} (Score: {item.score})
                      </span>
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                      Standard Portion: {item.servingSize} • {item.calories} kcal
                    </div>
                  </div>
                </div>

                {/* Conflict Rationale */}
                <div className="space-y-1">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                    Why it conflicts with {userGoal}:
                  </div>
                  <ul className="space-y-1 text-slate-600 dark:text-slate-400">
                    {item.reasons.map((r, rIdx) => (
                      <li key={rIdx} className="flex items-start gap-1.5">
                        <span className="text-red-500 mt-0.5">•</span>
                        <span>{r}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                {/* Healthier Swaps */}
                {item.swaps && item.swaps.length > 0 && (
                  <div className="pt-2 border-t border-slate-200/60 dark:border-slate-800/80 space-y-1.5">
                    <div className="text-[10px] font-bold uppercase tracking-wider text-emerald-600 dark:text-emerald-400 flex items-center gap-1">
                      <Sparkles className="w-3.5 h-3.5" />
                      Healthier Whole-Food Swaps:
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {item.swaps.map((swap, sIdx) => (
                        <div
                          key={sIdx}
                          className="p-2 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-0.5"
                        >
                          <div className="font-bold text-slate-900 dark:text-white flex items-center gap-1">
                            <ArrowRightLeft className="w-3 h-3 text-emerald-500" />
                            {swap.name}
                          </div>
                          <p className="text-[11px] text-slate-500 dark:text-slate-400">
                            {swap.reason}
                          </p>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};

export default NigerianFoodDirectory;

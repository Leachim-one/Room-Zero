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
  { key: 'nigerian', label: 'Nigerian Staples' },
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
              <BookOpen className="w-5 h-5 text-[var(--accent)] shrink-0" />
              Nigerian Food Directory &amp; Whole-Food Database
            </h3>
            <span className="px-2.5 py-0.5 rounded-md bg-[var(--success-soft)] border border-[var(--success-border)] text-[var(--success)] text-xs font-semibold">
              FAO/INFOODS &amp; USDA
            </span>
          </div>
          <p className="text-xs text-[var(--text-secondary)] mt-1">
            Verified nutritional values, typical Nigerian portions, and objective goal alignments. Estimated market recipes are clearly cited.
          </p>
        </div>

        {/* View Toggle Tabs */}
        <div className="flex items-center flex-wrap bg-[var(--bg-elevated)] border border-[var(--border-subtle)] p-1 rounded-xl gap-1 self-start md:self-auto">
          <button
            type="button"
            onClick={() => setActiveTab('catalogue')}
            className={`min-h-[44px] px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
              activeTab === 'catalogue'
                ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-[var(--shadow-sm)]'
                : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
            }`}
          >
            All Staples ({foods.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('avoid_list')}
            className={`min-h-[44px] px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors flex items-center gap-1.5 ${
              activeTab === 'avoid_list'
                ? 'bg-[var(--danger-soft)] text-[var(--danger)] border border-[var(--danger-border)]'
                : 'text-[var(--text-secondary)] hover:text-[var(--danger)]'
            }`}
          >
            <ShieldAlert className="w-3.5 h-3.5 shrink-0" />
            Avoid / Limit for {userGoal} ({avoidList.length})
          </button>
        </div>
      </div>

      {activeTab === 'catalogue' ? (
        <div className="space-y-4">
          {/* Search & Filter Bar */}
          <div className="flex flex-col sm:flex-row gap-3">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-[var(--text-secondary)] absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder="Filter by food name, ingredient, or tag (e.g. egusi, jollof, high_fiber)..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full min-h-[44px] pl-10 pr-4 py-2.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-base text-[var(--text-primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
              />
            </div>

            {/* Category Pills */}
            <div className="flex items-center gap-1.5 overflow-x-auto pb-1 sm:pb-0">
              {CATEGORIES.map((cat) => (
                <button
                  key={cat.key}
                  type="button"
                  onClick={() => setSelectedCat(cat.key)}
                  className={`min-h-[44px] px-3 py-2 rounded-xl text-xs font-semibold whitespace-nowrap transition-colors ${
                    selectedCat === cat.key
                      ? 'bg-[var(--accent)] text-[var(--text-on-accent)]'
                      : 'bg-[var(--bg-elevated)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  {cat.label}
                </button>
              ))}
            </div>
          </div>

          {/* Foods Grid */}
          {isLoading ? (
            <div className="p-12 text-center text-xs text-[var(--text-secondary)]">
              Loading verified food catalogue...
            </div>
          ) : filteredFoods.length === 0 ? (
            <div className="p-8 text-center rounded-xl border border-dashed border-[var(--border-subtle)] text-xs text-[var(--text-secondary)]">
              No matching foods found for your filter.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
              {filteredFoods.map((food) => (
                <div
                  key={food.id}
                  className="p-4 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] space-y-2.5 flex flex-col justify-between text-xs"
                >
                  <div className="space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <div className="font-semibold text-[var(--text-primary)] leading-snug text-sm">
                        {food.name}
                      </div>
                      <span
                        className={`px-2 py-0.5 rounded-md border text-xs font-semibold uppercase shrink-0 ${getGradeBadgeStyle(
                          food.goalGrade
                        )}`}
                      >
                        {food.goalShortLabel}
                      </span>
                    </div>

                    <div className="text-xs text-[var(--text-secondary)]">
                      <strong>Portion:</strong> {food.servingSize}
                    </div>

                    {/* Macro Strip */}
                    <div className="grid grid-cols-4 gap-1 text-center py-1.5 px-2 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-subtle)] font-mono tabular-nums text-xs">
                      <div>
                        <span className="text-xs block text-[var(--text-secondary)] font-sans">Kcal</span>
                        <strong className="text-[var(--text-primary)]">{food.calories}</strong>
                      </div>
                      <div>
                        <span className="text-xs block text-[var(--info)] font-sans">Prot</span>
                        <strong className="text-[var(--info)]">{food.protein}g</strong>
                      </div>
                      <div>
                        <span className="text-xs block text-[var(--warning)] font-sans">Carb</span>
                        <strong className="text-[var(--warning)]">{food.carbs}g</strong>
                      </div>
                      <div>
                        <span className="text-xs block text-[var(--success)] font-sans">Fat</span>
                        <strong className="text-[var(--success)]">{food.fat}g</strong>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5 pt-1 text-xs">
                      {food.region === 'nigerian' && (
                        <span className="px-2 py-0.5 rounded bg-[var(--success-soft)] text-[var(--success)] font-semibold">
                          Nigerian Staple
                        </span>
                      )}
                      {food.isEstimated ? (
                        <span className="px-2 py-0.5 rounded bg-[var(--warning-soft)] text-[var(--warning)]">
                          Estimated Recipe
                        </span>
                      ) : (
                        <span className="px-2 py-0.5 rounded bg-[var(--bg-surface)] text-[var(--text-secondary)] border border-[var(--border-subtle)]">
                          Laboratory Standard
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Actions */}
                  <div className="pt-2 border-t border-[var(--border-subtle)] flex items-center justify-between gap-2">
                    <span className="text-xs text-[var(--text-secondary)] truncate max-w-[160px]" title={food.source}>
                      {food.source}
                    </span>
                    {onAddToPlate && (
                      <button
                        type="button"
                        onClick={() => onAddToPlate(food.id, 1)}
                        className="min-h-[44px] px-3 py-1.5 rounded-xl bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--text-on-accent)] font-semibold text-xs flex items-center gap-1 transition-colors shrink-0"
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
          <div className="p-4 rounded-xl bg-[var(--danger-soft)] border border-[var(--danger-border)] text-xs text-[var(--text-primary)] flex items-start gap-3">
            <AlertTriangle className="w-5 h-5 text-[var(--danger)] shrink-0 mt-0.5" />
            <div className="space-y-1">
              <div className="font-semibold text-xs text-[var(--danger)]">
                Caution &amp; Avoid List for {userGoal.replace('_', ' ').toUpperCase()}
              </div>
              <p className="leading-relaxed text-[var(--text-secondary)]">
                These foods receive a <strong>Bad</strong> or <strong>Very Bad</strong> rating because their macronutrient density, processing level, or added sugar directly conflicts with your active training goal. Body Forge never passes moral judgment on food; each item simply includes healthier swaps to keep your momentum high.
              </p>
            </div>
          </div>

          <div className="space-y-3">
            {avoidList.map((item) => (
              <div
                key={item.id}
                className="p-4 rounded-xl border border-[var(--danger-border)] bg-[var(--bg-elevated)] space-y-3 text-xs"
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div>
                    <div className="font-semibold text-[var(--text-primary)] flex flex-wrap items-center gap-2 text-sm">
                      {item.name}
                      <span className="px-2 py-0.5 rounded bg-[var(--danger-soft)] text-[var(--danger)] text-xs font-semibold uppercase">
                        {item.label} (Score: {item.score})
                      </span>
                    </div>
                    <div className="text-xs text-[var(--text-secondary)] mt-0.5 font-mono tabular-nums">
                      Standard portion: {item.servingSize} • {item.calories} kcal
                    </div>
                  </div>
                </div>

                {/* Conflict Rationale */}
                <div className="space-y-1">
                  <div className="text-xs font-semibold text-[var(--text-secondary)]">
                    Why it conflicts with {userGoal}:
                  </div>
                  <ul className="space-y-1 text-[var(--text-secondary)]">
                    {item.reasons.map((r, rIdx) => (
                      <li key={rIdx} className="flex items-start gap-1.5">
                        <span className="text-[var(--danger)] mt-0.5">•</span>
                        <span>{r}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                {/* Healthier Swaps */}
                {item.swaps && item.swaps.length > 0 && (
                  <div className="pt-2 border-t border-[var(--border-subtle)] space-y-2">
                    <div className="text-xs font-semibold text-[var(--success)] flex items-center gap-1.5">
                      <Sparkles className="w-3.5 h-3.5 shrink-0" />
                      Healthier whole-food swaps:
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {item.swaps.map((swap, sIdx) => (
                        <div
                          key={sIdx}
                          className="p-2.5 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] space-y-0.5"
                        >
                          <div className="font-semibold text-[var(--text-primary)] flex items-center gap-1.5">
                            <ArrowRightLeft className="w-3.5 h-3.5 text-[var(--success)] shrink-0" />
                            {swap.name}
                          </div>
                          <p className="text-xs text-[var(--text-secondary)]">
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

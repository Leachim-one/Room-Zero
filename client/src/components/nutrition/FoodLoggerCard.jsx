import React, { useState, useEffect, useRef } from 'react';
import {
  Utensils,
  Plus,
  Search,
  Trash2,
  Tag,
  Check,
  Info,
  Layers,
  ChevronDown,
  Sparkles,
} from 'lucide-react';
import api from '../../api/axios';

const CATEGORIES = [
  { id: 'all', label: 'All Items' },
  { id: 'protein', label: 'Proteins' },
  { id: 'carbs', label: 'Carbs & Grains' },
  { id: 'produce', label: 'Produce' },
  { id: 'fats', label: 'Healthy Fats' },
  { id: 'supplements', label: 'Supplements' },
];

export const FoodLoggerCard = ({
  meals = [],
  onLogMeal,
  onDeleteMeal,
  isLogging = false,
}) => {
  const [showModal, setShowModal] = useState(false);
  const [activeTab, setActiveTab] = useState('catalogue'); // 'catalogue' | 'quick'
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('all');
  const [searchResults, setSearchResults] = useState([]);
  const [isSearching, setIsSearching] = useState(false);

  // Selected food for catalogue add
  const [selectedFood, setSelectedFood] = useState(null);
  const [servings, setServings] = useState(1.0);

  // Quick add form state
  const [quickName, setQuickName] = useState('');
  const [quickCal, setQuickCal] = useState('');
  const [quickProtein, setQuickProtein] = useState('');
  const [quickCarbs, setQuickCarbs] = useState('');
  const [quickFat, setQuickFat] = useState('');
  const [quickFiber, setQuickFiber] = useState('');
  const foodCacheRef = useRef(new Map());

  // Search catalogue with local cache + debounce
  const fetchCatalogue = async (q = searchQuery, cat = selectedCategory) => {
    const cacheKey = `${String(q || '').trim().toLowerCase()}::${cat || 'all'}`;
    if (foodCacheRef.current.has(cacheKey)) {
      setSearchResults(foodCacheRef.current.get(cacheKey));
      return;
    }
    try {
      setIsSearching(true);
      const res = await api.get(`/bodyweight/nutrition/foods?query=${encodeURIComponent(q)}&category=${cat}`);
      const rows = res.data.data || [];
      foodCacheRef.current.set(cacheKey, rows);
      setSearchResults(rows);
    } catch (err) {
      console.warn('Catalogue search error:', err);
    } finally {
      setIsSearching(false);
    }
  };

  useEffect(() => {
    if (!showModal || activeTab !== 'catalogue') return;
    const delayMs = searchQuery.trim() ? 250 : 0;
    const timer = setTimeout(() => {
      fetchCatalogue(searchQuery, selectedCategory);
    }, delayMs);
    return () => clearTimeout(timer);
  }, [showModal, searchQuery, selectedCategory, activeTab]);

  const handleCatalogueSubmit = async (e) => {
    e.preventDefault();
    if (!selectedFood) return;

    await onLogMeal({
      foodId: selectedFood.id,
      name: selectedFood.name,
      servingSize: selectedFood.servingSize,
      servings: Number(servings),
      calories: selectedFood.calories,
      protein: selectedFood.protein,
      carbs: selectedFood.carbs,
      fat: selectedFood.fat,
      fiber: selectedFood.fiber,
    });

    setSelectedFood(null);
    setServings(1.0);
    setShowModal(false);
  };

  const handleQuickSubmit = async (e) => {
    e.preventDefault();
    if (!quickName || !quickCal) return;

    await onLogMeal({
      name: quickName,
      servingSize: '1 serving',
      servings: 1.0,
      calories: Number(quickCal),
      protein: Number(quickProtein) || 0,
      carbs: Number(quickCarbs) || 0,
      fat: Number(quickFat) || 0,
      fiber: Number(quickFiber) || 0,
    });

    setQuickName('');
    setQuickCal('');
    setQuickProtein('');
    setQuickCarbs('');
    setQuickFat('');
    setQuickFiber('');
    setShowModal(false);
  };

  return (
    <div className="p-5 sm:p-6 rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] shadow-[var(--shadow-sm)] space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-[var(--border-subtle)]">
        <div className="min-w-0">
          <h3 className="font-bold text-base flex items-center gap-2 text-[var(--text-primary)]">
            <Utensils className="w-5 h-5 text-[var(--accent)] shrink-0" />
            Food Log &amp; Goal-Fit Grading
          </h3>
          <p className="text-xs text-[var(--text-secondary)] mt-0.5">
            Grades (A, B, C, D) describe objective macro alignment with your athletic goal. No moral judgment.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setShowModal(true)}
          className="min-h-[44px] px-4 py-2 rounded-xl bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--text-on-accent)] font-semibold text-xs flex items-center gap-1.5 transition-colors self-start sm:self-auto shrink-0"
        >
          <Plus className="w-4 h-4 shrink-0" />
          Log Meal / Food
        </button>
      </div>

      {/* Meals Table / List */}
      <div className="space-y-3">
        {meals.length === 0 ? (
          <div className="p-8 text-center rounded-xl border border-dashed border-[var(--border-subtle)] text-xs text-[var(--text-secondary)] space-y-2">
            <Utensils className="w-8 h-8 mx-auto text-[var(--text-muted)]" />
            <p>No food logged yet today. Tap &quot;Log Meal / Food&quot; above to add from the verified local seed bank or quick-add calories and protein.</p>
          </div>
        ) : (
          <div className="divide-y divide-[var(--border-subtle)] border border-[var(--border-subtle)] rounded-xl overflow-hidden">
            {meals.map((meal) => {
              const gradeColor =
                meal.goalFitGrade === 'A'
                  ? 'bg-[var(--success-soft)] border-[var(--success-border)] text-[var(--success)]'
                  : meal.goalFitGrade === 'B'
                  ? 'bg-[var(--info-soft)] border-[var(--info-border)] text-[var(--info)]'
                  : meal.goalFitGrade === 'C'
                  ? 'bg-[var(--warning-soft)] border-[var(--warning-border)] text-[var(--warning)]'
                  : 'bg-[var(--bg-elevated)] border-[var(--border-subtle)] text-[var(--text-secondary)]';

              return (
                <div
                  key={meal._id}
                  className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-[var(--bg-surface)] hover:bg-[var(--bg-elevated)] transition-colors"
                >
                  <div className="space-y-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-semibold text-sm text-[var(--text-primary)]">
                        {meal.name}
                      </span>
                      <span className="text-xs text-[var(--text-secondary)]">
                        ({meal.servings}x {meal.servingSize})
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded-md border text-xs font-semibold ${gradeColor}`}
                        title={meal.goalFitExplanation}
                      >
                        Grade {meal.goalFitGrade}
                      </span>
                    </div>

                    <p className="text-xs text-[var(--text-secondary)]">
                      {meal.goalFitExplanation}
                    </p>
                  </div>

                  {/* Macros & Action */}
                  <div className="flex items-center justify-between sm:justify-end gap-4 text-xs shrink-0">
                    <div className="flex items-center flex-wrap gap-3 font-mono tabular-nums">
                      <span className="font-semibold text-[var(--text-primary)]">
                        {meal.calories} kcal
                      </span>
                      <span className="text-[var(--info)] font-semibold">
                        {meal.protein}g P
                      </span>
                      <span className="text-[var(--warning)]">
                        {meal.carbs}g C
                      </span>
                      <span className="text-[var(--success)]">
                        {meal.fat}g F
                      </span>
                    </div>

                    <button
                      type="button"
                      onClick={() => onDeleteMeal(meal._id)}
                      className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-[var(--text-secondary)] hover:text-[var(--danger)] hover:bg-[var(--danger-soft)] transition-colors"
                      title="Remove meal"
                      aria-label={`Remove ${meal.name}`}
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Log Food Modal */}
      {showModal && (
        <div className="fixed inset-0 z-[var(--z-modal)] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm" role="dialog" aria-modal="true">
          <div className="w-full max-w-lg max-h-[88dvh] flex flex-col rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] shadow-[var(--shadow-lg)] overflow-hidden">
            {/* Modal Header */}
            <div className="p-5 border-b border-[var(--border-subtle)] flex flex-wrap items-center justify-between gap-3">
              <h4 className="font-bold text-base text-[var(--text-primary)] flex items-center gap-2">
                <Utensils className="w-4 h-4 text-[var(--accent)]" /> Log Meal / Fuel
              </h4>

              <div className="flex items-center gap-1 p-1 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-xs">
                <button
                  type="button"
                  onClick={() => setActiveTab('catalogue')}
                  className={`min-h-[44px] px-3 py-1 rounded-lg font-semibold transition-colors ${
                    activeTab === 'catalogue'
                      ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-[var(--shadow-sm)]'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  Seed Bank
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('quick')}
                  className={`min-h-[44px] px-3 py-1 rounded-lg font-semibold transition-colors ${
                    activeTab === 'quick'
                      ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-[var(--shadow-sm)]'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  Quick Add
                </button>
              </div>
            </div>

            {/* Modal Body */}
            <div className="p-5 overflow-y-auto flex-1 space-y-4">
              {activeTab === 'catalogue' ? (
                <div className="space-y-3.5">
                  {/* Search Bar */}
                  <div className="relative">
                    <Search className="w-4 h-4 text-[var(--text-secondary)] absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      placeholder="Search whole foods (e.g. Chicken, Oats, Eggs, Whey)..."
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      className="w-full min-h-[44px] pl-10 pr-3 py-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-base text-[var(--text-primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
                    />
                  </div>

                  {/* Category Pills */}
                  <div className="flex items-center gap-1.5 overflow-x-auto pb-1 text-xs">
                    {CATEGORIES.map((cat) => (
                      <button
                        key={cat.id}
                        type="button"
                        onClick={() => setSelectedCategory(cat.id)}
                        className={`min-h-[44px] px-3 py-1.5 rounded-xl font-semibold shrink-0 transition-colors ${
                          selectedCategory === cat.id
                            ? 'bg-[var(--accent)] text-[var(--text-on-accent)]'
                            : 'bg-[var(--bg-elevated)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                        }`}
                      >
                        {cat.label}
                      </button>
                    ))}
                  </div>

                  {/* Search Results List */}
                  <div className="divide-y divide-[var(--border-subtle)] border border-[var(--border-subtle)] rounded-xl max-h-52 overflow-y-auto">
                    {searchResults.map((food) => {
                      const isSelected = selectedFood?.id === food.id;
                      return (
                        <button
                          key={food.id}
                          type="button"
                          onClick={() => setSelectedFood(food)}
                          className={`w-full min-h-[44px] p-3 text-xs text-left flex items-center justify-between gap-2 transition-colors ${
                            isSelected
                              ? 'bg-[var(--accent-soft)] border-l-4 border-l-[var(--accent)] text-[var(--text-primary)]'
                              : 'hover:bg-[var(--bg-elevated)] text-[var(--text-primary)]'
                          }`}
                        >
                          <div className="min-w-0">
                            <div className="font-semibold truncate">{food.name}</div>
                            <div className="text-xs text-[var(--text-secondary)]">{food.servingSize}</div>
                          </div>
                          <div className="text-right font-mono tabular-nums text-xs shrink-0">
                            <div className="font-semibold text-[var(--text-primary)]">
                              {food.calories} kcal
                            </div>
                            <div className="text-[var(--info)] font-semibold">{food.protein}g protein</div>
                          </div>
                        </button>
                      );
                    })}
                  </div>

                  {/* Selected Item & Serving Adjuster */}
                  {selectedFood && (
                    <div className="p-3.5 rounded-xl bg-[var(--accent-soft)] border border-[var(--accent-border)] space-y-2.5 text-xs">
                      <div className="flex flex-wrap items-center justify-between gap-2 font-semibold">
                        <span className="text-[var(--text-primary)]">
                          Selected: {selectedFood.name}
                        </span>
                        <span className="font-mono tabular-nums text-[var(--accent)]">
                          {Math.round(selectedFood.calories * servings)} kcal •{' '}
                          {Math.round(selectedFood.protein * servings * 10) / 10}g protein
                        </span>
                      </div>

                      <div className="flex flex-wrap items-center gap-3">
                        <label className="text-xs font-medium text-[var(--text-secondary)]">
                          Servings:
                        </label>
                        <input
                          type="number"
                          step="0.5"
                          min="0.5"
                          max="10"
                          value={servings}
                          onChange={(e) => setServings(e.target.value)}
                          className="w-24 min-h-[44px] px-2.5 py-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-base font-mono font-bold text-center text-[var(--text-primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
                        />
                        <span className="text-xs text-[var(--text-secondary)]">
                          ({selectedFood.servingSize})
                        </span>
                      </div>
                    </div>
                  )}
                </div>
              ) : (
                /* Quick Add Form */
                <form onSubmit={handleQuickSubmit} className="space-y-3 text-xs">
                  <div>
                    <label className="font-semibold text-[var(--text-primary)] block mb-1">
                      Food / Meal Description
                    </label>
                    <input
                      type="text"
                      placeholder="e.g. Scrambled eggs and toast"
                      value={quickName}
                      onChange={(e) => setQuickName(e.target.value)}
                      className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-base text-[var(--text-primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
                      required
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="font-semibold text-[var(--text-primary)] block mb-1">
                        Calories (kcal)
                      </label>
                      <input
                        type="number"
                        placeholder="e.g. 450"
                        value={quickCal}
                        onChange={(e) => setQuickCal(e.target.value)}
                        className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-base font-mono font-semibold text-[var(--text-primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
                        required
                      />
                    </div>

                    <div>
                      <label className="font-semibold text-[var(--text-primary)] block mb-1">
                        Protein (g)
                      </label>
                      <input
                        type="number"
                        placeholder="e.g. 35"
                        value={quickProtein}
                        onChange={(e) => setQuickProtein(e.target.value)}
                        className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-base font-mono font-semibold text-[var(--text-primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-3 gap-2">
                    <div>
                      <label className="text-xs text-[var(--text-secondary)] block mb-1">Carbs (g)</label>
                      <input
                        type="number"
                        placeholder="0"
                        value={quickCarbs}
                        onChange={(e) => setQuickCarbs(e.target.value)}
                        className="w-full min-h-[44px] px-2.5 py-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-base font-mono text-[var(--text-primary)]"
                      />
                    </div>
                    <div>
                      <label className="text-xs text-[var(--text-secondary)] block mb-1">Fat (g)</label>
                      <input
                        type="number"
                        placeholder="0"
                        value={quickFat}
                        onChange={(e) => setQuickFat(e.target.value)}
                        className="w-full min-h-[44px] px-2.5 py-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-base font-mono text-[var(--text-primary)]"
                      />
                    </div>
                    <div>
                      <label className="text-xs text-[var(--text-secondary)] block mb-1">Fiber (g)</label>
                      <input
                        type="number"
                        placeholder="0"
                        value={quickFiber}
                        onChange={(e) => setQuickFiber(e.target.value)}
                        className="w-full min-h-[44px] px-2.5 py-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-base font-mono text-[var(--text-primary)]"
                      />
                    </div>
                  </div>
                </form>
              )}
            </div>

            {/* Modal Footer */}
            <div className="p-4 border-t border-[var(--border-subtle)] bg-[var(--bg-elevated)] flex items-center justify-end gap-2 text-xs">
              <button
                type="button"
                onClick={() => setShowModal(false)}
                className="min-h-[44px] px-4 py-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-canvas)] transition-colors"
              >
                Cancel
              </button>

              {activeTab === 'catalogue' ? (
                <button
                  type="button"
                  disabled={!selectedFood || isLogging}
                  onClick={handleCatalogueSubmit}
                  className="min-h-[44px] px-4 py-2 rounded-xl bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--text-on-accent)] font-semibold transition-colors disabled:opacity-50"
                >
                  {isLogging ? 'Logging...' : 'Add Selected Item'}
                </button>
              ) : (
                <button
                  type="button"
                  disabled={!quickName || !quickCal || isLogging}
                  onClick={handleQuickSubmit}
                  className="min-h-[44px] px-4 py-2 rounded-xl bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--text-on-accent)] font-semibold transition-colors disabled:opacity-50"
                >
                  {isLogging ? 'Logging...' : 'Save Quick Meal'}
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default FoodLoggerCard;

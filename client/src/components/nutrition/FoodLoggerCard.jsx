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
    <div className="p-6 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-100 dark:border-slate-800">
        <div>
          <h3 className="font-bold text-base flex items-center gap-2 text-slate-900 dark:text-white">
            <Utensils className="w-5 h-5 text-orange-600 dark:text-orange-400" />
            Food Log & Goal-Fit Grading
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Grades (A, B, C, D) describe objective macro alignment with your athletic goal. No moral judgment.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setShowModal(true)}
          className="px-3.5 py-2 rounded-xl bg-orange-600 hover:bg-orange-500 text-white font-bold text-xs flex items-center gap-1.5 shadow-sm transition-all self-start sm:self-auto"
        >
          <Plus className="w-4 h-4" />
          Log Meal / Food
        </button>
      </div>

      {/* Meals Table / List */}
      <div className="space-y-3">
        {meals.length === 0 ? (
          <div className="p-8 text-center rounded-xl border border-dashed border-slate-200 dark:border-slate-800 text-xs text-slate-400 space-y-2">
            <Utensils className="w-8 h-8 mx-auto text-slate-300 dark:text-slate-700" />
            <p>No food logged yet today. Tap "Log Meal / Food" above to add from the verified local seed bank or quick-add calories and protein.</p>
          </div>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
            {meals.map((meal) => {
              const gradeColor =
                meal.goalFitGrade === 'A'
                  ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-600 dark:text-emerald-400'
                  : meal.goalFitGrade === 'B'
                  ? 'bg-blue-500/10 border-blue-500/30 text-blue-600 dark:text-blue-400'
                  : meal.goalFitGrade === 'C'
                  ? 'bg-amber-500/10 border-amber-500/30 text-amber-600 dark:text-amber-400'
                  : 'bg-slate-500/10 border-slate-500/30 text-slate-600 dark:text-slate-400';

              return (
                <div
                  key={meal._id}
                  className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white dark:bg-slate-900/40 hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors"
                >
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <span className="font-bold text-sm text-slate-900 dark:text-white">
                        {meal.name}
                      </span>
                      <span className="text-xs text-slate-400">
                        ({meal.servings}x {meal.servingSize})
                      </span>
                      {/* Goal Fit Grade Pill */}
                      <span
                        className={`px-2 py-0.5 rounded-md border text-[10px] font-black tracking-wide ${gradeColor}`}
                        title={meal.goalFitExplanation}
                      >
                        Grade {meal.goalFitGrade}
                      </span>
                    </div>

                    <p className="text-[11px] text-slate-500 dark:text-slate-400 font-sans">
                      {meal.goalFitExplanation}
                    </p>
                  </div>

                  {/* Macros & Action */}
                  <div className="flex items-center justify-between sm:justify-end gap-4 text-xs shrink-0">
                    <div className="flex items-center gap-3 font-mono">
                      <span className="font-bold text-slate-900 dark:text-white">
                        {meal.calories} kcal
                      </span>
                      <span className="text-blue-600 dark:text-blue-400 font-bold">
                        {meal.protein}g P
                      </span>
                      <span className="text-amber-600 dark:text-amber-400">
                        {meal.carbs}g C
                      </span>
                      <span className="text-emerald-600 dark:text-emerald-400">
                        {meal.fat}g F
                      </span>
                    </div>

                    <button
                      type="button"
                      onClick={() => onDeleteMeal(meal._id)}
                      className="p-1 rounded-md text-slate-400 hover:text-red-500 transition-colors"
                      title="Remove meal"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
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
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-fadeIn">
          <div className="w-full max-w-lg max-h-[85vh] flex flex-col rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden">
            {/* Modal Header */}
            <div className="p-5 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
              <h4 className="font-bold text-base text-slate-900 dark:text-white flex items-center gap-2">
                <Utensils className="w-4 h-4 text-orange-600" /> Log Meal / Fuel
              </h4>

              <div className="flex items-center gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs">
                <button
                  type="button"
                  onClick={() => setActiveTab('catalogue')}
                  className={`px-3 py-1 rounded-lg font-bold transition-all ${
                    activeTab === 'catalogue'
                      ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                      : 'text-slate-500 hover:text-slate-800 dark:hover:text-white'
                  }`}
                >
                  Seed Bank
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('quick')}
                  className={`px-3 py-1 rounded-lg font-bold transition-all ${
                    activeTab === 'quick'
                      ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                      : 'text-slate-500 hover:text-slate-800 dark:hover:text-white'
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
                    <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      placeholder="Search whole foods (e.g. Chicken, Oats, Eggs, Whey)..."
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-xs"
                    />
                  </div>

                  {/* Category Pills */}
                  <div className="flex items-center gap-1.5 overflow-x-auto pb-1 text-xs">
                    {CATEGORIES.map((cat) => (
                      <button
                        key={cat.id}
                        type="button"
                        onClick={() => setSelectedCategory(cat.id)}
                        className={`px-2.5 py-1 rounded-lg font-semibold shrink-0 transition-all ${
                          selectedCategory === cat.id
                            ? 'bg-orange-600 text-white'
                            : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400'
                        }`}
                      >
                        {cat.label}
                      </button>
                    ))}
                  </div>

                  {/* Search Results List */}
                  <div className="divide-y divide-slate-100 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-xl max-h-52 overflow-y-auto">
                    {searchResults.map((food) => {
                      const isSelected = selectedFood?.id === food.id;
                      return (
                        <div
                          key={food.id}
                          onClick={() => setSelectedFood(food)}
                          className={`p-3 text-xs flex items-center justify-between cursor-pointer transition-colors ${
                            isSelected
                              ? 'bg-orange-500/10 border-l-4 border-orange-500 text-orange-950 dark:text-orange-200'
                              : 'hover:bg-slate-50 dark:hover:bg-slate-800/40 text-slate-700 dark:text-slate-300'
                          }`}
                        >
                          <div>
                            <div className="font-bold">{food.name}</div>
                            <div className="text-[11px] text-slate-400">{food.servingSize}</div>
                          </div>
                          <div className="text-right font-mono text-[11px]">
                            <div className="font-bold text-slate-900 dark:text-white">
                              {food.calories} kcal
                            </div>
                            <div className="text-blue-500 font-bold">{food.protein}g protein</div>
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  {/* Selected Item & Serving Adjuster */}
                  {selectedFood && (
                    <div className="p-3.5 rounded-xl bg-orange-500/10 border border-orange-500/20 space-y-2 text-xs">
                      <div className="flex items-center justify-between font-bold">
                        <span className="text-orange-900 dark:text-orange-200">
                          Selected: {selectedFood.name}
                        </span>
                        <span className="font-mono text-orange-600 dark:text-orange-400">
                          {Math.round(selectedFood.calories * servings)} kcal •{' '}
                          {Math.round(selectedFood.protein * servings * 10) / 10}g protein
                        </span>
                      </div>

                      <div className="flex items-center gap-3">
                        <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-400">
                          Servings:
                        </label>
                        <input
                          type="number"
                          step="0.5"
                          min="0.5"
                          max="10"
                          value={servings}
                          onChange={(e) => setServings(e.target.value)}
                          className="w-20 px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 text-xs font-bold text-center"
                        />
                        <span className="text-[11px] text-slate-400">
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
                    <label className="font-semibold text-slate-600 dark:text-slate-300">
                      Food / Meal Description
                    </label>
                    <input
                      type="text"
                      placeholder="e.g. Scrambled eggs and toast"
                      value={quickName}
                      onChange={(e) => setQuickName(e.target.value)}
                      className="w-full mt-1 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950"
                      required
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="font-semibold text-slate-600 dark:text-slate-300">
                        Calories (kcal)
                      </label>
                      <input
                        type="number"
                        placeholder="e.g. 450"
                        value={quickCal}
                        onChange={(e) => setQuickCal(e.target.value)}
                        className="w-full mt-1 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 font-bold"
                        required
                      />
                    </div>

                    <div>
                      <label className="font-semibold text-slate-600 dark:text-slate-300">
                        Protein (g)
                      </label>
                      <input
                        type="number"
                        placeholder="e.g. 35"
                        value={quickProtein}
                        onChange={(e) => setQuickProtein(e.target.value)}
                        className="w-full mt-1 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 font-bold"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-3 gap-2">
                    <div>
                      <label className="text-[11px] text-slate-500">Carbs (g)</label>
                      <input
                        type="number"
                        placeholder="0"
                        value={quickCarbs}
                        onChange={(e) => setQuickCarbs(e.target.value)}
                        className="w-full mt-1 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950"
                      />
                    </div>
                    <div>
                      <label className="text-[11px] text-slate-500">Fat (g)</label>
                      <input
                        type="number"
                        placeholder="0"
                        value={quickFat}
                        onChange={(e) => setQuickFat(e.target.value)}
                        className="w-full mt-1 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950"
                      />
                    </div>
                    <div>
                      <label className="text-[11px] text-slate-500">Fiber (g)</label>
                      <input
                        type="number"
                        placeholder="0"
                        value={quickFiber}
                        onChange={(e) => setQuickFiber(e.target.value)}
                        className="w-full mt-1 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950"
                      />
                    </div>
                  </div>
                </form>
              )}
            </div>

            {/* Modal Footer */}
            <div className="p-4 border-t border-slate-100 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/40 flex items-center justify-end gap-2 text-xs">
              <button
                type="button"
                onClick={() => setShowModal(false)}
                className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-800 font-bold hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                Cancel
              </button>

              {activeTab === 'catalogue' ? (
                <button
                  type="button"
                  disabled={!selectedFood || isLogging}
                  onClick={handleCatalogueSubmit}
                  className="px-4 py-2 rounded-xl bg-orange-600 hover:bg-orange-500 text-white font-bold shadow-sm disabled:opacity-50"
                >
                  {isLogging ? 'Logging...' : 'Add Selected Item'}
                </button>
              ) : (
                <button
                  type="button"
                  disabled={!quickName || !quickCal || isLogging}
                  onClick={handleQuickSubmit}
                  className="px-4 py-2 rounded-xl bg-orange-600 hover:bg-orange-500 text-white font-bold shadow-sm disabled:opacity-50"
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

import React, { useState, useEffect } from 'react';
import api from '../../api/axios';
import { useToast } from '../../context/ToastContext';
import { DEFAULT_TIMEZONE, formatLocalDateKey } from '../../utils/liveClock';
import {
  Utensils,
  RefreshCw,
  Calendar,
  Layers,
  BookOpen,
  ShieldCheck,
  Flame,
  Heart,
} from 'lucide-react';
import MacroCalculatorCard from './MacroCalculatorCard.jsx';
import WaterTrackerCard from './WaterTrackerCard.jsx';
import FoodLoggerCard from './FoodLoggerCard.jsx';
import SupplementsGuideCard from './SupplementsGuideCard.jsx';
import FoodGraderCard from './FoodGraderCard.jsx';
import NigerianFoodDirectory from './NigerianFoodDirectory.jsx';

export const NutritionFuelTab = () => {
  const toast = useToast();
  const [nutritionData, setNutritionData] = useState(null);
  const [selectedDate, setSelectedDate] = useState(() =>
    formatLocalDateKey(Date.now(), DEFAULT_TIMEZONE)
  );
  const [activeSubTab, setActiveSubTab] = useState('grader'); // 'grader' | 'daily_log' | 'directory' | 'supplements'
  const [plateItems, setPlateItems] = useState([
    { foodId: 'jollof_rice_nigerian', servings: 1 },
    { foodId: 'suya_beef_skewer', servings: 1 },
  ]);
  const [showBreatherPanel, setShowBreatherPanel] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [isUpdating, setIsUpdating] = useState(false);

  // Fetch daily nutrition status
  const fetchDailyNutrition = async (date = selectedDate) => {
    try {
      setIsLoading(true);
      const res = await api.get(`/bodyweight/nutrition/day?date=${date}`);
      setNutritionData(res.data.data);
    } catch (err) {
      console.error('[NutritionFuelTab] Fetch error:', err);
      toast.error('Failed to load daily nutrition log.');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchDailyNutrition(selectedDate);
  }, [selectedDate]);

  // Log food meal
  const handleLogMeal = async (mealPayload, { silent = false } = {}) => {
    try {
      setIsUpdating(true);
      const res = await api.post('/bodyweight/nutrition/meals', {
        ...mealPayload,
        date: selectedDate,
      });
      setNutritionData(res.data.data);
      if (!silent) {
        toast.success('Food logged! Adherence score updated.');
      }
    } catch (err) {
      toast.error(err.message || 'Failed to log food.');
    } finally {
      setIsUpdating(false);
    }
  };

  const handleAddDirectoryFoodToPlate = (foodId) => {
    if (!foodId) return;
    setPlateItems((prev) => {
      const existing = prev.find((item) => item.foodId === foodId);
      if (existing) {
        return prev.map((item) =>
          item.foodId === foodId
            ? { ...item, servings: Math.round((item.servings + 1) * 10) / 10 }
            : item
        );
      }
      return [...prev, { foodId, servings: 1 }];
    });
    setActiveSubTab('grader');
    toast.success('Food added to your active plate!');
  };

  // Delete food meal
  const handleDeleteMeal = async (mealId) => {
    try {
      setIsUpdating(true);
      const res = await api.delete(`/bodyweight/nutrition/meals/${mealId}?date=${selectedDate}`);
      setNutritionData(res.data.data);
      toast.success('Meal removed.');
    } catch (err) {
      toast.error(err.message || 'Failed to remove meal.');
    } finally {
      setIsUpdating(false);
    }
  };

  // Update water intake
  const handleLogWater = async (amountMl, mode = 'increment') => {
    try {
      setIsUpdating(true);
      const res = await api.post('/bodyweight/nutrition/water', {
        date: selectedDate,
        amountMl,
        mode,
      });
      setNutritionData(res.data.data);
    } catch (err) {
      toast.error(err.message || 'Failed to update hydration.');
    } finally {
      setIsUpdating(false);
    }
  };

  // Toggle supplement checklist
  const handleToggleSupplement = async (supplementKey, checked) => {
    try {
      setIsUpdating(true);
      const res = await api.post('/bodyweight/nutrition/supplements', {
        date: selectedDate,
        supplementKey,
        checked,
      });
      setNutritionData(res.data.data);
      toast.success(`${supplementKey === 'creatine' ? 'Creatine' : 'Protein'} checklist updated.`);
    } catch (err) {
      toast.error(err.message || 'Failed to update supplement.');
    } finally {
      setIsUpdating(false);
    }
  };

  if (isLoading && !nutritionData) {
    return (
      <div className="p-12 text-center text-xs text-slate-400 animate-pulse">
        Loading Nutrition, Macro Calculator & Food Seed Bank...
      </div>
    );
  }

  const log = nutritionData?.log || {};
  const targets = nutritionData?.targets || {};
  const totals = nutritionData?.totals || { calories: 0, protein: 0, carbs: 0, fat: 0, fiber: 0 };
  const supplementsGuide = nutritionData?.supplementsGuide || [];
  const prohibitedPolicy = nutritionData?.prohibitedPolicy || '';
  const foodDistressSupport =
    nutritionData?.foodDistressSupport ||
    targets?.foodDistressSupport ||
    'If you are feeling pressure or distress around food, numbers, or your body, know that your health and wellbeing come first. Take a rest from logging and reach out to a trusted professional.';
  const userGoal = targets?.primaryGoal || 'superhuman';

  return (
    <div className="space-y-6 animate-fadeIn">
      {/* Calm Breather Support Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-1">
        <button
          type="button"
          data-testid="food-breather-toggle-btn"
          onClick={() => setShowBreatherPanel((prev) => !prev)}
          className="text-xs font-medium text-slate-500 hover:text-indigo-600 dark:text-slate-400 dark:hover:text-indigo-300 flex items-center gap-1.5 transition-colors"
        >
          <Heart className="w-3.5 h-3.5 text-rose-500" />
          Need a breather from food numbers?
        </button>
        {targets?.deficitPaused && (
          <span className="text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-amber-500/10 border border-amber-500/30 text-amber-700 dark:text-amber-300">
            Calorie deficit paused for healthy BMI safety
          </span>
        )}
      </div>

      {showBreatherPanel && (
        <div
          data-testid="food-breather-panel"
          className="p-4 rounded-2xl bg-indigo-500/10 border border-indigo-500/20 text-xs text-slate-700 dark:text-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
        >
          <div className="space-y-1">
            <div className="font-bold text-indigo-700 dark:text-indigo-300">
              Rest from Numbers — Nourishment First
            </div>
            <p className="leading-relaxed">{foodDistressSupport}</p>
          </div>
          <button
            type="button"
            onClick={() => setShowBreatherPanel(false)}
            className="px-3 py-1.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-semibold shrink-0"
          >
            Hide note
          </button>
        </div>
      )}
      {/* Sub-Navigation Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3 p-2 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm">
        <div className="flex items-center gap-1.5 flex-wrap">
          <button
            type="button"
            data-testid="subtab-grader"
            onClick={() => setActiveSubTab('grader')}
            className={`px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-2 transition-all ${
              activeSubTab === 'grader'
                ? 'bg-orange-600 text-white shadow-sm ring-2 ring-orange-500/20'
                : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
          >
            <Utensils className="w-4 h-4" />
            Goal-Aware Meal Grader
          </button>

          <button
            type="button"
            data-testid="subtab-directory"
            onClick={() => setActiveSubTab('directory')}
            className={`px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-2 transition-all ${
              activeSubTab === 'directory'
                ? 'bg-orange-600 text-white shadow-sm ring-2 ring-orange-500/20'
                : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
          >
            <BookOpen className="w-4 h-4" />
            Nigerian Food Directory
          </button>

          <button
            type="button"
            data-testid="subtab-daily-log"
            onClick={() => setActiveSubTab('daily_log')}
            className={`px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-2 transition-all ${
              activeSubTab === 'daily_log'
                ? 'bg-orange-600 text-white shadow-sm ring-2 ring-orange-500/20'
                : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
          >
            <Calendar className="w-4 h-4" />
            Daily Fuel & Macros Log
          </button>

          <button
            type="button"
            data-testid="subtab-supplements"
            onClick={() => setActiveSubTab('supplements')}
            className={`px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-2 transition-all ${
              activeSubTab === 'supplements'
                ? 'bg-orange-600 text-white shadow-sm ring-2 ring-orange-500/20'
                : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
          >
            <ShieldCheck className="w-4 h-4" />
            Supplements & NAFDAC Guide
          </button>
        </div>

        {/* Date Selector for logging */}
        <div className="flex items-center gap-2 px-2">
          <input
            type="date"
            value={selectedDate}
            onChange={(e) => setSelectedDate(e.target.value)}
            className="px-2.5 py-1.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-xs font-mono"
          />
          <button
            type="button"
            onClick={() => fetchDailyNutrition(selectedDate)}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 transition-colors"
            title="Refresh daily records"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {/* 1. Meal Grader View */}
      {activeSubTab === 'grader' && (
        <div className="space-y-6">
          <FoodGraderCard
            onLogMeal={handleLogMeal}
            userGoal={userGoal}
            plateItems={plateItems}
            onPlateItemsChange={setPlateItems}
          />
        </div>
      )}

      {/* 2. Nigerian Food Directory & Avoid List View */}
      {activeSubTab === 'directory' && (
        <div className="space-y-6">
          <NigerianFoodDirectory
            userGoal={userGoal}
            onAddToPlate={handleAddDirectoryFoodToPlate}
          />
        </div>
      )}

      {/* 3. Daily Fuel Log & Macro Tracking View */}
      {activeSubTab === 'daily_log' && (
        <div className="space-y-6">
          {/* Macro Calculator & Adherence Breakdown */}
          <MacroCalculatorCard
            targets={targets}
            totals={totals}
            adherenceScore={log.adherenceScore || 0}
          />

          {/* Water Tracker Progress Ring */}
          <WaterTrackerCard
            waterIntakeMl={log.waterIntakeMl || 0}
            waterTargetMl={log.waterTargetMl || 2800}
            onLogWater={handleLogWater}
            isUpdating={isUpdating}
          />

          {/* Food Logger & Shame-Free Goal-Fit Grades */}
          <FoodLoggerCard
            meals={log.meals || []}
            onLogMeal={handleLogMeal}
            onDeleteMeal={handleDeleteMeal}
            isLogging={isUpdating}
          />
        </div>
      )}

      {/* 4. Supplements Guide & Clinical Safety View */}
      {activeSubTab === 'supplements' && (
        <div className="space-y-6">
          <SupplementsGuideCard
            supplementsChecked={log.supplementsChecked || { creatine: false, protein: false }}
            supplementsGuide={supplementsGuide}
            prohibitedPolicy={prohibitedPolicy}
            onToggleSupplement={handleToggleSupplement}
            isUpdating={isUpdating}
          />
        </div>
      )}
    </div>
  );
};

export default NutritionFuelTab;

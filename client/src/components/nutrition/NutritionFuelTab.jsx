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
      <div className="p-12 text-center text-xs text-[var(--text-secondary)]">
        Loading Nutrition, Macro Calculator &amp; Food Seed Bank...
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
          className="min-h-[44px] px-2 text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--accent)] flex items-center gap-1.5 transition-colors"
        >
          <Heart className="w-4 h-4 text-[var(--danger)] shrink-0" />
          Need a breather from food numbers?
        </button>
        {targets?.deficitPaused && (
          <span className="text-xs font-semibold px-2.5 py-1 rounded-full bg-[var(--warning-soft)] border border-[var(--warning-border)] text-[var(--warning)]">
            Calorie deficit paused for healthy BMI safety
          </span>
        )}
      </div>

      {showBreatherPanel && (
        <div
          data-testid="food-breather-panel"
          className="p-4 rounded-2xl bg-[var(--info-soft)] border border-[var(--info-border)] text-xs text-[var(--text-primary)] flex flex-col sm:flex-row sm:items-center justify-between gap-3"
        >
          <div className="space-y-1">
            <div className="font-bold text-[var(--info)]">
              Rest from Numbers — Nourishment First
            </div>
            <p className="leading-relaxed text-[var(--text-secondary)]">{foodDistressSupport}</p>
          </div>
          <button
            type="button"
            onClick={() => setShowBreatherPanel(false)}
            className="min-h-[44px] px-4 py-2 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-xs font-semibold text-[var(--text-primary)] shrink-0"
          >
            Hide note
          </button>
        </div>
      )}

      {/* Sub-Navigation Tabs */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-2.5 rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] shadow-[var(--shadow-sm)]">
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 sm:pb-0">
          <button
            type="button"
            data-testid="subtab-grader"
            onClick={() => setActiveSubTab('grader')}
            className={`min-h-[44px] px-3.5 py-2 rounded-xl text-xs font-semibold whitespace-nowrap flex items-center gap-2 transition-colors ${
              activeSubTab === 'grader'
                ? 'bg-[var(--accent)] text-[var(--text-on-accent)]'
                : 'text-[var(--text-secondary)] hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)]'
            }`}
          >
            <Utensils className="w-4 h-4 shrink-0" />
            Goal-Aware Meal Grader
          </button>

          <button
            type="button"
            data-testid="subtab-directory"
            onClick={() => setActiveSubTab('directory')}
            className={`min-h-[44px] px-3.5 py-2 rounded-xl text-xs font-semibold whitespace-nowrap flex items-center gap-2 transition-colors ${
              activeSubTab === 'directory'
                ? 'bg-[var(--accent)] text-[var(--text-on-accent)]'
                : 'text-[var(--text-secondary)] hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)]'
            }`}
          >
            <BookOpen className="w-4 h-4 shrink-0" />
            Nigerian Food Directory
          </button>

          <button
            type="button"
            data-testid="subtab-daily-log"
            onClick={() => setActiveSubTab('daily_log')}
            className={`min-h-[44px] px-3.5 py-2 rounded-xl text-xs font-semibold whitespace-nowrap flex items-center gap-2 transition-colors ${
              activeSubTab === 'daily_log'
                ? 'bg-[var(--accent)] text-[var(--text-on-accent)]'
                : 'text-[var(--text-secondary)] hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)]'
            }`}
          >
            <Calendar className="w-4 h-4 shrink-0" />
            Daily Fuel &amp; Macros Log
          </button>

          <button
            type="button"
            data-testid="subtab-supplements"
            onClick={() => setActiveSubTab('supplements')}
            className={`min-h-[44px] px-3.5 py-2 rounded-xl text-xs font-semibold whitespace-nowrap flex items-center gap-2 transition-colors ${
              activeSubTab === 'supplements'
                ? 'bg-[var(--accent)] text-[var(--text-on-accent)]'
                : 'text-[var(--text-secondary)] hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)]'
            }`}
          >
            <ShieldCheck className="w-4 h-4 shrink-0" />
            Supplements &amp; NAFDAC Guide
          </button>
        </div>

        {/* Date Selector for logging */}
        <div className="flex items-center gap-2 px-1 shrink-0">
          <input
            type="date"
            value={selectedDate}
            onChange={(e) => setSelectedDate(e.target.value)}
            aria-label="Nutrition log date"
            className="min-h-[44px] px-3 py-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-base font-mono text-[var(--text-primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
          />
          <button
            type="button"
            onClick={() => fetchDailyNutrition(selectedDate)}
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-elevated)] transition-colors"
            title="Refresh daily records"
            aria-label="Refresh daily nutrition records"
          >
            <RefreshCw className={`w-4 h-4 ${isLoading ? 'animate-spin' : ''}`} />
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

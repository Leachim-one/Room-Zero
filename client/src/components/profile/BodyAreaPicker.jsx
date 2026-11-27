import React from 'react';
import { ShieldAlert, Target, Check } from 'lucide-react';

const BODY_AREAS = [
  { id: 'chest', label: 'Chest', category: 'upper', desc: 'Push-up depth, horizontal pressing, pectorals' },
  { id: 'arms', label: 'Arms (Triceps & Biceps)', category: 'upper', desc: 'Arm drive, dips, chin-up flexion' },
  { id: 'shoulders', label: 'Shoulders & Overhead', category: 'upper', desc: 'Pike push-ups, handstands, deltoid stability' },
  { id: 'back', label: 'Back & Lats', category: 'upper', desc: 'Horizontal rows, vertical pulling, rhomboids' },
  { id: 'abs', label: 'Abs & Core', category: 'core', desc: 'Hollow-body holds, planks, midline tension' },
  { id: 'legs', label: 'Legs & Quads', category: 'lower', desc: 'Squats, lunges, pistol progressions' },
  { id: 'glutes', label: 'Glutes & Posterior Chain', category: 'lower', desc: 'Glute bridges, hip hinges, hamstrings' },
];

const LIMITATION_AREAS = [
  { id: 'wrists', label: 'Wrists', warning: 'Filters pseudo-planche and diamond push-ups' },
  { id: 'shoulders', label: 'Shoulders', warning: 'Filters extreme overhead pike/handstand loads' },
  { id: 'elbows', label: 'Elbows', warning: 'Recommends neutral grip and steady eccentric tempo' },
  { id: 'lower_back', label: 'Lower Back', warning: 'Avoids hyperextended superman holds' },
  { id: 'knees', label: 'Knees', warning: 'Filters deep pistol squats and cossack bounds' },
  { id: 'ankles', label: 'Ankles', warning: 'Filters deep unilateral dorsiflexion stresses' },
  { id: 'neck', label: 'Neck', warning: 'Reinforces neutral spine alignment' },
  { id: 'hips', label: 'Hips', warning: 'Favors bilateral symmetric leg movements' },
];

export const BodyAreaPicker = ({
  mode = 'focus', // 'focus' | 'limitations'
  selected = [],
  onChange,
  disabled = false,
}) => {
  const items = mode === 'limitations' ? LIMITATION_AREAS : BODY_AREAS;

  const toggleItem = (id) => {
    if (disabled) return;
    if (selected.includes(id)) {
      onChange(selected.filter((item) => item !== id));
    } else {
      onChange([...selected, id]);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--text-secondary)]">
        <span>
          {mode === 'limitations'
            ? 'Select any joints or areas with pain or limitations (used strictly to filter exercises):'
            : 'Select muscle groups you wish to prioritize for calisthenic adaptation:'}
        </span>
        <span className="font-semibold text-[var(--accent)] font-mono tabular-nums">
          {selected.length} selected
        </span>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
        {items.map((item) => {
          const isSelected = selected.includes(item.id);
          return (
            <button
              key={item.id}
              type="button"
              disabled={disabled}
              onClick={() => toggleItem(item.id)}
              className={`min-h-[44px] text-left p-3.5 rounded-xl border transition-colors flex items-start justify-between gap-3 ${
                isSelected
                  ? mode === 'limitations'
                    ? 'border-[var(--warning)] bg-[var(--warning-soft)] text-[var(--text-primary)]'
                    : 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--text-primary)]'
                  : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-primary)] hover:border-[var(--border-default)]'
              }`}
            >
              <div className="space-y-0.5 min-w-0">
                <div className="font-semibold text-sm flex items-center gap-1.5">
                  {mode === 'limitations' ? (
                    <ShieldAlert className="w-4 h-4 text-[var(--warning)] shrink-0" />
                  ) : (
                    <Target className="w-4 h-4 text-[var(--accent)] shrink-0" />
                  )}
                  {item.label}
                </div>
                <div className="text-xs text-[var(--text-secondary)]">
                  {mode === 'limitations' ? item.warning : item.desc}
                </div>
              </div>

              <div
                className={`w-5 h-5 rounded-md flex items-center justify-center shrink-0 border transition-colors ${
                  isSelected
                    ? mode === 'limitations'
                      ? 'bg-[var(--warning)] border-[var(--warning)] text-[var(--accent-fg)]'
                      : 'bg-[var(--accent)] border-[var(--accent)] text-[var(--text-on-accent)]'
                    : 'border-[var(--border-default)] bg-[var(--bg-elevated)]'
                }`}
              >
                {isSelected && <Check className="w-3.5 h-3.5 stroke-[3]" />}
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
};

export default BodyAreaPicker;

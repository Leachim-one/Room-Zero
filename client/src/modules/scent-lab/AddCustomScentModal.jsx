import React, { useState } from 'react';
import { X, Plus, Trash2 } from 'lucide-react';
import { FAMILY_LABELS, TYPE_LABELS } from './scentUtils';

export default function AddCustomScentModal({
  initialQuery = '',
  onClose,
  api,
  toast,
  onCreated,
}) {
  const [name, setName] = useState(initialQuery);
  const [house, setHouse] = useState('');
  const [family, setFamily] = useState('woody_spicy');
  const [type, setType] = useState('edp');
  const [genderStyle, setGenderStyle] = useState('unisex');
  const [topNotes, setTopNotes] = useState('');
  const [heartNotes, setHeartNotes] = useState('');
  const [baseNotes, setBaseNotes] = useState('');
  const [imageUrl, setImageUrl] = useState('');
  const [imageLabel, setImageLabel] = useState('in_carton');
  const [addToWatchList, setAddToWatchList] = useState(true);
  const [priceIsEstimate, setPriceIsEstimate] = useState(true);
  const [variants, setVariants] = useState([
    { label: '30ml Small Bottle', sizeBucket: 'small', sizeMl: 30, priceNgn: 6000 },
    { label: '100ml Full Bottle', sizeBucket: 'big', sizeMl: 100, priceNgn: 18500 },
  ]);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!name.trim() || !house.trim()) {
      toast.error('Please enter both perfume name and brand/house.');
      return;
    }
    setSubmitting(true);
    try {
      const payload = {
        name: name.trim(),
        house: house.trim(),
        family,
        type,
        genderStyle,
        notes: {
          top: topNotes.split(',').map((s) => s.trim()).filter(Boolean),
          heart: heartNotes.split(',').map((s) => s.trim()).filter(Boolean),
          base: baseNotes.split(',').map((s) => s.trim()).filter(Boolean),
        },
        variants: variants.map((v) => ({
          ...v,
          sizeMl: Number(v.sizeMl) || 30,
          priceNgn: Number(v.priceNgn) || 5000,
          minNgn: Number(v.priceNgn) || 5000,
          maxNgn: Number(v.priceNgn) || 5000,
        })),
        images: imageUrl.trim()
          ? [{ url: imageUrl.trim(), label: imageLabel }]
          : [],
        addToWatchList,
        priceIsEstimate,
      };
      const res = await api.post('/scent-guide/items', payload);
      const created = res.data?.data;
      toast.success(`Added ${created.house} ${created.name}!`);
      onCreated?.(created);
      onClose();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Could not save custom perfume.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[65] bg-black/55 backdrop-blur-sm flex items-center justify-center p-3 sm:p-5 overflow-y-auto"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Add custom perfume"
    >
      <form
        onSubmit={handleSubmit}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-xl rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-2xl p-5 space-y-4 my-auto"
      >
        <div className="flex items-center justify-between border-b border-[var(--border-subtle)] pb-3">
          <div>
            <h2 className="text-lg font-bold">Add Custom Perfume</h2>
            <p className="text-xs text-[var(--text-muted)]">
              Include small and big bottle prices in Naira (₦). Private to your account.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-lg bg-[var(--bg-inset)] text-[var(--text-secondary)]"
            aria-label="Close modal"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <label className="block space-y-1">
            <span className="text-xs font-medium text-[var(--text-secondary)]">Perfume Name *</span>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Black Velvet"
              required
              className="w-full px-3 py-2 rounded-lg text-sm border border-[var(--border-subtle)] bg-[var(--bg-inset)]"
            />
          </label>
          <label className="block space-y-1">
            <span className="text-xs font-medium text-[var(--text-secondary)]">Brand / House *</span>
            <input
              type="text"
              value={house}
              onChange={(e) => setHouse(e.target.value)}
              placeholder="e.g. Avanti, Imperio, Zara..."
              required
              className="w-full px-3 py-2 rounded-lg text-sm border border-[var(--border-subtle)] bg-[var(--bg-inset)]"
            />
          </label>
        </div>

        <div className="grid grid-cols-3 gap-2.5">
          <label className="block space-y-1">
            <span className="text-xs font-medium text-[var(--text-secondary)]">Family</span>
            <select
              value={family}
              onChange={(e) => setFamily(e.target.value)}
              className="w-full px-2.5 py-2 rounded-lg text-xs border border-[var(--border-subtle)] bg-[var(--bg-inset)]"
            >
              {Object.entries(FAMILY_LABELS).map(([k, v]) => (
                <option key={k} value={k}>{v}</option>
              ))}
            </select>
          </label>
          <label className="block space-y-1">
            <span className="text-xs font-medium text-[var(--text-secondary)]">Format</span>
            <select
              value={type}
              onChange={(e) => setType(e.target.value)}
              className="w-full px-2.5 py-2 rounded-lg text-xs border border-[var(--border-subtle)] bg-[var(--bg-inset)]"
            >
              {Object.entries(TYPE_LABELS).map(([k, v]) => (
                <option key={k} value={k}>{v}</option>
              ))}
            </select>
          </label>
          <label className="block space-y-1">
            <span className="text-xs font-medium text-[var(--text-secondary)]">Style</span>
            <select
              value={genderStyle}
              onChange={(e) => setGenderStyle(e.target.value)}
              className="w-full px-2.5 py-2 rounded-lg text-xs border border-[var(--border-subtle)] bg-[var(--bg-inset)]"
            >
              <option value="unisex">Unisex</option>
              <option value="masculine">Masculine</option>
              <option value="feminine">Feminine</option>
            </select>
          </label>
        </div>

        {/* Multi-size prices */}
        <div className="space-y-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-inset)] p-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold">Bottle Sizes & Prices (₦)</span>
            <button
              type="button"
              onClick={() =>
                setVariants((prev) => [
                  ...prev,
                  { label: '50ml Medium', sizeBucket: 'big', sizeMl: 50, priceNgn: 11000 },
                ])
              }
              className="inline-flex items-center gap-1 text-xs font-medium text-[var(--accent-text)] hover:underline"
            >
              <Plus className="w-3.5 h-3.5" />
              Add size
            </button>
          </div>

          {variants.map((v, idx) => (
            <div key={idx} className="grid grid-cols-12 gap-1.5 items-center">
              <input
                type="text"
                value={v.label}
                onChange={(e) =>
                  setVariants((prev) =>
                    prev.map((row, r) => (r === idx ? { ...row, label: e.target.value } : row))
                  )
                }
                placeholder="Label"
                className="col-span-4 px-2 py-1.5 rounded text-xs border border-[var(--border-subtle)] bg-[var(--bg-surface)]"
              />
              <select
                value={v.sizeBucket}
                onChange={(e) =>
                  setVariants((prev) =>
                    prev.map((row, r) => (r === idx ? { ...row, sizeBucket: e.target.value } : row))
                  )
                }
                className="col-span-2 px-1.5 py-1.5 rounded text-xs border border-[var(--border-subtle)] bg-[var(--bg-surface)]"
              >
                <option value="small">Small</option>
                <option value="big">Big</option>
              </select>
              <input
                type="number"
                value={v.sizeMl}
                min={1}
                onChange={(e) =>
                  setVariants((prev) =>
                    prev.map((row, r) => (r === idx ? { ...row, sizeMl: e.target.value } : row))
                  )
                }
                placeholder="ml"
                className="col-span-2 px-2 py-1.5 rounded text-xs border border-[var(--border-subtle)] bg-[var(--bg-surface)]"
              />
              <input
                type="number"
                value={v.priceNgn}
                min={500}
                onChange={(e) =>
                  setVariants((prev) =>
                    prev.map((row, r) => (r === idx ? { ...row, priceNgn: e.target.value } : row))
                  )
                }
                placeholder="₦ Price"
                className="col-span-3 px-2 py-1.5 rounded text-xs border border-[var(--border-subtle)] bg-[var(--bg-surface)]"
              />
              <button
                type="button"
                disabled={variants.length <= 1}
                onClick={() => setVariants((prev) => prev.filter((_, r) => r !== idx))}
                className="col-span-1 flex justify-center text-[var(--danger)] disabled:opacity-30"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          ))}
        </div>

        {/* Notes */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
          <input
            type="text"
            value={topNotes}
            onChange={(e) => setTopNotes(e.target.value)}
            placeholder="Top notes (comma separated)"
            className="px-2.5 py-2 rounded-lg text-xs border border-[var(--border-subtle)] bg-[var(--bg-inset)]"
          />
          <input
            type="text"
            value={heartNotes}
            onChange={(e) => setHeartNotes(e.target.value)}
            placeholder="Heart notes (comma separated)"
            className="px-2.5 py-2 rounded-lg text-xs border border-[var(--border-subtle)] bg-[var(--bg-inset)]"
          />
          <input
            type="text"
            value={baseNotes}
            onChange={(e) => setBaseNotes(e.target.value)}
            placeholder="Base notes (comma separated)"
            className="px-2.5 py-2 rounded-lg text-xs border border-[var(--border-subtle)] bg-[var(--bg-inset)]"
          />
        </div>

        {/* Optional image URL */}
        <div className="grid grid-cols-12 gap-2">
          <select
            value={imageLabel}
            onChange={(e) => setImageLabel(e.target.value)}
            className="col-span-4 px-2.5 py-2 rounded-lg text-xs border border-[var(--border-subtle)] bg-[var(--bg-inset)]"
          >
            <option value="in_carton">In Carton</option>
            <option value="out_of_carton">Out of Carton</option>
            <option value="other">Other</option>
          </select>
          <input
            type="url"
            value={imageUrl}
            onChange={(e) => setImageUrl(e.target.value)}
            placeholder="Optional photo URL (you can also upload files after saving)"
            className="col-span-8 px-2.5 py-2 rounded-lg text-xs border border-[var(--border-subtle)] bg-[var(--bg-inset)]"
          />
        </div>

        <div className="flex flex-wrap items-center gap-4 text-xs">
          <label className="inline-flex items-center gap-1.5">
            <input
              type="checkbox"
              checked={addToWatchList}
              onChange={(e) => setAddToWatchList(e.target.checked)}
            />
            Add straight to my Watch List
          </label>
          <label className="inline-flex items-center gap-1.5">
            <input
              type="checkbox"
              checked={priceIsEstimate}
              onChange={(e) => setPriceIsEstimate(e.target.checked)}
            />
            Mark prices as rough estimates
          </label>
        </div>

        <div className="flex justify-end gap-2 pt-2 border-t border-[var(--border-subtle)]">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-lg text-xs font-medium border border-[var(--border-subtle)] bg-[var(--bg-inset)]"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={submitting}
            className="px-4 py-2 rounded-lg text-xs font-semibold bg-[var(--accent)] text-[var(--accent-ink)] hover:bg-[var(--accent-hover)]"
          >
            {submitting ? 'Saving...' : 'Save Perfume'}
          </button>
        </div>
      </form>
    </div>
  );
}

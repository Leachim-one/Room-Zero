import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Brain, Plus, Pencil, Trash2, Check, X, Info } from 'lucide-react';
import api from '../../api/axios';
import { useToast } from '../../context/ToastContext';

const CATEGORIES = [
  { value: 'goal', label: 'Goal' },
  { value: 'education', label: 'Education (BSc)' },
  { value: 'constraint', label: 'Schedule / Constraint' },
  { value: 'decision', label: 'Decision' },
  { value: 'preference', label: 'Preference' },
  { value: 'commitment', label: 'Commitment' },
  { value: 'struggle', label: 'Struggle' },
  { value: 'skill', label: 'Skill' },
];

export default function CsMemoryPanelModal({ isOpen, onClose }) {
  const toast = useToast();
  const [memories, setMemories] = useState([]);
  const [howItWorks, setHowItWorks] = useState(null);
  const [loading, setLoading] = useState(false);
  const [newFact, setNewFact] = useState('');
  const [newCategory, setNewCategory] = useState('goal');
  const [editingId, setEditingId] = useState(null);
  const [editFact, setEditFact] = useState('');

  const loadMemories = async () => {
    try {
      setLoading(true);
      const res = await api.get('/cs-mentor/memories');
      setMemories(res.data?.data?.memories || []);
      setHowItWorks(res.data?.data?.howItWorks || null);
    } catch {
      toast.error('Could not load mentor memory.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (isOpen) loadMemories();
  }, [isOpen]);

  if (!isOpen) return null;

  const handleAdd = async (e) => {
    e.preventDefault();
    if (newFact.trim().length < 4) return;
    try {
      await api.post('/cs-mentor/memories', {
        category: newCategory,
        fact: newFact.trim(),
      });
      setNewFact('');
      toast.success('Added to layered mentor memory (shared with Telegram).');
      await loadMemories();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Could not save memory');
    }
  };

  const handleSaveEdit = async (id) => {
    if (editFact.trim().length < 4) return;
    try {
      await api.patch(`/cs-mentor/memories/${id}`, { fact: editFact.trim() });
      setEditingId(null);
      toast.success('Memory updated.');
      await loadMemories();
    } catch {
      toast.error('Could not update memory');
    }
  };

  const handleDelete = async (id) => {
    try {
      await api.delete(`/cs-mentor/memories/${id}`);
      setMemories((prev) => prev.filter((m) => String(m._id) !== String(id)));
      toast.success('Memory removed.');
    } catch {
      toast.error('Could not remove memory');
    }
  };

  return createPortal(
    <div
      data-testid="cs-memory-modal"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm"
    >
      <div className="bg-[var(--bg-surface)] border border-[var(--border-default)] rounded-[14px] w-full max-w-2xl max-h-[88dvh] flex flex-col shadow-[var(--shadow-lg)] overflow-hidden">
        <div className="flex items-center justify-between gap-3 px-5 py-4 border-b border-[var(--border-subtle)]">
          <div className="flex items-center gap-2.5 min-w-0">
            <Brain className="w-5 h-5 text-[var(--accent)] shrink-0" />
            <div className="min-w-0">
              <h2 className="font-display text-base font-semibold text-[var(--text-primary)]">
                What the Mentor Remembers (Web &amp; Telegram Shared)
              </h2>
              <p className="text-xs text-[var(--text-secondary)]">
                Inspect, edit, or delete durable facts used across CS Mentor chat and your Telegram bot.
              </p>
            </div>
          </div>
          <button
            type="button"
            data-testid="cs-memory-close"
            onClick={onClose}
            aria-label="Close mentor memory"
            className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-[10px] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-elevated)] shrink-0 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 overflow-y-auto space-y-4">
          {howItWorks && (
            <div className="p-3.5 rounded-[12px] bg-[var(--info-soft)] border border-[var(--border-subtle)] text-xs sm:text-sm space-y-1.5 text-[var(--text-primary)]">
              <div className="flex items-center gap-1.5 font-semibold text-[var(--info)]">
                <Info className="w-4 h-4 shrink-0" />
                <span>How Mentor Memory Works</span>
              </div>
              <p className="leading-relaxed text-[var(--text-secondary)]">
                <strong className="text-[var(--text-primary)]">Before:</strong> {howItWorks.before}
              </p>
              <p className="leading-relaxed text-[var(--text-secondary)]">
                <strong className="text-[var(--text-primary)]">Now:</strong> {howItWorks.now}
              </p>
            </div>
          )}

          <form onSubmit={handleAdd} className="flex flex-col sm:flex-row gap-2">
            <select
              value={newCategory}
              onChange={(e) => setNewCategory(e.target.value)}
              className="min-h-[44px] px-3 py-2 rounded-[10px] border border-[var(--border-default)] bg-[var(--bg-inset)] text-base sm:text-sm text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent)]"
            >
              {CATEGORIES.map((c) => (
                <option key={c.value} value={c.value}>
                  {c.label}
                </option>
              ))}
            </select>
            <input
              type="text"
              data-testid="cs-memory-add-input"
              value={newFact}
              onChange={(e) => setNewFact(e.target.value)}
              placeholder="Add durable fact (e.g. Completed BSc in Computer Science; Internship Mon/Wed/Fri)..."
              className="flex-1 min-h-[44px] px-3.5 py-2 rounded-[10px] border border-[var(--border-default)] bg-[var(--bg-inset)] text-base text-[var(--text-primary)] placeholder:text-[var(--text-tertiary)] focus:outline-none focus:border-[var(--accent)]"
            />
            <button
              type="submit"
              data-testid="cs-memory-add-btn"
              className="min-h-[44px] px-4 py-2 rounded-[10px] bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--text-on-accent)] text-sm font-semibold inline-flex items-center justify-center gap-1.5 shrink-0 transition-colors"
            >
              <Plus className="w-4 h-4 shrink-0" /> Save
            </button>
          </form>

          {loading ? (
            <p className="text-sm text-[var(--text-secondary)]">Loading memories...</p>
          ) : memories.length === 0 ? (
            <p className="text-sm text-[var(--text-secondary)] py-6 text-center">
              No durable facts saved yet. Share your goals, BSc background, or constraints in chat or add one above.
            </p>
          ) : (
            <div className="space-y-2.5">
              {memories.map((mem) => (
                <div
                  key={mem._id}
                  data-testid={`cs-memory-item-${mem._id}`}
                  className="p-3.5 rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-inset)] flex items-start justify-between gap-3"
                >
                  <div className="flex-1 space-y-1.5 min-w-0">
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <span className="px-2 py-0.5 rounded-[6px] bg-[var(--accent-soft)] text-[var(--accent)] font-semibold capitalize">
                        {mem.category}
                      </span>
                      <span className="text-[var(--text-tertiary)]">via {mem.source}</span>
                    </div>
                    {editingId === mem._id ? (
                      <div className="flex items-center gap-2 pt-1">
                        <input
                          type="text"
                          value={editFact}
                          onChange={(e) => setEditFact(e.target.value)}
                          className="flex-1 min-h-[44px] px-3 py-2 rounded-[10px] border border-[var(--accent)] bg-[var(--bg-surface)] text-base text-[var(--text-primary)]"
                        />
                        <button
                          type="button"
                          onClick={() => handleSaveEdit(mem._id)}
                          aria-label="Save edit"
                          className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-[10px] bg-[var(--success)] text-[var(--accent-fg)] shrink-0"
                        >
                          <Check className="w-4 h-4" />
                        </button>
                      </div>
                    ) : (
                      <p className="text-sm text-[var(--text-primary)] leading-relaxed">
                        {mem.fact}
                      </p>
                    )}
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        setEditingId(mem._id);
                        setEditFact(mem.fact);
                      }}
                      className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-[10px] text-[var(--text-tertiary)] hover:text-[var(--accent)] hover:bg-[var(--bg-elevated)] transition-colors"
                      title="Edit memory"
                      aria-label="Edit memory"
                    >
                      <Pencil className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDelete(mem._id)}
                      className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-[10px] text-[var(--text-tertiary)] hover:text-[var(--danger)] hover:bg-[var(--bg-elevated)] transition-colors"
                      title="Delete memory"
                      aria-label="Delete memory"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>,
    document.body
  );
}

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
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/75 backdrop-blur-sm"
    >
      <div className="bg-white dark:bg-[#0c1220] border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-2xl max-h-[88vh] flex flex-col shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200 dark:border-slate-800">
          <div className="flex items-center gap-2.5">
            <Brain className="w-5 h-5 text-sky-500" />
            <div>
              <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                What the Mentor Remembers (Web &amp; Telegram Shared)
              </h2>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Inspect, edit, or delete durable facts used across CS Mentor chat and your Telegram bot.
              </p>
            </div>
          </div>
          <button
            type="button"
            data-testid="cs-memory-close"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 overflow-y-auto space-y-4">
          {howItWorks && (
            <div className="p-3.5 rounded-xl bg-sky-500/5 border border-sky-500/20 text-xs space-y-1.5 text-slate-700 dark:text-slate-300">
              <div className="flex items-center gap-1.5 font-semibold text-sky-600 dark:text-sky-400">
                <Info className="w-3.5 h-3.5" />
                <span>How Mentor Memory Works</span>
              </div>
              <p className="leading-relaxed">
                <strong>Before:</strong> {howItWorks.before}
              </p>
              <p className="leading-relaxed">
                <strong>Now:</strong> {howItWorks.now}
              </p>
            </div>
          )}

          <form onSubmit={handleAdd} className="flex flex-col sm:flex-row gap-2">
            <select
              value={newCategory}
              onChange={(e) => setNewCategory(e.target.value)}
              className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs text-slate-800 dark:text-slate-200"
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
              className="flex-1 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs text-slate-900 dark:text-white"
            />
            <button
              type="submit"
              data-testid="cs-memory-add-btn"
              className="px-3.5 py-2 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-xs font-semibold inline-flex items-center gap-1 shrink-0"
            >
              <Plus className="w-3.5 h-3.5" /> Save
            </button>
          </form>

          {loading ? (
            <p className="text-xs text-slate-500">Loading memories...</p>
          ) : memories.length === 0 ? (
            <p className="text-xs text-slate-500 italic py-4 text-center">
              No durable facts saved yet. Share your goals, BSc background, or constraints in chat or add one above.
            </p>
          ) : (
            <div className="space-y-2">
              {memories.map((mem) => (
                <div
                  key={mem._id}
                  data-testid={`cs-memory-item-${mem._id}`}
                  className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/60 flex items-start justify-between gap-3"
                >
                  <div className="flex-1 space-y-1 min-w-0">
                    <div className="flex items-center gap-2 text-[10px] font-mono uppercase">
                      <span className="px-1.5 py-0.5 rounded bg-sky-500/15 text-sky-700 dark:text-sky-300 font-bold">
                        {mem.category}
                      </span>
                      <span className="text-slate-400">via {mem.source}</span>
                    </div>
                    {editingId === mem._id ? (
                      <div className="flex items-center gap-1.5 pt-1">
                        <input
                          type="text"
                          value={editFact}
                          onChange={(e) => setEditFact(e.target.value)}
                          className="flex-1 px-2.5 py-1 rounded-lg border border-sky-500 bg-white dark:bg-slate-950 text-xs text-slate-900 dark:text-white"
                        />
                        <button
                          type="button"
                          onClick={() => handleSaveEdit(mem._id)}
                          className="p-1.5 rounded-lg bg-emerald-600 text-white"
                        >
                          <Check className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ) : (
                      <p className="text-xs text-slate-800 dark:text-slate-200 leading-relaxed">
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
                      className="p-1.5 rounded-lg text-slate-400 hover:text-sky-500"
                      title="Edit memory"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDelete(mem._id)}
                      className="p-1.5 rounded-lg text-slate-400 hover:text-rose-500"
                      title="Delete memory"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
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

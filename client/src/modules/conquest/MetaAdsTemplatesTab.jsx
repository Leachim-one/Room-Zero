import React, { useState } from 'react';
import { FileText, Plus, Save, Copy, Trash2 } from 'lucide-react';
import api from '../../api/axios';
import { useToast } from '../../context/ToastContext';

const CATEGORIES = [
  { id: 'all', label: 'All' },
  { id: 'message', label: 'Messages' },
  { id: 'script', label: 'Scripts' },
  { id: 'shot_list', label: 'Shot Lists' },
  { id: 'brief', label: 'Briefs' },
];

export default function MetaAdsTemplatesTab({ templates = [], onRefresh }) {
  const toast = useToast();
  const [filter, setFilter] = useState('all');
  const [drafts, setDrafts] = useState({});
  const [savingId, setSavingId] = useState(null);
  const [showNew, setShowNew] = useState(false);
  const [newTpl, setNewTpl] = useState({
    category: 'message',
    title: '',
    content: '',
  });

  const visible =
    filter === 'all' ? templates : templates.filter((t) => t.category === filter);

  const handleSave = async (tpl) => {
    setSavingId(tpl._id);
    try {
      const content = drafts[tpl._id] !== undefined ? drafts[tpl._id] : tpl.content || '';
      await api.patch(`/conquest/templates/${tpl._id}`, { content });
      toast.success('Template saved.');
      await onRefresh();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Could not save template.');
    } finally {
      setSavingId(null);
    }
  };

  const handleCopy = async (tpl) => {
    const content = drafts[tpl._id] !== undefined ? drafts[tpl._id] : tpl.content || '';
    if (!content.trim()) {
      toast.error('Paste your template text before copying.');
      return;
    }
    try {
      await navigator.clipboard.writeText(content);
      toast.success('Copied to clipboard.');
    } catch {
      toast.error('Clipboard copy unavailable.');
    }
  };

  const handleCreate = async (e) => {
    e.preventDefault();
    if (!newTpl.title.trim()) {
      toast.error('Template title is required.');
      return;
    }
    try {
      await api.post('/conquest/templates', newTpl);
      setNewTpl({ category: 'message', title: '', content: '' });
      setShowNew(false);
      toast.success('Template created.');
      await onRefresh();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Could not create template.');
    }
  };

  const handleDelete = async (tplId) => {
    try {
      await api.delete(`/conquest/templates/${tplId}`);
      toast.success('Template removed.');
      await onRefresh();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Could not delete template.');
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-1.5">
          {CATEGORIES.map((c) => (
            <button
              key={c.id}
              type="button"
              onClick={() => setFilter(c.id)}
              className={`min-h-[40px] px-3.5 rounded-[10px] border text-xs font-semibold ${
                filter === c.id
                  ? 'border-[var(--accent)] bg-[var(--accent-tint)] text-[var(--accent-text)]'
                  : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)]'
              }`}
            >
              {c.label}
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={() => setShowNew((v) => !v)}
          className="min-h-[44px] px-4 rounded-[10px] bg-[var(--accent)] text-[var(--accent-ink)] text-xs font-semibold inline-flex items-center gap-1.5"
        >
          <Plus className="w-4 h-4" />
          New Template
        </button>
      </div>

      {showNew && (
        <form
          onSubmit={handleCreate}
          className="p-4 rounded-[14px] border border-[var(--accent-border)] bg-[var(--bg-surface)] space-y-3"
        >
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <select
              value={newTpl.category}
              onChange={(e) => setNewTpl((p) => ({ ...p, category: e.target.value }))}
              className="min-h-[44px] px-3 rounded-[10px] border border-[var(--border-default)] bg-[var(--bg-inset)] text-sm text-[var(--text-primary)]"
            >
              <option value="message">Message</option>
              <option value="script">Script</option>
              <option value="shot_list">Shot List</option>
              <option value="brief">Brief</option>
            </select>
            <input
              type="text"
              required
              placeholder="Template title *"
              value={newTpl.title}
              onChange={(e) => setNewTpl((p) => ({ ...p, title: e.target.value }))}
              className="sm:col-span-2 min-h-[44px] px-3 rounded-[10px] border border-[var(--border-default)] bg-[var(--bg-inset)] text-sm text-[var(--text-primary)]"
            />
          </div>
          <textarea
            rows={4}
            placeholder="Paste your template copy here..."
            value={newTpl.content}
            onChange={(e) => setNewTpl((p) => ({ ...p, content: e.target.value }))}
            className="w-full p-3 rounded-[10px] border border-[var(--border-default)] bg-[var(--bg-inset)] text-sm text-[var(--text-primary)]"
          />
          <div className="flex items-center gap-2">
            <button
              type="submit"
              className="min-h-[44px] px-4 rounded-[10px] bg-[var(--accent)] text-[var(--accent-ink)] text-xs font-semibold"
            >
              Save Template
            </button>
            <button
              type="button"
              onClick={() => setShowNew(false)}
              className="min-h-[44px] px-4 rounded-[10px] border border-[var(--border-subtle)] text-xs text-[var(--text-secondary)]"
            >
              Cancel
            </button>
          </div>
        </form>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {visible.map((tpl) => {
          const val = drafts[tpl._id] !== undefined ? drafts[tpl._id] : tpl.content || '';
          return (
            <div
              key={tpl._id}
              className="rounded-[14px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 space-y-3"
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="flex items-center gap-2">
                    <FileText className="w-4 h-4 text-[var(--accent)] shrink-0" />
                    <h4 className="text-sm font-semibold text-[var(--text-primary)]">{tpl.title}</h4>
                  </div>
                  <span className="inline-block mt-1 px-2 py-0.5 rounded bg-[var(--bg-elevated)] text-[11px] font-medium text-[var(--text-muted)] capitalize">
                    {tpl.category.replace('_', ' ')}
                  </span>
                </div>

                {!tpl.isSeed && (
                  <button
                    type="button"
                    onClick={() => handleDelete(tpl._id)}
                    aria-label={`Delete ${tpl.title}`}
                    className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-[8px] text-[var(--text-muted)] hover:text-[var(--danger)]"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                )}
              </div>

              <textarea
                rows={5}
                value={val}
                onChange={(e) => setDrafts((p) => ({ ...p, [tpl._id]: e.target.value }))}
                placeholder={
                  tpl.placeholderHint || 'Empty placeholder — paste your own template here.'
                }
                className="w-full p-3 rounded-[10px] border border-[var(--border-default)] bg-[var(--bg-inset)] text-xs leading-relaxed text-[var(--text-primary)]"
              />

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={savingId === tpl._id}
                  onClick={() => handleSave(tpl)}
                  className="min-h-[44px] px-4 rounded-[10px] bg-[var(--accent)] text-[var(--accent-ink)] text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-50"
                >
                  <Save className="w-3.5 h-3.5" />
                  {savingId === tpl._id ? 'Saving...' : 'Save'}
                </button>
                <button
                  type="button"
                  onClick={() => handleCopy(tpl)}
                  className="min-h-[44px] px-3.5 rounded-[10px] border border-[var(--border-default)] bg-[var(--bg-elevated)] text-xs font-semibold text-[var(--text-primary)] inline-flex items-center gap-1.5"
                >
                  <Copy className="w-3.5 h-3.5" />
                  Copy
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

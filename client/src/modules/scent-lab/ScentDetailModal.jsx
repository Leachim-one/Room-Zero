import React, { useEffect, useState } from 'react';
import {
  X,
  Plus,
  Upload,
  Link2,
  Edit3,
  Save,
  Sparkles,
  Heart,
  Trash2,
  ShieldCheck,
  ExternalLink,
  Layers,
} from 'lucide-react';
import ScentImageGallery from './ScentImageGallery';
import {
  FAMILY_LABELS,
  TYPE_LABELS,
  compressImageFile,
  formatNgn,
} from './scentUtils';

export default function ScentDetailModal({
  slug,
  onClose,
  api,
  toast,
  onItemUpdated,
  onItemDeleted,
  onToggleWatchList,
  onTryCombo,
}) {
  const [loading, setLoading] = useState(true);
  const [detail, setDetail] = useState(null);

  // Image upload / replace state
  const [uploadMode, setUploadMode] = useState('file'); // 'file' | 'url'
  const [imageLabel, setImageLabel] = useState('in_carton');
  const [imageUrl, setImageUrl] = useState('');
  const [imageCaption, setImageCaption] = useState('');
  const [replaceTarget, setReplaceTarget] = useState(null);
  const [uploading, setUploading] = useState(false);
  const [deletingImageId, setDeletingImageId] = useState(null);

  // Price / variant editing state
  const [editingPrices, setEditingPrices] = useState(false);
  const [variantDrafts, setVariantDrafts] = useState([]);
  const [priceIsEstimate, setPriceIsEstimate] = useState(true);
  const [savingPrices, setSavingPrices] = useState(false);

  useEffect(() => {
    let active = true;
    setLoading(true);
    api
      .get(`/scent-guide/items/${slug}`)
      .then((res) => {
        if (!active) return;
        const data = res.data?.data;
        setDetail(data);
        setVariantDrafts(
          (data?.item?.variants || []).map((v) => ({ ...v }))
        );
        setPriceIsEstimate(data?.item?.priceIsEstimate !== false);
      })
      .catch(() => {
        if (active) toast.error('Could not load perfume details.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [slug]);

  useEffect(() => {
    const onKey = (e) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const item = detail?.item;
  const pairings = [
    ...(detail?.curatedPairings || []),
    ...(detail?.suggestedPairings || []),
  ];

  const handleFileUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file || !item) return;
    setUploading(true);
    try {
      const compressed = await compressImageFile(file);
      const formData = new FormData();
      formData.append('image', compressed);
      formData.append('label', imageLabel);
      formData.append('caption', imageCaption);
      if (replaceTarget?.id) {
        formData.append('replaceImageId', replaceTarget.id);
      }
      const res = await api.post(`/scent-guide/items/${item.slug}/images`, formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      const updatedItem = res.data?.data;
      setDetail((prev) => ({ ...prev, item: updatedItem }));
      setImageCaption('');
      setReplaceTarget(null);
      onItemUpdated?.(updatedItem);
      toast.success(replaceTarget ? 'Photo replaced!' : 'Photo uploaded!');
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to upload image.');
    } finally {
      setUploading(false);
      e.target.value = '';
    }
  };

  const handleAddUrl = async (e) => {
    e.preventDefault();
    if (!imageUrl.trim() || !item) return;
    setUploading(true);
    try {
      const res = await api.post(`/scent-guide/items/${item.slug}/images`, {
        imageUrl: imageUrl.trim(),
        label: imageLabel,
        caption: imageCaption,
        ...(replaceTarget?.id ? { replaceImageId: replaceTarget.id } : {}),
      });
      const updatedItem = res.data?.data;
      setDetail((prev) => ({ ...prev, item: updatedItem }));
      setImageUrl('');
      setImageCaption('');
      setReplaceTarget(null);
      onItemUpdated?.(updatedItem);
      toast.success(replaceTarget ? 'Image replaced & saved locally!' : 'Image downloaded & stored locally!');
    } catch (err) {
      toast.error(err.response?.data?.message || 'Could not fetch or store image URL.');
    } finally {
      setUploading(false);
    }
  };

  const handleChangeImageLabel = async (imageId, nextLabel) => {
    if (!item) return;
    try {
      const res = await api.patch(`/scent-guide/items/${item.slug}/images/${imageId}`, {
        label: nextLabel,
      });
      const updatedItem = res.data?.data;
      setDetail((prev) => ({ ...prev, item: updatedItem }));
      onItemUpdated?.(updatedItem);
      toast.success('Photo label updated.');
    } catch (err) {
      toast.error(err.response?.data?.message || 'Could not update label.');
    }
  };

  const handleMoveImage = async (index, delta) => {
    if (!item?.images?.length) return;
    const sorted = [...item.images].sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
    const targetIdx = index + delta;
    if (targetIdx < 0 || targetIdx >= sorted.length) return;
    const swapped = [...sorted];
    const [moved] = swapped.splice(index, 1);
    swapped.splice(targetIdx, 0, moved);
    const imageIds = swapped.map((img) => img.id);

    try {
      const res = await api.patch(`/scent-guide/items/${item.slug}/images/reorder`, {
        imageIds,
      });
      const updatedItem = res.data?.data;
      setDetail((prev) => ({ ...prev, item: updatedItem }));
      onItemUpdated?.(updatedItem);
    } catch {
      toast.error('Could not reorder photos.');
    }
  };

  const handleDeleteImage = async (imageId) => {
    if (!item) return;
    setDeletingImageId(imageId);
    try {
      const res = await api.delete(`/scent-guide/items/${item.slug}/images/${imageId}`);
      const updatedItem = res.data?.data;
      setDetail((prev) => ({ ...prev, item: updatedItem }));
      onItemUpdated?.(updatedItem);
      toast.success('Photo removed.');
    } catch {
      toast.error('Failed to remove photo.');
    } finally {
      setDeletingImageId(null);
    }
  };

  const handleAddVariantRow = () => {
    setVariantDrafts((prev) => [
      ...prev,
      {
        id: `v-${Date.now()}`,
        label: '30ml Small Bottle',
        sizeBucket: 'small',
        sizeMl: 30,
        priceNgn: 6000,
        minNgn: 5500,
        maxNgn: 6500,
        isEstimate: priceIsEstimate,
      },
    ]);
  };

  const handleSavePrices = async () => {
    if (!item || variantDrafts.length === 0) return;
    setSavingPrices(true);
    try {
      const cleanVariants = variantDrafts.map((v) => {
        const price = Number(v.priceNgn) || 5000;
        const sizeMl = Number(v.sizeMl) || 100;
        return {
          ...v,
          sizeMl,
          sizeBucket: v.sizeBucket || (sizeMl <= 35 ? 'small' : 'big'),
          priceNgn: price,
          minNgn: Number(v.minNgn) || price,
          maxNgn: Math.max(Number(v.minNgn) || price, Number(v.maxNgn) || price),
          isEstimate: priceIsEstimate,
        };
      });
      const res = await api.patch(`/scent-guide/items/${item.slug}`, {
        variants: cleanVariants,
        priceIsEstimate,
      });
      const updatedItem = res.data?.data;
      setDetail((prev) => ({ ...prev, item: updatedItem }));
      setEditingPrices(false);
      onItemUpdated?.(updatedItem);
      toast.success('Prices and bottle sizes updated!');
    } catch (err) {
      toast.error(err.response?.data?.message || 'Could not update prices.');
    } finally {
      setSavingPrices(false);
    }
  };

  const handleDeleteCustom = async () => {
    if (!item?.isCustom) return;
    try {
      await api.delete(`/scent-guide/items/${item.slug}`);
      toast.success('Custom perfume deleted.');
      onItemDeleted?.(item.slug);
      onClose();
    } catch {
      toast.error('Failed to delete custom perfume.');
    }
  };

  return (
    <div
      className="fixed inset-0 z-[65] bg-black/55 backdrop-blur-sm flex items-center justify-center p-3 sm:p-5 overflow-y-auto"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Perfume details"
    >
      <div
        className="w-full max-w-4xl max-h-[92vh] overflow-y-auto rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-2xl p-4 sm:p-6 my-auto"
        onClick={(e) => e.stopPropagation()}
      >
        {loading || !item ? (
          <div className="py-12 text-center text-sm text-[var(--text-muted)]">
            {loading ? 'Loading fragrance profile...' : 'Perfume not found.'}
          </div>
        ) : (
          <div className="space-y-6">
            {/* Header */}
            <div className="flex items-start justify-between gap-4 border-b border-[var(--border-subtle)] pb-4">
              <div>
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-xs font-semibold uppercase tracking-wider text-[var(--accent-text)]">
                    {item.house}
                  </span>
                  <span className="text-xs px-2 py-0.5 rounded-full bg-[var(--bg-inset)] border border-[var(--border-subtle)] text-[var(--text-secondary)]">
                    {TYPE_LABELS[item.type] || item.type} · {FAMILY_LABELS[item.family] || item.family}
                  </span>
                  {item.isCustom && (
                    <span className="text-xs px-2 py-0.5 rounded-full bg-[var(--accent-tint)] text-[var(--accent-text)] font-medium">
                      Your Custom Entry
                    </span>
                  )}
                </div>
                <h2 className="text-xl font-bold mt-1">{item.name}</h2>
                {item.similarInSpiritTo && (
                  <p className="text-xs text-[var(--text-muted)] mt-0.5">{item.similarInSpiritTo}</p>
                )}
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => onToggleWatchList(item)}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors ${
                    item.shelf
                      ? 'bg-[var(--danger-tint)] text-[var(--danger)] border-[var(--danger)]/30'
                      : 'bg-[var(--bg-inset)] text-[var(--text-primary)] border-[var(--border-subtle)] hover:border-[var(--accent)]'
                  }`}
                >
                  <Heart className={`w-3.5 h-3.5 ${item.shelf ? 'fill-current' : ''}`} />
                  {item.shelf ? 'Saved on Shelf' : 'Watch List'}
                </button>
                {item.isCustom && (
                  <button
                    type="button"
                    onClick={handleDeleteCustom}
                    className="p-2 rounded-lg border border-[var(--danger)]/30 text-[var(--danger)] hover:bg-[var(--danger-tint)]"
                    title="Delete custom perfume"
                    aria-label="Delete custom perfume"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                )}
                <button
                  type="button"
                  onClick={onClose}
                  className="p-2 rounded-lg bg-[var(--bg-inset)] hover:bg-[var(--bg-elevated)] text-[var(--text-secondary)]"
                  aria-label="Close modal"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Main 2-column grid: Gallery + Upload on left, Prices/Notes/Tips on right */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div className="space-y-4">
                <ScentImageGallery
                  item={item}
                  variant="detail"
                  onDeleteImage={handleDeleteImage}
                  onMoveImage={handleMoveImage}
                  onChangeLabel={handleChangeImageLabel}
                  onStartReplace={(img) => {
                    setReplaceTarget(img);
                    setImageLabel(img.label || 'out_of_carton');
                    setImageCaption(img.caption || '');
                  }}
                  deletingImageId={deletingImageId}
                />

                {/* Add / Replace Image Panel */}
                <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-inset)] p-3 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold">
                      {replaceTarget
                        ? 'Replacing Selected Photo'
                        : 'Add Photo (In Carton / Out of Carton)'}
                    </span>
                    <div className="flex items-center gap-1.5 text-[11px]">
                      {replaceTarget && (
                        <button
                          type="button"
                          onClick={() => setReplaceTarget(null)}
                          className="px-2 py-0.5 rounded bg-[var(--danger-tint)] text-[var(--danger)]"
                        >
                          Cancel Replace
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setUploadMode('file')}
                        className={`px-2 py-0.5 rounded ${
                          uploadMode === 'file' ? 'bg-[var(--accent)] text-[var(--accent-ink)]' : 'text-[var(--text-muted)]'
                        }`}
                      >
                        Upload
                      </button>
                      <button
                        type="button"
                        onClick={() => setUploadMode('url')}
                        className={`px-2 py-0.5 rounded ${
                          uploadMode === 'url' ? 'bg-[var(--accent)] text-[var(--accent-ink)]' : 'text-[var(--text-muted)]'
                        }`}
                      >
                        Image URL
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <select
                      value={imageLabel}
                      onChange={(e) => setImageLabel(e.target.value)}
                      className="px-2.5 py-1.5 rounded-lg text-xs border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-primary)]"
                      aria-label="Photo type"
                    >
                      <option value="in_carton">In Carton</option>
                      <option value="out_of_carton">Out of Carton</option>
                      <option value="other">Other</option>
                    </select>
                    <input
                      type="text"
                      value={imageCaption}
                      onChange={(e) => setImageCaption(e.target.value)}
                      placeholder="Caption (optional)"
                      className="px-2.5 py-1.5 rounded-lg text-xs border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-primary)]"
                    />
                  </div>

                  {uploadMode === 'file' ? (
                    <label className="flex items-center justify-center gap-2 px-3 py-2 rounded-lg border border-dashed border-[var(--border-strong)] bg-[var(--bg-surface)] text-xs font-medium cursor-pointer hover:border-[var(--accent)] transition-colors">
                      <Upload className="w-3.5 h-3.5" />
                      <span>{uploading ? 'Compressing & uploading...' : 'Choose bottle or box photo'}</span>
                      <input
                        type="file"
                        accept="image/jpeg,image/png,image/webp,image/gif"
                        onChange={handleFileUpload}
                        disabled={uploading}
                        className="sr-only"
                      />
                    </label>
                  ) : (
                    <form onSubmit={handleAddUrl} className="flex gap-2">
                      <div className="relative flex-1">
                        <Link2 className="w-3.5 h-3.5 absolute left-2.5 top-2 text-[var(--text-muted)]" />
                        <input
                          type="url"
                          value={imageUrl}
                          onChange={(e) => setImageUrl(e.target.value)}
                          placeholder="https://example.com/bottle.jpg"
                          required
                          className="w-full pl-8 pr-2.5 py-1.5 rounded-lg text-xs border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-primary)]"
                        />
                      </div>
                      <button
                        type="submit"
                        disabled={uploading}
                        className="px-3 py-1.5 rounded-lg text-xs font-medium bg-[var(--accent)] text-[var(--accent-ink)] hover:bg-[var(--accent-hover)]"
                      >
                        Add
                      </button>
                    </form>
                  )}
                </div>
              </div>

              {/* Right column: Bottle Sizes & Editable Prices, Notes, Authenticity */}
              <div className="space-y-4">
                <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-inset)] p-3.5 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <h3 className="text-sm font-semibold">Sizes & Naira Prices</h3>
                      <p className="text-[11px] text-[var(--text-muted)]">
                        {item.priceIsEstimate !== false
                          ? 'Approximate market estimate — tap Edit to update with your vendor quote.'
                          : 'Saved with your own price quote.'}
                      </p>
                    </div>
                    {!editingPrices ? (
                      <button
                        type="button"
                        onClick={() => setEditingPrices(true)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-medium border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:border-[var(--accent)]"
                      >
                        <Edit3 className="w-3 h-3" />
                        Edit Prices
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={handleSavePrices}
                        disabled={savingPrices}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-medium bg-[var(--accent)] text-[var(--accent-ink)]"
                      >
                        <Save className="w-3 h-3" />
                        {savingPrices ? 'Saving...' : 'Save'}
                      </button>
                    )}
                  </div>

                  {!editingPrices ? (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {(item.variants || []).map((v) => (
                        <div
                          key={v.id}
                          className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-2.5 flex items-center justify-between"
                        >
                          <div>
                            <div className="text-xs font-semibold">{v.label}</div>
                            <div className="text-[11px] text-[var(--text-muted)] capitalize">
                              {v.sizeBucket} bottle · {v.sizeMl}ml
                            </div>
                          </div>
                          <div className="text-right">
                            <div className="text-sm font-bold tabular-nums">{formatNgn(v.priceNgn)}</div>
                            {v.minNgn && v.maxNgn && v.minNgn !== v.maxNgn && (
                              <div className="text-[10px] text-[var(--text-muted)] tabular-nums">
                                {formatNgn(v.minNgn)}–{formatNgn(v.maxNgn)}
                              </div>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div className="space-y-2">
                      <label className="flex items-center gap-2 text-xs text-[var(--text-secondary)]">
                        <input
                          type="checkbox"
                          checked={priceIsEstimate}
                          onChange={(e) => setPriceIsEstimate(e.target.checked)}
                        />
                        Mark prices as approximate estimates
                      </label>
                      {variantDrafts.map((v, idx) => (
                        <div key={v.id || idx} className="grid grid-cols-12 gap-1.5 items-center">
                          <input
                            type="text"
                            value={v.label}
                            onChange={(e) =>
                              setVariantDrafts((prev) =>
                                prev.map((row, r) => (r === idx ? { ...row, label: e.target.value } : row))
                              )
                            }
                            placeholder="Label"
                            className="col-span-4 px-2 py-1 rounded text-xs border border-[var(--border-subtle)] bg-[var(--bg-surface)]"
                          />
                          <select
                            value={v.sizeBucket}
                            onChange={(e) =>
                              setVariantDrafts((prev) =>
                                prev.map((row, r) => (r === idx ? { ...row, sizeBucket: e.target.value } : row))
                              )
                            }
                            className="col-span-2 px-1.5 py-1 rounded text-xs border border-[var(--border-subtle)] bg-[var(--bg-surface)]"
                          >
                            <option value="small">Small</option>
                            <option value="big">Big</option>
                          </select>
                          <input
                            type="number"
                            value={v.sizeMl}
                            onChange={(e) =>
                              setVariantDrafts((prev) =>
                                prev.map((row, r) => (r === idx ? { ...row, sizeMl: Number(e.target.value) } : row))
                              )
                            }
                            placeholder="ml"
                            className="col-span-2 px-2 py-1 rounded text-xs border border-[var(--border-subtle)] bg-[var(--bg-surface)]"
                          />
                          <input
                            type="number"
                            value={v.priceNgn}
                            onChange={(e) => {
                              const val = Number(e.target.value);
                              setVariantDrafts((prev) =>
                                prev.map((row, r) =>
                                  r === idx ? { ...row, priceNgn: val, minNgn: val, maxNgn: val } : row
                                )
                              );
                            }}
                            placeholder="₦ Price"
                            className="col-span-3 px-2 py-1 rounded text-xs border border-[var(--border-subtle)] bg-[var(--bg-surface)]"
                          />
                          <button
                            type="button"
                            disabled={variantDrafts.length <= 1}
                            onClick={() => setVariantDrafts((prev) => prev.filter((_, r) => r !== idx))}
                            className="col-span-1 text-[var(--danger)] text-xs font-bold disabled:opacity-30"
                            title="Remove size"
                          >
                            ×
                          </button>
                        </div>
                      ))}
                      <button
                        type="button"
                        onClick={handleAddVariantRow}
                        className="inline-flex items-center gap-1 text-xs font-medium text-[var(--accent-text)] hover:underline"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        Add bottle size
                      </button>
                    </div>
                  )}
                </div>

                {/* Notes breakdown */}
                <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-inset)] p-3.5 space-y-2 text-xs">
                  <h3 className="text-sm font-semibold">Notes & Climate</h3>
                  <div>
                    <span className="font-medium text-[var(--text-muted)]">Top: </span>
                    {(item.notes?.top || []).join(', ') || '—'}
                  </div>
                  <div>
                    <span className="font-medium text-[var(--text-muted)]">Heart: </span>
                    {(item.notes?.heart || []).join(', ') || '—'}
                  </div>
                  <div>
                    <span className="font-medium text-[var(--text-muted)]">Base: </span>
                    {(item.notes?.base || []).join(', ') || '—'}
                  </div>
                  <div className="pt-1 text-[11px] text-[var(--text-secondary)]">
                    Occasions: {(item.occasions || []).join(', ') || 'Versatile'} · Climate:{' '}
                    {(item.climateFit || []).join(', ')}
                  </div>
                </div>

                {/* Authenticity & Decant */}
                {(item.authenticityNotes || item.decantTip) && (
                  <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-inset)] p-3.5 space-y-1.5 text-xs">
                    <div className="flex items-center gap-1.5 font-semibold text-sm">
                      <ShieldCheck className="w-4 h-4 text-[var(--success)]" />
                      Vendor & Bottle Check
                    </div>
                    {item.authenticityNotes && <p className="text-[var(--text-secondary)]">{item.authenticityNotes}</p>}
                    {item.decantTip && <p className="text-[var(--text-muted)]">Decant tip: {item.decantTip}</p>}
                    {item.sourceUrl && (
                      <a
                        href={item.sourceUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 text-[var(--accent-text)] hover:underline pt-1"
                      >
                        Reference: {item.sourceName}
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    )}
                  </div>
                )}
              </div>
            </div>

            {/* Pairs Well With (Combinations Section) */}
            {pairings.length > 0 && (
              <div className="border-t border-[var(--border-subtle)] pt-4 space-y-2.5">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Layers className="w-4 h-4 text-[var(--accent-text)]" />
                    <h3 className="text-sm font-semibold">Pairs well with (Layering Suggestions)</h3>
                  </div>
                  <span className="text-[11px] text-[var(--text-muted)]">
                    Suggestions only — test 1 spray on skin first
                  </span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  {pairings.slice(0, 3).map((pair, idx) => (
                    <div
                      key={pair.id || idx}
                      className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-inset)] p-3 flex flex-col justify-between gap-2"
                    >
                      <div>
                        <div className="text-xs font-semibold text-[var(--text-primary)]">
                          {pair.partner?.house} {pair.partner?.name}
                        </div>
                        <p className="text-[11px] text-[var(--text-secondary)] mt-1 line-clamp-2">
                          {pair.expectedVibe}
                        </p>
                        <p className="text-[10px] text-[var(--text-muted)] mt-1 line-clamp-2">
                          {pair.sprayOrder}
                        </p>
                      </div>
                      {onTryCombo && pair.partner && (
                        <button
                          type="button"
                          onClick={() => onTryCombo(item.slug, pair.partner.slug)}
                          className="inline-flex items-center justify-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium bg-[var(--accent-tint)] text-[var(--accent-text)] hover:bg-[var(--accent)] hover:text-[var(--accent-ink)] transition-colors"
                        >
                          <Sparkles className="w-3 h-3" />
                          Open in Combinations
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

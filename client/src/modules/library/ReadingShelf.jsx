import React, { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  BookOpen,
  FolderOpen,
  Upload,
  Flame,
  Shield,
  ShieldOff,
  Trash2,
  Pencil,
  X,
  Check,
} from 'lucide-react';
import api from '../../api/axios';
import { useToast } from '../../context/ToastContext';
import { filePicker, isNative } from '../../platform';
import { extractPdfUploadExtras, renderPdfCoverFromBuffer } from './pdfCoverUtil';
import {
  getCachedCoverUrl,
  getSyncCachedCoverUrl,
  invalidateBookCache,
  invalidateShelfCache,
} from './readingCache';

const pdfBackfillAttempted = new Set();

function BookCoverThumbnail({ book, onBackfillCover }) {
  const [src, setSrc] = useState(() =>
    book.hasCover && book.coverKey ? getSyncCachedCoverUrl(book._id, book.coverKey) : ''
  );
  const [imgError, setImgError] = useState(false);

  useEffect(() => {
    let active = true;

    if (book.hasCover && book.coverKey) {
      const existing = getSyncCachedCoverUrl(book._id, book.coverKey);
      if (existing) {
        setSrc(existing);
        setImgError(false);
        return undefined;
      }

      getCachedCoverUrl(book._id, book.coverKey, async () => {
        const res = await api.get(`/reading/books/${book._id}/cover`, { responseType: 'blob' });
        return res.data;
      })
        .then((url) => {
          if (!active) return;
          setSrc(url);
          setImgError(false);
        })
        .catch(() => {
          if (active) setImgError(true);
        });
      return () => {
        active = false;
      };
    }

    // One-time PDF cover generation if an older PDF has no stored cover yet
    if (
      book.format === 'pdf' &&
      !book.hasCover &&
      !pdfBackfillAttempted.has(book._id)
    ) {
      pdfBackfillAttempted.add(book._id);
      (async () => {
        try {
          const resp = await api.get(`/reading/books/${book._id}/file`, { responseType: 'arraybuffer' });
          const extras = await renderPdfCoverFromBuffer(resp.data);
          if (!extras.coverBlob) return;
          const fd = new FormData();
          fd.append('cover', extras.coverBlob, 'cover.jpg');
          const upRes = await api.post(`/reading/books/${book._id}/cover`, fd, {
            headers: { 'Content-Type': 'multipart/form-data' },
          });
          if (extras.author && (!book.author || book.author === 'Unknown Author')) {
            await api.patch(`/reading/books/${book._id}/metadata`, { author: extras.author }).catch(() => {});
          }
          if (active && upRes.data?.data) {
            onBackfillCover?.(upRes.data.data);
          }
        } catch {}
      })();
    }

    return () => {
      active = false;
    };
  }, [book._id, book.hasCover, book.coverKey, book.format]);

  const accent = book.coverAccent || '#C2410C';

  if (src && !imgError) {
    return (
      <img
        src={src}
        alt={`Cover of ${book.title}`}
        width={240}
        height={360}
        loading="lazy"
        decoding="async"
        onError={() => setImgError(true)}
        className="w-full h-full object-cover object-center transition-transform duration-300 group-hover:scale-[1.03]"
      />
    );
  }

  return (
    <div
      className="w-full h-full p-3.5 sm:p-4 flex flex-col justify-between text-white relative overflow-hidden select-none"
      style={{
        background: `linear-gradient(145deg, ${accent} 0%, #1c1917 140%)`,
      }}
    >
      <div
        aria-hidden="true"
        className="absolute inset-y-0 left-0 w-2 bg-gradient-to-r from-black/35 via-white/15 to-transparent"
      />
      <div className="pl-1.5 h-3" />
      <div className="pl-1.5 my-auto space-y-2">
        <h3 className="font-display text-sm sm:text-base font-bold leading-snug line-clamp-4 drop-shadow-sm">
          {book.title}
        </h3>
        <div className="w-8 h-0.5 bg-white/40 rounded-full" />
      </div>
      <p className="pl-1.5 text-[11px] text-white/85 font-medium truncate">
        {book.author || 'Unknown Author'}
      </p>
    </div>
  );
}

export default function ReadingShelf({
  books = [],
  setBooks,
  loading = false,
  settings,
  onUpdateSettings,
  onReloadOverview,
}) {
  const toast = useToast();
  const navigate = useNavigate();
  const fileInputRef = useRef(null);

  const [uploading, setUploading] = useState(false);

  const [editingBook, setEditingBook] = useState(null);
  const [editTitle, setEditTitle] = useState('');
  const [editAuthor, setEditAuthor] = useState('');
  const [editAiConsent, setEditAiConsent] = useState('inherit'); // 'inherit' | 'allow' | 'deny'
  const [savingMeta, setSavingMeta] = useState(false);

  const uploadBookFile = async (file) => {
    if (!file) return;
    setUploading(true);
    try {
      const fd = new FormData();
      fd.append('book', file);

      if (/\.pdf$/i.test(file.name)) {
        const extras = await extractPdfUploadExtras(file);
        if (extras.coverBlob) fd.append('cover', extras.coverBlob, 'cover.jpg');
        if (extras.author) fd.append('author', extras.author);
      }

      const res = await api.post('/reading/books/upload', fd, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      invalidateShelfCache();
      toast.success(`Added "${res.data?.data?.title || file.name}" to your shelf.`);
      await onReloadOverview?.();
    } catch (err) {
      toast.error(
        err.response?.data?.message || 'Upload failed. Only valid .epub, .pdf, or .txt files are accepted.'
      );
    } finally {
      setUploading(false);
    }
  };

  const handleOpenLocalFilePicker = async () => {
    if (isNative()) {
      try {
        const picked = await filePicker.pickFile({ accept: '.epub,.pdf,.txt', multiple: false });
        const entry = picked?.[0];
        if (entry?.data) {
          const binary = atob(entry.data);
          const bytes = new Uint8Array(binary.length);
          for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
          const file = new File([bytes], entry.name || 'book.pdf', {
            type: entry.mimeType || 'application/octet-stream',
          });
          await uploadBookFile(file);
          return;
        }
        if (entry?.blob) {
          const file = new File([entry.blob], entry.name || 'book.pdf', {
            type: entry.mimeType || entry.blob.type || 'application/octet-stream',
          });
          await uploadBookFile(file);
          return;
        }
      } catch {
        // fallback to input picker below
      }
    }
    if (typeof window !== 'undefined' && typeof window.showOpenFilePicker === 'function') {
      try {
        const [handle] = await window.showOpenFilePicker({
          multiple: false,
          types: [
            {
              description: 'Books (.epub, .pdf, .txt)',
              accept: {
                'application/epub+zip': ['.epub'],
                'application/pdf': ['.pdf'],
                'text/plain': ['.txt'],
              },
            },
          ],
        });
        const file = await handle.getFile();
        await uploadBookFile(file);
        return;
      } catch (err) {
        if (err?.name === 'AbortError') return;
      }
    }
    fileInputRef.current?.click();
  };

  const handleDeleteBook = async (bookId) => {
    try {
      await api.delete(`/reading/books/${bookId}`);
      await invalidateBookCache(bookId);
      invalidateShelfCache();
      setBooks((prev) => prev.filter((b) => b._id !== bookId));
      toast.success('Book removed.');
    } catch {
      toast.error('Could not remove book.');
    }
  };

  const openEditModal = (book) => {
    setEditingBook(book);
    setEditTitle(book.title || '');
    setEditAuthor(book.author || '');
    setEditAiConsent(
      book.allowAiReadBookText === true
        ? 'allow'
        : book.allowAiReadBookText === false
        ? 'deny'
        : 'inherit'
    );
  };

  const handleSaveMetadata = async (e) => {
    e.preventDefault();
    if (!editingBook || !editTitle.trim()) return;
    setSavingMeta(true);
    try {
      const allowVal =
        editAiConsent === 'allow' ? true : editAiConsent === 'deny' ? false : null;
      const res = await api.patch(`/reading/books/${editingBook._id}/metadata`, {
        title: editTitle.trim(),
        author: editAuthor.trim() || 'Unknown Author',
        allowAiReadBookText: allowVal,
      });
      const updated = res.data?.data;
      if (updated) {
        setBooks((prev) => prev.map((b) => (b._id === updated._id ? { ...b, ...updated } : b)));
      }
      invalidateShelfCache();
      setEditingBook(null);
      toast.success('Book details updated.');
    } catch (err) {
      toast.error(err.response?.data?.message || 'Could not update book details.');
    } finally {
      setSavingMeta(false);
    }
  };

  if (loading) {
    return (
      <div className="space-y-4 max-w-6xl mx-auto min-w-0 pb-24 md:pb-6" data-testid="reading-shelf-skeleton">
        <div className="h-28 rounded-[14px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] animate-pulse" />
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4 sm:gap-5">
          {[0, 1, 2, 3].map((i) => (
            <div
              key={i}
              className="rounded-[14px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-2.5 space-y-2.5 animate-pulse"
            >
              <div className="aspect-[2/3] w-full rounded-[8px] bg-[var(--bg-inset)]" />
              <div className="h-3.5 w-3/4 rounded bg-[var(--bg-inset)]" />
              <div className="h-3 w-1/2 rounded bg-[var(--bg-inset)]" />
              <div className="h-9 w-full rounded-[10px] bg-[var(--bg-inset)]" />
            </div>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4 max-w-6xl mx-auto min-w-0 pb-24 md:pb-6" data-testid="reading-shelf-page">
      <input
        ref={fileInputRef}
        id="reading-hidden-file-input"
        type="file"
        accept=".epub,.pdf,.txt"
        className="hidden"
        onChange={(e) => {
          const picked = e.target.files?.[0];
          e.target.value = '';
          uploadBookFile(picked);
        }}
      />

      {/* Compact Top Header + Inline AI Privacy Bar */}
      <div className="rounded-[14px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] shadow-[var(--shadow-sm)] p-3.5 sm:p-4 space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="min-w-0">
            <h1 className="font-display text-lg sm:text-xl font-bold text-[var(--text-primary)] flex items-center gap-2">
              <BookOpen className="w-5 h-5 text-[var(--accent)] shrink-0" />
              <span>Reading</span>
            </h1>
            <p className="text-xs text-[var(--text-secondary)] mt-0.5 truncate">
              Private bookshelf for EPUB, PDF &amp; TXT with chapter study &amp; streak tracking.
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <span
              data-testid="shelf-streak-badge"
              className="min-h-[36px] px-2.5 py-1 rounded-[10px] bg-[var(--accent-tint)] border border-[var(--accent-border)]/40 text-[var(--accent-text)] text-xs font-semibold inline-flex items-center gap-1 tabular-nums"
            >
              <Flame className="w-3.5 h-3.5 shrink-0" />
              <span>{settings.streakDays || 0}d streak</span>
              <span className="opacity-70 hidden sm:inline">
                · {Math.round(settings.totalMinutesRead || 0)}m
              </span>
            </span>

            <button
              type="button"
              data-testid="add-book-btn"
              disabled={uploading}
              onClick={handleOpenLocalFilePicker}
              className="min-h-[40px] px-3.5 py-2 rounded-[10px] bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--accent-ink)] text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <FolderOpen className="w-4 h-4 shrink-0" />
              <span>{uploading ? 'Uploading...' : 'Add Book'}</span>
            </button>
          </div>
        </div>

        {/* Compact AI Privacy Banner (preserves exact allowAiReadBookText behavior) */}
        <div className="px-3 py-2.5 rounded-[10px] border border-[var(--border-subtle)] bg-[var(--bg-inset)] flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-start gap-2 min-w-0 flex-1 text-xs">
            {settings.allowAiReadBookText ? (
              <Shield className="w-4 h-4 text-[var(--success)] shrink-0 mt-0.5" />
            ) : (
              <ShieldOff className="w-4 h-4 text-[var(--warning)] shrink-0 mt-0.5" />
            )}
            <div className="min-w-0">
              <span className="font-semibold text-[var(--text-primary)] block">
                Allow AI to read uploaded book text: {settings.allowAiReadBookText ? 'ON' : 'OFF (Private)'}
              </span>
              <span className="text-[11px] text-[var(--text-muted)] block mt-0.5">
                Only the chapter text you choose to study is sent, solely to generate your teaching content.
              </span>
            </div>
          </div>

          <button
            type="button"
            data-testid="toggle-ai-reading-btn"
            onClick={() => onUpdateSettings?.({ allowAiReadBookText: !settings.allowAiReadBookText })}
            className={`min-h-[34px] px-3 py-1 rounded-[8px] text-xs font-semibold shrink-0 transition-colors cursor-pointer ${
              settings.allowAiReadBookText
                ? 'bg-[var(--success)] text-white'
                : 'border border-[var(--border-strong)] bg-[var(--bg-surface)] text-[var(--text-primary)] hover:bg-[var(--bg-elevated)]'
            }`}
          >
            {settings.allowAiReadBookText ? 'Turn AI OFF' : 'Allow AI Study'}
          </button>
        </div>
      </div>

      {/* Kindle-Style Shelf Grid */}
      {books.length === 0 ? (
        <div className="p-10 rounded-[14px] border border-dashed border-[var(--border-default)] bg-[var(--bg-surface)] text-center space-y-3">
          <Upload className="w-8 h-8 text-[var(--accent)] mx-auto" />
          <h2 className="font-display text-lg font-semibold text-[var(--text-primary)]">
            Your private bookshelf is empty
          </h2>
          <p className="text-xs sm:text-sm text-[var(--text-secondary)] max-w-md mx-auto">
            Upload an EPUB, PDF, or TXT book from your phone or computer. It stays private to your account.
          </p>
          <button
            type="button"
            onClick={handleOpenLocalFilePicker}
            className="min-h-[42px] px-5 py-2 rounded-[10px] bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--accent-ink)] text-xs font-semibold cursor-pointer"
          >
            Choose a Book
          </button>
        </div>
      ) : (
        <div
          data-testid="kindle-shelf-grid"
          className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4 sm:gap-5"
        >
          {books.map((book) => (
            <article
              key={book._id}
              data-testid={`book-card-${book._id}`}
              className="group rounded-[14px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] shadow-[var(--shadow-sm)] p-2.5 flex flex-col gap-2.5 transition-shadow hover:shadow-md min-w-0"
            >
              {/* Cover Image */}
              <button
                type="button"
                onClick={() => navigate(`/reading/${book._id}`)}
                aria-label={`Open ${book.title}`}
                className="relative aspect-[2/3] w-full rounded-r-[10px] rounded-l-[4px] overflow-hidden border border-[var(--border-subtle)] bg-[var(--bg-inset)] shadow-sm text-left cursor-pointer focus-visible:outline-2 focus-visible:outline-[var(--accent)]"
              >
                <BookCoverThumbnail
                  book={book}
                  onBackfillCover={(updated) =>
                    setBooks((prev) => prev.map((b) => (b._id === updated._id ? { ...b, ...updated } : b)))
                  }
                />
                <span className="absolute top-2 right-2 px-1.5 py-0.5 rounded bg-black/65 backdrop-blur-sm text-[10px] font-mono uppercase tracking-wider text-white">
                  {book.format}
                </span>
              </button>

              {/* Title, Author (editable) & Progress */}
              <div className="flex-1 flex flex-col justify-between gap-2 min-w-0 px-0.5">
                <div className="space-y-1 min-w-0">
                  <h3 className="font-display text-xs sm:text-sm font-bold text-[var(--text-primary)] line-clamp-2 leading-snug">
                    {book.title}
                  </h3>
                  <div className="flex items-center justify-between gap-1 min-w-0">
                    <p
                      data-testid={`book-author-${book._id}`}
                      className="text-[11px] text-[var(--text-secondary)] truncate"
                    >
                      {book.author || 'Unknown Author'}
                    </p>
                    <button
                      type="button"
                      onClick={() => openEditModal(book)}
                      aria-label={`Edit metadata for ${book.title}`}
                      className="min-w-[28px] min-h-[28px] inline-flex items-center justify-center rounded-md text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-inset)] shrink-0 cursor-pointer"
                      title="Edit title or author"
                    >
                      <Pencil className="w-3 h-3" />
                    </button>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <div className="w-full h-1.5 rounded-full bg-[var(--bg-inset)] overflow-hidden">
                    <div
                      className="h-full bg-[var(--accent)] rounded-full transition-all"
                      style={{ width: `${Math.min(100, book.progressPct || 0)}%` }}
                    />
                  </div>
                  <div className="flex items-center justify-between text-[11px] text-[var(--text-muted)] font-mono tabular-nums">
                    <span>{book.progressPct || 0}%</span>
                    <span>{book.chapterCount ?? book.chapters?.length ?? 1} ch.</span>
                  </div>

                  <div className="flex items-center gap-1.5 pt-0.5">
                    <button
                      type="button"
                      data-testid={`open-book-${book._id}`}
                      onClick={() => navigate(`/reading/${book._id}`)}
                      className="flex-1 min-h-[38px] px-2.5 py-1.5 rounded-[10px] bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--accent-ink)] text-xs font-semibold truncate cursor-pointer transition-colors"
                    >
                      {book.progressPct > 0 ? (
                        'Continue'
                      ) : (
                        <>
                          <span className="sm:hidden">Read</span>
                          <span className="hidden sm:inline">Start Reading</span>
                        </>
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteBook(book._id)}
                      aria-label={`Delete ${book.title}`}
                      className="min-h-[38px] min-w-[38px] inline-flex items-center justify-center rounded-[10px] border border-[var(--border-subtle)] text-[var(--text-muted)] hover:text-[var(--danger)] hover:border-[var(--danger)]/40 cursor-pointer transition-colors"
                      title="Delete book"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            </article>
          ))}
        </div>
      )}

      {/* Edit Title & Author Modal */}
      {editingBook && (
        <div
          className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Edit book details"
        >
          <form
            onSubmit={handleSaveMetadata}
            className="w-full max-w-md rounded-[14px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 shadow-xl space-y-4"
          >
            <div className="flex items-center justify-between">
              <h2 className="font-display text-base font-bold text-[var(--text-primary)]">
                Edit Book Details
              </h2>
              <button
                type="button"
                onClick={() => setEditingBook(null)}
                aria-label="Close"
                className="min-w-[36px] min-h-[36px] inline-flex items-center justify-center rounded-lg text-[var(--text-muted)] hover:bg-[var(--bg-inset)] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3">
              <label className="block space-y-1 text-xs">
                <span className="font-semibold text-[var(--text-secondary)]">Title</span>
                <input
                  type="text"
                  value={editTitle}
                  onChange={(e) => setEditTitle(e.target.value)}
                  required
                  className="w-full min-h-[42px] px-3 rounded-[10px] border border-[var(--border-default)] bg-[var(--bg-inset)] text-sm text-[var(--text-primary)]"
                />
              </label>
              <label className="block space-y-1 text-xs">
                <span className="font-semibold text-[var(--text-secondary)]">Author</span>
                <input
                  type="text"
                  data-testid="edit-author-input"
                  value={editAuthor}
                  onChange={(e) => setEditAuthor(e.target.value)}
                  placeholder="Enter author name"
                  className="w-full min-h-[42px] px-3 rounded-[10px] border border-[var(--border-default)] bg-[var(--bg-inset)] text-sm text-[var(--text-primary)]"
                />
              </label>
              <label className="block space-y-1 text-xs">
                <span className="font-semibold text-[var(--text-secondary)]">
                  AI Chapter Teaching for This Book
                </span>
                <select
                  data-testid="edit-book-ai-select"
                  value={editAiConsent}
                  onChange={(e) => setEditAiConsent(e.target.value)}
                  className="w-full min-h-[42px] px-3 rounded-[10px] border border-[var(--border-default)] bg-[var(--bg-inset)] text-sm text-[var(--text-primary)]"
                >
                  <option value="inherit">Use global Reading &amp; AI setting</option>
                  <option value="allow">Allow AI for this book</option>
                  <option value="deny">Keep private (AI OFF for this book)</option>
                </select>
                <span className="text-[11px] text-[var(--text-muted)] block pt-0.5">
                  Only the chapter text you choose to study is sent, solely to generate your teaching content.
                </span>
              </label>
            </div>

            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setEditingBook(null)}
                className="min-h-[40px] px-4 rounded-[10px] border border-[var(--border-subtle)] text-xs font-semibold text-[var(--text-secondary)] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                data-testid="save-metadata-btn"
                disabled={savingMeta || !editTitle.trim()}
                className="min-h-[40px] px-4 rounded-[10px] bg-[var(--accent)] text-[var(--accent-ink)] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Check className="w-4 h-4" />
                <span>{savingMeta ? 'Saving...' : 'Save'}</span>
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}

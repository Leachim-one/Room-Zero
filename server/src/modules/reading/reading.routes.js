import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { Router } from 'express';
import multer from 'multer';
import { requireAuth } from '../../middleware/auth.middleware.js';
import { validate } from '../../middleware/validate.middleware.js';
import { z } from 'zod';
import { requireModule } from '../navigation/requireModule.middleware.js';
import { validateUploadBuffer } from '../security/uploadValidator.js';
import { ReadingBook } from './ReadingBook.model.js';
import { ReadingChapterStudy } from './ReadingChapterStudy.model.js';
import { extractBookChapters } from './bookTextExtractor.js';
import { extractBookMetadataAndCover, detectImageMime } from './bookMetadataExtractor.js';
import {
  PRIVATE_BOOKS_ROOT,
  getPrivateBookPath,
  getOrCreateReadingSettings,
  updateReadingStreak,
  completeChapterAndGenerateStudy,
  generateDeeperChapterExplanation,
  gradeChapterQuiz,
  loadChapterTextForBook,
  writeParsedChaptersCache,
  deleteParsedChaptersCache,
} from './readingStudy.service.js';
import { TrackCalendarEvent } from '../conquest/TrackCalendarEvent.model.js';
import { ProgressEvent } from '../../models/ProgressEvent.js';
import { toLocalDateString } from '../../services/progressEvents.service.js';

/**
 * Logs/updates one idempotent ProgressEvent per user + local date + book for Reading Calendar tracking.
 */
export async function recordDailyReadingCalendarActivity({
  userId,
  book,
  addedSeconds = 0,
  pagesReadDelta = 0,
  chapterCompletedTitle = '',
  timezone = 'Africa/Lagos',
  eventDate = new Date(),
}) {
  if (!userId || !book?._id) return null;
  const tz = timezone || 'Africa/Lagos';
  const localDate = toLocalDateString(eventDate, tz);
  const dedupeKey = `reading:${String(userId)}:${localDate}:${String(book._id)}`;
  const incSec = Math.max(0, Math.round(Number(addedSeconds) || 0));
  const incPages = Math.max(0, Math.round(Number(pagesReadDelta) || 0));

  const existing = await ProgressEvent.findOne({ userId, dedupeKey });
  if (existing) {
    const nextDur = (existing.durationSec || 0) + incSec;
    const prevPages = Number(existing.metrics?.pagesRead || 0);
    const nextPages = Math.max(prevPages + incPages, Number(book.currentPage || 0));
    const nextMinutes = Math.max(1, Math.round(nextDur / 60));
    existing.durationSec = nextDur;
    existing.date = eventDate;
    existing.metrics = {
      ...(existing.metrics || {}),
      minutesRead: nextMinutes,
      pagesRead: nextPages,
      currentPage: book.currentPage || 1,
      totalPages: book.totalPages || 1,
      progressPct: Math.round(book.progressPct || 0),
    };
    existing.meta = {
      ...(existing.meta || {}),
      bookId: String(book._id),
      bookTitle: book.title,
      author: book.author || 'Unknown Author',
      format: book.format,
      ...(chapterCompletedTitle ? { lastChapter: chapterCompletedTitle } : {}),
    };
    await existing.save();
    return existing;
  }

  const startSec = incSec > 0 ? incSec : 60;
  return ProgressEvent.create({
    userId,
    module: 'reading',
    page: '/reading',
    kind: 'session_completed',
    date: eventDate,
    localDate,
    timezone: tz,
    durationSec: startSec,
    passed: true,
    metrics: {
      minutesRead: Math.max(1, Math.round(startSec / 60)),
      pagesRead: Math.max(incPages, Number(book.currentPage || 0)),
      currentPage: book.currentPage || 1,
      totalPages: book.totalPages || 1,
      progressPct: Math.round(book.progressPct || 0),
    },
    meta: {
      bookId: String(book._id),
      bookTitle: book.title,
      author: book.author || 'Unknown Author',
      format: book.format,
      ...(chapterCompletedTitle ? { lastChapter: chapterCompletedTitle } : {}),
    },
    dedupeKey,
  });
}

const router = Router();
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 25 * 1024 * 1024 },
});

const COVER_ACCENTS = ['#6366f1', '#0ea5e9', '#10b981', '#d97706', '#e11d48', '#8b5cf6'];
const MAX_COVER_BYTES = 5 * 1024 * 1024;

function serializeBook(doc) {
  if (!doc) return null;
  const obj = typeof doc.toObject === 'function' ? doc.toObject() : { ...doc };
  return {
    ...obj,
    hasCover: Boolean(obj.coverKey),
  };
}

async function saveCoverBufferForUser(userId, coverBuffer, extHint = '.jpg') {
  const imgMeta = detectImageMime(coverBuffer);
  if (!imgMeta || coverBuffer.length > MAX_COVER_BYTES) return null;
  const coverKey = `cover_${Date.now()}_${crypto.randomBytes(6).toString('hex')}${imgMeta.ext || extHint}`;
  const coverPath = await getPrivateBookPath(userId, coverKey);
  await fs.mkdir(path.dirname(coverPath), { recursive: true });
  await fs.writeFile(coverPath, coverBuffer);
  return { coverKey, coverMime: imgMeta.mime };
}

router.use(requireAuth, requireModule('library'));

router.get('/overview', async (req, res, next) => {
  try {
    const [rawBooks, settings] = await Promise.all([
      ReadingBook.aggregate([
        { $match: { userId: req.user._id } },
        { $sort: { lastOpenedAt: -1, updatedAt: -1 } },
        {
          $project: {
            userId: 1,
            title: 1,
            author: 1,
            format: 1,
            originalFilename: 1,
            sizeBytes: 1,
            coverKey: 1,
            coverMime: 1,
            coverAccent: 1,
            status: 1,
            currentChapterIndex: 1,
            currentPage: 1,
            totalPages: 1,
            progressPct: 1,
            zoomLevel: 1,
            allowAiReadBookText: 1,
            totalReadSec: 1,
            lastOpenedAt: 1,
            updatedAt: 1,
            chapterCount: { $size: { $ifNull: ['$chapters', []] } },
          },
        },
      ]),
      getOrCreateReadingSettings(req.user._id),
    ]);
    const books = rawBooks.map(serializeBook);
    const currentBook = books.find((b) => b.status === 'reading') || books[0] || null;
    res.json({
      success: true,
      data: {
        books,
        currentBook,
        settings,
        watchFolderConfigured: Boolean(process.env.BOOKS_DIR),
      },
    });
  } catch (err) {
    next(err);
  }
});

router.get('/settings', async (req, res, next) => {
  try {
    const settings = await getOrCreateReadingSettings(req.user._id);
    res.json({ success: true, data: settings.toObject() });
  } catch (err) {
    next(err);
  }
});

const readingSettingsSchema = z.object({
  body: z.object({
    allowAiReadBookText: z.boolean().optional(),
    sendTelegramMoral: z.boolean().optional(),
    fontSizePx: z.coerce.number().min(13).max(28).optional(),
    lineHeight: z.coerce.number().min(1.3).max(2.2).optional(),
    readerTheme: z.enum(['paper', 'sepia', 'night']).optional(),
  }),
});

const metadataPatchSchema = z.object({
  body: z.object({
    title: z.string().max(240).optional(),
    author: z.string().max(160).optional(),
    allowAiReadBookText: z.boolean().nullable().optional(),
  }),
});

const positionPatchSchema = z.object({
  body: z
    .object({
      positionLocation: z.union([z.string().max(500), z.number()]).optional(),
      currentChapterIndex: z.coerce.number().int().min(0).max(5000).optional(),
      currentPage: z.coerce.number().int().min(1).max(20000).optional(),
      totalPages: z.coerce.number().int().min(1).max(20000).optional(),
      progressPct: z.coerce.number().min(0).max(100).optional(),
      addedSeconds: z.coerce.number().min(0).max(7200).optional(),
      status: z.enum(['to_read', 'reading', 'done']).optional(),
      zoomLevel: z.coerce.number().min(0.6).max(2.5).optional(),
      fontSizePx: z.coerce.number().min(13).max(28).optional(),
    })
    .passthrough(),
});

router.patch('/settings', validate(readingSettingsSchema), async (req, res, next) => {
  try {
    const settings = await getOrCreateReadingSettings(req.user._id);
    const { allowAiReadBookText, sendTelegramMoral, fontSizePx, lineHeight, readerTheme } = req.body || {};
    if (typeof allowAiReadBookText === 'boolean') settings.allowAiReadBookText = allowAiReadBookText;
    if (typeof sendTelegramMoral === 'boolean') settings.sendTelegramMoral = sendTelegramMoral;
    if (fontSizePx !== undefined) settings.fontSizePx = Math.max(13, Math.min(28, Number(fontSizePx) || 17));
    if (lineHeight !== undefined) settings.lineHeight = Math.max(1.3, Math.min(2.2, Number(lineHeight) || 1.7));
    if (['paper', 'sepia', 'night'].includes(readerTheme)) settings.readerTheme = readerTheme;
    await settings.save();
    res.json({ success: true, data: settings.toObject() });
  } catch (err) {
    next(err);
  }
});

router.post(
  '/books/upload',
  upload.fields([
    { name: 'book', maxCount: 1 },
    { name: 'cover', maxCount: 1 },
  ]),
  async (req, res, next) => {
    try {
      const bookFile = req.files?.book?.[0] || req.file || null;
      const coverFile = req.files?.cover?.[0] || null;

      if (!bookFile) {
        return res.status(400).json({ success: false, message: 'Book file (.epub, .pdf, or .txt) is required.' });
      }
      const check = validateUploadBuffer({
        buffer: bookFile.buffer,
        filename: bookFile.originalname,
        mimeType: bookFile.mimetype,
        profile: 'book',
      });
      if (!check.valid) {
        return res.status(400).json({ success: false, message: check.reason });
      }

      const format = check.ext.replace('.', '');
      const meta = await extractBookMetadataAndCover({
        buffer: bookFile.buffer,
        format,
        filename: check.safeName,
        suppliedTitle: req.body?.title,
        suppliedAuthor: req.body?.author,
      });

      const storageKey = `${Date.now()}_${crypto.randomBytes(6).toString('hex')}${check.ext}`;
      const fullPath = await getPrivateBookPath(req.user._id, storageKey);
      await fs.mkdir(path.dirname(fullPath), { recursive: true });
      await fs.writeFile(fullPath, bookFile.buffer);

      let coverKey = '';
      let coverMime = '';
      const rawCoverBuf = meta.coverBuffer || coverFile?.buffer || null;
      if (rawCoverBuf) {
        const savedCover = await saveCoverBufferForUser(req.user._id, rawCoverBuf, meta.coverExt || '.jpg');
        if (savedCover) {
          coverKey = savedCover.coverKey;
          coverMime = savedCover.coverMime;
        }
      }

      const extracted = extractBookChapters({ buffer: bookFile.buffer, format, title: meta.title });
      const chapters = extracted.map((c) => ({
        index: c.index,
        title: c.title,
        href: c.href || '',
        wordCount: c.wordCount,
        textPreview: c.textPreview,
        completedAt: null,
      }));

      const accent = COVER_ACCENTS[Math.floor(Math.random() * COVER_ACCENTS.length)];
      const doc = await ReadingBook.create({
        userId: req.user._id,
        title: meta.title || 'Untitled Book',
        author: meta.author || 'Unknown Author',
        format,
        originalFilename: check.safeName,
        storageKey,
        sizeBytes: check.sizeBytes,
        coverKey,
        coverMime,
        coverAccent: accent,
        status: 'to_read',
        totalPages: Math.max(1, chapters.length),
        chapters,
        lastOpenedAt: new Date(),
      });

      await writeParsedChaptersCache(req.user._id, doc._id, extracted);
      res.status(201).json({ success: true, data: serializeBook(doc) });
    } catch (err) {
      next(err);
    }
  }
);

/**
 * Optional dev local BOOKS_DIR watch-folder scan (only when BOOKS_DIR env var is explicitly set).
 */
router.post('/books/scan-folder', async (req, res, next) => {
  try {
    const dir = process.env.BOOKS_DIR?.trim();
    if (!dir) {
      return res.status(400).json({
        success: false,
        message: 'BOOKS_DIR is not configured on the server. Upload files directly or use Add Book.',
      });
    }
    const resolved = path.resolve(dir);
    const entries = await fs.readdir(resolved, { withFileTypes: true });
    const imported = [];
    for (const ent of entries) {
      if (!ent.isFile()) continue;
      const ext = path.extname(ent.name).toLowerCase();
      if (!['.epub', '.pdf', '.txt'].includes(ext)) continue;
      const already = await ReadingBook.findOne({ userId: req.user._id, originalFilename: ent.name }).lean();
      if (already) continue;

      const buf = await fs.readFile(path.join(resolved, ent.name));
      const check = validateUploadBuffer({ buffer: buf, filename: ent.name, profile: 'book' });
      if (!check.valid) continue;

      const format = ext.replace('.', '');
      const meta = await extractBookMetadataAndCover({ buffer: buf, format, filename: ent.name });
      const storageKey = `${Date.now()}_${crypto.randomBytes(6).toString('hex')}${ext}`;
      const dest = await getPrivateBookPath(req.user._id, storageKey);
      await fs.mkdir(path.dirname(dest), { recursive: true });
      await fs.writeFile(dest, buf);

      let coverKey = '';
      let coverMime = '';
      if (meta.coverBuffer) {
        const savedCover = await saveCoverBufferForUser(req.user._id, meta.coverBuffer, meta.coverExt);
        if (savedCover) {
          coverKey = savedCover.coverKey;
          coverMime = savedCover.coverMime;
        }
      }

      const extracted = extractBookChapters({ buffer: buf, format, title: meta.title });
      const chapters = extracted.map((c) => ({
        index: c.index,
        title: c.title,
        href: c.href || '',
        wordCount: c.wordCount,
        textPreview: c.textPreview,
      }));
      const created = await ReadingBook.create({
        userId: req.user._id,
        title: meta.title,
        author: meta.author || 'Unknown Author',
        format,
        originalFilename: ent.name,
        storageKey,
        sizeBytes: check.sizeBytes,
        coverKey,
        coverMime,
        coverAccent: COVER_ACCENTS[imported.length % COVER_ACCENTS.length],
        chapters,
        totalPages: Math.max(1, chapters.length),
      });
      await writeParsedChaptersCache(req.user._id, created._id, extracted);
      imported.push(serializeBook(created));
    }
    res.json({ success: true, data: { importedCount: imported.length, imported } });
  } catch (err) {
    next(err);
  }
});

router.get('/books/:id', async (req, res, next) => {
  try {
    const skipStudies = req.query?.includeStudies === '0';
    const bookQuery = ReadingBook.findOne({ _id: req.params.id, userId: req.user._id })
      .select('-chapters.textPreview -usedQuestionFingerprints')
      .lean();
    if (skipStudies) {
      const book = await bookQuery;
      if (!book) return res.status(404).json({ success: false, message: 'Book not found.' });
      return res.json({ success: true, data: { book: serializeBook(book), studies: [] } });
    }
    const [book, studies] = await Promise.all([
      bookQuery,
      ReadingChapterStudy.find({ userId: req.user._id, bookId: req.params.id })
        .sort({ chapterIndex: 1 })
        .lean(),
    ]);
    if (!book) return res.status(404).json({ success: false, message: 'Book not found.' });
    res.json({ success: true, data: { book: serializeBook(book), studies } });
  } catch (err) {
    next(err);
  }
});

router.get('/books/:id/cover', async (req, res) => {
  try {
    const book = await ReadingBook.findOne({ _id: req.params.id, userId: req.user._id })
      .select('coverKey coverMime')
      .lean();
    if (!book || !book.coverKey) {
      return res.status(404).json({ success: false, message: 'Cover not available.' });
    }
    const etag = `"${book.coverKey}"`;
    if (req.headers['if-none-match'] === etag) {
      res.setHeader('ETag', etag);
      res.setHeader('Cache-Control', 'private, max-age=86400');
      return res.status(304).end();
    }
    const coverPath = await getPrivateBookPath(req.user._id, book.coverKey);
    await fs.access(coverPath);
    res.setHeader('ETag', etag);
    res.setHeader('Content-Type', book.coverMime || 'image/jpeg');
    res.setHeader('Cache-Control', 'private, max-age=86400');
    res.sendFile(coverPath);
  } catch {
    res.status(404).json({ success: false, message: 'Cover file missing on disk.' });
  }
});

router.post('/books/:id/cover', upload.single('cover'), async (req, res, next) => {
  try {
    const book = await ReadingBook.findOne({ _id: req.params.id, userId: req.user._id });
    if (!book) return res.status(404).json({ success: false, message: 'Book not found.' });
    if (!req.file?.buffer) {
      return res.status(400).json({ success: false, message: 'Cover image file is required.' });
    }
    const savedCover = await saveCoverBufferForUser(req.user._id, req.file.buffer);
    if (!savedCover) {
      return res.status(400).json({ success: false, message: 'Cover must be a valid JPEG, PNG, or WebP image (<= 5 MB).' });
    }
    if (book.coverKey && book.coverKey !== savedCover.coverKey) {
      const oldPath = await getPrivateBookPath(req.user._id, book.coverKey);
      await fs.unlink(oldPath).catch(() => {});
    }
    book.coverKey = savedCover.coverKey;
    book.coverMime = savedCover.coverMime;
    await book.save();
    res.json({ success: true, data: serializeBook(book) });
  } catch (err) {
    next(err);
  }
});

router.patch('/books/:id/metadata', validate(metadataPatchSchema), async (req, res, next) => {
  try {
    const book = await ReadingBook.findOne({ _id: req.params.id, userId: req.user._id });
    if (!book) return res.status(404).json({ success: false, message: 'Book not found.' });
    const { title, author, allowAiReadBookText } = req.body || {};
    if (typeof title === 'string') {
      const cleanTitle = title.trim().slice(0, 240);
      if (!cleanTitle) {
        return res.status(400).json({ success: false, message: 'Title cannot be empty.' });
      }
      book.title = cleanTitle;
    }
    if (typeof author === 'string') {
      book.author = (author.trim() || 'Unknown Author').slice(0, 160);
    }
    if (allowAiReadBookText === null || typeof allowAiReadBookText === 'boolean') {
      book.allowAiReadBookText = allowAiReadBookText;
    }
    await book.save();
    res.json({ success: true, data: serializeBook(book) });
  } catch (err) {
    next(err);
  }
});

router.get('/books/:id/file', async (req, res, next) => {
  try {
    const book = await ReadingBook.findOne({ _id: req.params.id, userId: req.user._id }).lean();
    if (!book) return res.status(404).json({ success: false, message: 'Book not found.' });
    const fullPath = await getPrivateBookPath(req.user._id, book.storageKey);
    await fs.access(fullPath);
    res.setHeader('Cache-Control', 'private, no-store');
    res.sendFile(fullPath);
  } catch {
    res.status(404).json({ success: false, message: 'Book file missing on disk.' });
  }
});

router.get('/books/:id/chapters/:chapterIndex/text', async (req, res, next) => {
  try {
    const book = await ReadingBook.findOne({ _id: req.params.id, userId: req.user._id }).lean();
    if (!book) return res.status(404).json({ success: false, message: 'Book not found.' });
    const idx = Math.max(0, Number(req.params.chapterIndex) || 0);
    const text = await loadChapterTextForBook(book, idx);
    res.json({
      success: true,
      data: {
        chapterIndex: idx,
        title: book.chapters?.[idx]?.title || `Chapter ${idx + 1}`,
        text,
      },
    });
  } catch (err) {
    next(err);
  }
});

router.patch('/books/:id/position', validate(positionPatchSchema), async (req, res, next) => {
  try {
    const book = await ReadingBook.findOne({ _id: req.params.id, userId: req.user._id });
    if (!book) return res.status(404).json({ success: false, message: 'Book not found.' });

    const {
      positionLocation,
      currentChapterIndex,
      currentPage,
      totalPages,
      progressPct,
      addedSeconds,
      status,
      zoomLevel,
      fontSizePx,
    } = req.body || {};
    const prevPage = book.currentPage || 1;
    const prevPct = book.progressPct || 0;

    if (positionLocation !== undefined) book.positionLocation = String(positionLocation).slice(0, 500);
    if (currentChapterIndex !== undefined) book.currentChapterIndex = Math.max(0, Number(currentChapterIndex) || 0);
    if (currentPage !== undefined) book.currentPage = Math.max(1, Number(currentPage) || 1);
    if (totalPages !== undefined) book.totalPages = Math.max(1, Number(totalPages) || 1);
    if (progressPct !== undefined) book.progressPct = Math.max(0, Math.min(100, Number(progressPct) || 0));
    if (zoomLevel !== undefined && Number.isFinite(Number(zoomLevel))) {
      book.zoomLevel = Math.max(0.6, Math.min(2.5, Number(zoomLevel)));
    }
    if (fontSizePx !== undefined && Number.isFinite(Number(fontSizePx))) {
      book.fontSizePx = Math.max(13, Math.min(28, Number(fontSizePx)));
    }
    if (['to_read', 'reading', 'done'].includes(status)) book.status = status;
    else if (book.status === 'to_read') book.status = 'reading';

    const sec = Math.max(0, Math.min(7200, Number(addedSeconds) || 0));
    let readingSettings = null;
    if (sec > 0) {
      book.totalReadSec = (book.totalReadSec || 0) + sec;
      const updatedSettings = await updateReadingStreak(req.user._id, sec);
      readingSettings = {
        streakDays: updatedSettings.streakDays,
        lastReadDateKey: updatedSettings.lastReadDateKey,
        totalMinutesRead: updatedSettings.totalMinutesRead,
      };
    }
    book.lastOpenedAt = new Date();
    await book.save();

    if (sec > 0 || book.currentPage > prevPage || book.progressPct > prevPct) {
      await recordDailyReadingCalendarActivity({
        userId: req.user._id,
        book,
        addedSeconds: sec,
        pagesReadDelta: Math.max(0, (book.currentPage || 1) - prevPage),
        timezone: req.user?.timezone || 'Africa/Lagos',
      }).catch(() => {});
    }

    res.json({ success: true, data: serializeBook(book), readingSettings });
  } catch (err) {
    next(err);
  }
});

router.post('/books/:id/bookmarks', async (req, res, next) => {
  try {
    const book = await ReadingBook.findOne({ _id: req.params.id, userId: req.user._id });
    if (!book) return res.status(404).json({ success: false, message: 'Book not found.' });
    const bm = {
      id: `bm_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`,
      label: String(req.body?.label || 'Bookmark').slice(0, 120),
      location: String(req.body?.location || book.positionLocation || '0').slice(0, 300),
      chapterIndex: Number(req.body?.chapterIndex ?? book.currentChapterIndex ?? 0),
      createdAt: new Date(),
    };
    book.bookmarks.push(bm);
    await book.save();
    res.status(201).json({ success: true, data: bm });
  } catch (err) {
    next(err);
  }
});

router.post('/books/:id/highlights', async (req, res, next) => {
  try {
    const book = await ReadingBook.findOne({ _id: req.params.id, userId: req.user._id });
    if (!book) return res.status(404).json({ success: false, message: 'Book not found.' });
    const text = String(req.body?.text || '').trim();
    if (!text) return res.status(400).json({ success: false, message: 'Highlight text is required.' });
    const hl = {
      id: `hl_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`,
      text: text.slice(0, 1200),
      note: String(req.body?.note || '').slice(0, 500),
      chapterIndex: Number(req.body?.chapterIndex ?? book.currentChapterIndex ?? 0),
      location: String(req.body?.location || '').slice(0, 300),
      createdAt: new Date(),
    };
    book.highlights.push(hl);
    await book.save();
    res.status(201).json({ success: true, data: hl });
  } catch (err) {
    next(err);
  }
});

router.post('/books/:id/chapters/:chapterIndex/complete', async (req, res, next) => {
  try {
    const chIdx = Number(req.params.chapterIndex) || 0;
    const result = await completeChapterAndGenerateStudy({
      userId: req.user._id,
      bookId: req.params.id,
      chapterIndex: chIdx,
      suppliedChapterText: req.body?.chapterText || '',
      forceRegenerate: Boolean(req.body?.forceRegenerate),
      enableBookAi: typeof req.body?.enableBookAi === 'boolean' ? req.body.enableBookAi : undefined,
    });
    if (!result) return res.status(404).json({ success: false, message: 'Book not found.' });
    const bookDoc = await ReadingBook.findOne({ _id: req.params.id, userId: req.user._id }).lean();
    if (bookDoc) {
      await recordDailyReadingCalendarActivity({
        userId: req.user._id,
        book: bookDoc,
        addedSeconds: 0,
        chapterCompletedTitle: bookDoc.chapters?.[chIdx]?.title || `Chapter ${chIdx + 1}`,
        timezone: req.user?.timezone || 'Africa/Lagos',
      }).catch(() => {});
    }
    res.status(201).json({ success: true, data: result });
  } catch (err) {
    next(err);
  }
});

router.post('/books/:id/chapters/:chapterIndex/deeper', async (req, res, next) => {
  try {
    const chIdx = Number(req.params.chapterIndex) || 0;
    const mode = req.body?.mode === 'explain_differently' ? 'explain_differently' : 'go_deeper';
    const result = await generateDeeperChapterExplanation({
      userId: req.user._id,
      bookId: req.params.id,
      chapterIndex: chIdx,
      mode,
    });
    if (!result) return res.status(404).json({ success: false, message: 'Chapter study not found.' });
    res.json({ success: true, data: result });
  } catch (err) {
    next(err);
  }
});

router.patch('/studies/:studyId/commitment', async (req, res, next) => {
  try {
    const commitment = String(req.body?.userCommitment || '').trim().slice(0, 600);
    const study = await ReadingChapterStudy.findOneAndUpdate(
      { _id: req.params.studyId, userId: req.user._id },
      { $set: { userCommitment: commitment } },
      { new: true }
    ).lean();
    if (!study) return res.status(404).json({ success: false, message: 'Study not found.' });
    res.json({ success: true, data: study });
  } catch (err) {
    next(err);
  }
});

router.post('/books/:id/chapters/:chapterIndex/grade', async (req, res, next) => {
  try {
    const result = await gradeChapterQuiz({
      userId: req.user._id,
      bookId: req.params.id,
      chapterIndex: Number(req.params.chapterIndex) || 0,
      answers: req.body?.answers || {},
    });
    if (!result) return res.status(404).json({ success: false, message: 'Chapter study not found.' });
    res.json({ success: true, data: result });
  } catch (err) {
    next(err);
  }
});

router.patch('/studies/:studyId/exercises/:exerciseId', async (req, res, next) => {
  try {
    const study = await ReadingChapterStudy.findOne({ _id: req.params.studyId, userId: req.user._id });
    if (!study) return res.status(404).json({ success: false, message: 'Study not found.' });
    const ex = study.exercises.find((e) => e.id === req.params.exerciseId);
    if (!ex) return res.status(404).json({ success: false, message: 'Exercise not found.' });

    if (typeof req.body?.done === 'boolean') ex.done = req.body.done;

    // Optional 1-tap send exercise to Calendar
    if (req.body?.sendToCalendar) {
      const dateStr = req.body.date || new Date().toISOString().slice(0, 10);
      const evt = await TrackCalendarEvent.create({
        userId: req.user._id,
        title: `[Reading] ${ex.title}`,
        description: ex.action,
        date: dateStr,
        source: 'reading_exercise',
        status: 'scheduled',
      }).catch(() => null);
      if (evt) ex.calendarEventId = String(evt._id);
    }

    await study.save();
    res.json({ success: true, data: study.toObject() });
  } catch (err) {
    next(err);
  }
});

router.delete('/books/:id', async (req, res, next) => {
  try {
    const book = await ReadingBook.findOneAndDelete({ _id: req.params.id, userId: req.user._id });
    if (!book) return res.status(404).json({ success: false, message: 'Book not found.' });
    await ReadingChapterStudy.deleteMany({ userId: req.user._id, bookId: book._id });
    const fullPath = await getPrivateBookPath(req.user._id, book.storageKey);
    await fs.unlink(fullPath).catch(() => {});
    if (book.coverKey) {
      const coverPath = await getPrivateBookPath(req.user._id, book.coverKey);
      await fs.unlink(coverPath).catch(() => {});
    }
    await deleteParsedChaptersCache(req.user._id, book._id);
    res.json({ success: true, data: { deleted: true } });
  } catch (err) {
    next(err);
  }
});

export default router;

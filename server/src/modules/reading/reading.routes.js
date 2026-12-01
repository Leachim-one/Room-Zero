import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { Router } from 'express';
import multer from 'multer';
import { requireAuth } from '../../middleware/auth.middleware.js';
import { requireModule } from '../navigation/requireModule.middleware.js';
import { validateUploadBuffer } from '../security/uploadValidator.js';
import { ReadingBook } from './ReadingBook.model.js';
import { ReadingChapterStudy } from './ReadingChapterStudy.model.js';
import { extractBookChapters } from './bookTextExtractor.js';
import {
  PRIVATE_BOOKS_ROOT,
  getPrivateBookPath,
  getOrCreateReadingSettings,
  updateReadingStreak,
  completeChapterAndGenerateStudy,
  gradeChapterQuiz,
  loadChapterTextForBook,
} from './readingStudy.service.js';
import { TrackCalendarEvent } from '../conquest/TrackCalendarEvent.model.js';

const router = Router();
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 25 * 1024 * 1024 },
});

const COVER_ACCENTS = ['#6366f1', '#0ea5e9', '#10b981', '#d97706', '#e11d48', '#8b5cf6'];

router.use(requireAuth, requireModule('library'));

router.get('/overview', async (req, res, next) => {
  try {
    const [books, settings] = await Promise.all([
      ReadingBook.find({ userId: req.user._id }).sort({ lastOpenedAt: -1, updatedAt: -1 }).lean(),
      getOrCreateReadingSettings(req.user._id),
    ]);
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

router.patch('/settings', async (req, res, next) => {
  try {
    const settings = await getOrCreateReadingSettings(req.user._id);
    const { allowAiReadBookText, sendTelegramMoral, fontSizePx, lineHeight, readerTheme } = req.body || {};
    if (typeof allowAiReadBookText === 'boolean') settings.allowAiReadBookText = allowAiReadBookText;
    if (typeof sendTelegramMoral === 'boolean') settings.sendTelegramMoral = sendTelegramMoral;
    if (fontSizePx !== undefined) settings.fontSizePx = Math.max(13, Math.min(26, Number(fontSizePx) || 17));
    if (lineHeight !== undefined) settings.lineHeight = Math.max(1.3, Math.min(2.2, Number(lineHeight) || 1.7));
    if (['paper', 'sepia', 'night'].includes(readerTheme)) settings.readerTheme = readerTheme;
    await settings.save();
    res.json({ success: true, data: settings.toObject() });
  } catch (err) {
    next(err);
  }
});

router.post('/books/upload', upload.single('book'), async (req, res, next) => {
  try {
    if (!req.file) {
      return res.status(400).json({ success: false, message: 'Book file (.epub, .pdf, or .txt) is required.' });
    }
    const check = validateUploadBuffer({
      buffer: req.file.buffer,
      filename: req.file.originalname,
      mimeType: req.file.mimetype,
      profile: 'book',
    });
    if (!check.valid) {
      return res.status(400).json({ success: false, message: check.reason });
    }

    const format = check.ext.replace('.', '');
    const title = String(req.body?.title || path.basename(check.safeName, check.ext).replace(/[_-]+/g, ' ')).trim().slice(0, 240);
    const author = String(req.body?.author || 'Unknown Author').trim().slice(0, 160);

    const storageKey = `${Date.now()}_${crypto.randomBytes(6).toString('hex')}${check.ext}`;
    const fullPath = await getPrivateBookPath(req.user._id, storageKey);
    await fs.mkdir(path.dirname(fullPath), { recursive: true });
    await fs.writeFile(fullPath, req.file.buffer);

    const chapters = extractBookChapters({ buffer: req.file.buffer, format, title }).map((c) => ({
      index: c.index,
      title: c.title,
      wordCount: c.wordCount,
      textPreview: c.textPreview,
      completedAt: null,
    }));

    const accent = COVER_ACCENTS[Math.floor(Math.random() * COVER_ACCENTS.length)];
    const doc = await ReadingBook.create({
      userId: req.user._id,
      title: title || 'Untitled Book',
      author,
      format,
      originalFilename: check.safeName,
      storageKey,
      sizeBytes: check.sizeBytes,
      coverAccent: accent,
      status: 'reading',
      totalPages: Math.max(1, chapters.length),
      chapters,
      lastOpenedAt: new Date(),
    });

    res.status(201).json({ success: true, data: doc.toObject() });
  } catch (err) {
    next(err);
  }
});

/**
 * Optional dev local BOOKS_DIR watch-folder scan (only when BOOKS_DIR env var is explicitly set).
 */
router.post('/books/scan-folder', async (req, res, next) => {
  try {
    const dir = process.env.BOOKS_DIR?.trim();
    if (!dir) {
      return res.status(400).json({
        success: false,
        message: 'BOOKS_DIR is not configured on the server. Upload files directly or use Open Local File.',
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
      const title = path.basename(ent.name, ext).replace(/[_-]+/g, ' ');
      const storageKey = `${Date.now()}_${crypto.randomBytes(6).toString('hex')}${ext}`;
      const dest = await getPrivateBookPath(req.user._id, storageKey);
      await fs.mkdir(path.dirname(dest), { recursive: true });
      await fs.writeFile(dest, buf);

      const chapters = extractBookChapters({ buffer: buf, format, title }).map((c) => ({
        index: c.index,
        title: c.title,
        wordCount: c.wordCount,
        textPreview: c.textPreview,
      }));
      const created = await ReadingBook.create({
        userId: req.user._id,
        title,
        author: 'Local Folder',
        format,
        originalFilename: ent.name,
        storageKey,
        sizeBytes: check.sizeBytes,
        coverAccent: COVER_ACCENTS[imported.length % COVER_ACCENTS.length],
        chapters,
        totalPages: Math.max(1, chapters.length),
      });
      imported.push(created.toObject());
    }
    res.json({ success: true, data: { importedCount: imported.length, imported } });
  } catch (err) {
    next(err);
  }
});

router.get('/books/:id', async (req, res, next) => {
  try {
    const book = await ReadingBook.findOne({ _id: req.params.id, userId: req.user._id }).lean();
    if (!book) return res.status(404).json({ success: false, message: 'Book not found.' });
    const studies = await ReadingChapterStudy.find({ userId: req.user._id, bookId: book._id })
      .sort({ chapterIndex: 1 })
      .lean();
    res.json({ success: true, data: { book, studies } });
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

router.patch('/books/:id/position', async (req, res, next) => {
  try {
    const book = await ReadingBook.findOne({ _id: req.params.id, userId: req.user._id });
    if (!book) return res.status(404).json({ success: false, message: 'Book not found.' });

    const { positionLocation, currentChapterIndex, currentPage, totalPages, progressPct, addedSeconds, status } = req.body || {};
    if (positionLocation !== undefined) book.positionLocation = String(positionLocation).slice(0, 500);
    if (currentChapterIndex !== undefined) book.currentChapterIndex = Math.max(0, Number(currentChapterIndex) || 0);
    if (currentPage !== undefined) book.currentPage = Math.max(1, Number(currentPage) || 1);
    if (totalPages !== undefined) book.totalPages = Math.max(1, Number(totalPages) || 1);
    if (progressPct !== undefined) book.progressPct = Math.max(0, Math.min(100, Number(progressPct) || 0));
    if (['to_read', 'reading', 'done'].includes(status)) book.status = status;
    else if (book.status === 'to_read') book.status = 'reading';

    const sec = Math.max(0, Math.min(7200, Number(addedSeconds) || 0));
    if (sec > 0) {
      book.totalReadSec = (book.totalReadSec || 0) + sec;
      await updateReadingStreak(req.user._id, sec);
    }
    book.lastOpenedAt = new Date();
    await book.save();
    res.json({ success: true, data: book.toObject() });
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
    const result = await completeChapterAndGenerateStudy({
      userId: req.user._id,
      bookId: req.params.id,
      chapterIndex: Number(req.params.chapterIndex) || 0,
      suppliedChapterText: req.body?.chapterText || '',
      forceRegenerate: Boolean(req.body?.forceRegenerate),
    });
    if (!result) return res.status(404).json({ success: false, message: 'Book not found.' });
    res.status(201).json({ success: true, data: result });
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
    res.json({ success: true, data: { deleted: true } });
  } catch (err) {
    next(err);
  }
});

export default router;

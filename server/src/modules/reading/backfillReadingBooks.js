import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import mongoose from 'mongoose';
import { connectDB } from '../../config/db.js';
import { ReadingBook } from './ReadingBook.model.js';
import { getPrivateBookPath, writeParsedChaptersCache } from './readingStudy.service.js';
import { extractBookChapters } from './bookTextExtractor.js';
import {
  extractBookMetadataAndCover,
  detectImageMime,
  normalizeAuthorName,
} from './bookMetadataExtractor.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const REPO_ROOT = path.resolve(__dirname, '../../../..');

/**
 * Renders page 1 of a PDF buffer + reads pdf.js metadata using a local HTTP helper
 * and headless Chromium so PDFs get real stored JPEG covers without adding server native canvas deps.
 */
async function renderPdfCoverAndMetaViaBrowser(pdfBuffer) {
  const { chromium } = await import('playwright');
  const pdfjsDir = path.join(REPO_ROOT, 'client', 'node_modules', 'pdfjs-dist', 'build');

  const srv = http.createServer(async (req, res) => {
    try {
      const urlPath = decodeURIComponent((req.url || '/').split('?')[0]);
      if (urlPath === '/') {
        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
        res.end(`<!doctype html><html><body><script type="module">
          import * as pdfjsLib from '/pdfjs/pdf.mjs';
          pdfjsLib.GlobalWorkerOptions.workerSrc = '/pdfjs/pdf.worker.min.mjs';
          window.renderFirstPage = async () => {
            const resp = await fetch('/book.pdf');
            const data = await resp.arrayBuffer();
            const doc = await pdfjsLib.getDocument({ data }).promise;
            const meta = await doc.getMetadata().catch(() => null);
            const author = meta?.info?.Author || '';
            const title = meta?.info?.Title || '';
            const page = await doc.getPage(1);
            const baseVp = page.getViewport({ scale: 1 });
            const scale = Math.min(2.0, 440 / Math.max(1, baseVp.width));
            const vp = page.getViewport({ scale });
            const canvas = document.createElement('canvas');
            canvas.width = Math.round(vp.width);
            canvas.height = Math.round(vp.height);
            await page.render({ canvasContext: canvas.getContext('2d'), viewport: vp }).promise;
            const dataUrl = canvas.toDataURL('image/jpeg', 0.85);
            return { dataUrl, author, title, numPages: doc.numPages };
          };
        </script></body></html>`);
        return;
      }
      if (urlPath === '/book.pdf') {
        res.writeHead(200, { 'Content-Type': 'application/pdf' });
        res.end(pdfBuffer);
        return;
      }
      if (urlPath.startsWith('/pdfjs/')) {
        const rel = path.basename(urlPath);
        const fileBuf = await fs.readFile(path.join(pdfjsDir, rel));
        res.writeHead(200, { 'Content-Type': 'application/javascript; charset=utf-8' });
        res.end(fileBuf);
        return;
      }
      res.writeHead(404).end();
    } catch {
      res.writeHead(500).end();
    }
  });

  await new Promise((resolve) => srv.listen(0, '127.0.0.1', resolve));
  const port = srv.address().port;
  const browser = await chromium.launch({ headless: true });

  try {
    const page = await browser.newPage();
    await page.goto(`http://127.0.0.1:${port}/`, { waitUntil: 'load', timeout: 20000 });
    await page.waitForFunction(() => typeof window.renderFirstPage === 'function', { timeout: 10000 });
    const res = await page.evaluate(() => window.renderFirstPage());
    const b64 = String(res?.dataUrl || '').split(',')[1] || '';
    const coverBuffer = b64 ? Buffer.from(b64, 'base64') : null;
    return {
      coverBuffer,
      author: normalizeAuthorName(res?.author || ''),
      title: String(res?.title || '').trim(),
      numPages: Number(res?.numPages || 0),
    };
  } finally {
    await browser.close();
    await new Promise((resolve) => srv.close(resolve));
  }
}

/**
 * Compresses an oversized cover image buffer (>120 KB) to <=360px JPEG q=0.80 via headless Chromium canvas.
 */
async function compressCoverViaBrowser(coverBuf, mime = 'image/jpeg') {
  const { chromium } = await import('playwright');
  const b64In = coverBuf.toString('base64');
  const dataUrlIn = `data:${mime};base64,${b64In}`;
  const browser = await chromium.launch({ headless: true });
  try {
    const page = await browser.newPage();
    const outUrl = await page.evaluate(async (src) => {
      const img = new Image();
      img.src = src;
      await img.decode();
      const targetW = Math.min(360, img.naturalWidth || 360);
      const scale = targetW / Math.max(1, img.naturalWidth || targetW);
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round((img.naturalWidth || 360) * scale));
      canvas.height = Math.max(1, Math.round((img.naturalHeight || 540) * scale));
      const ctx = canvas.getContext('2d');
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      return canvas.toDataURL('image/jpeg', 0.8);
    }, dataUrlIn);
    const b64Out = String(outUrl || '').split(',')[1] || '';
    return b64Out ? Buffer.from(b64Out, 'base64') : null;
  } finally {
    await browser.close();
  }
}

export async function runReadingBackfill({ dryRun = false } = {}) {
  const books = await ReadingBook.find({});
  const report = [];

  for (const book of books) {
    const changes = {};
    let fileBuf = null;
    try {
      const fullPath = await getPrivateBookPath(book.userId, book.storageKey);
      fileBuf = await fs.readFile(fullPath);
    } catch {
      fileBuf = null;
    }

    const hasDirtyAuthor = !book.author || /\[[^\]]*\]|unknown author|local folder/i.test(book.author) || /,/.test(book.author);
    let pdfRendered = null;

    if (book.format === 'pdf' && fileBuf && (!book.coverKey || hasDirtyAuthor)) {
      try {
        pdfRendered = await renderPdfCoverAndMetaViaBrowser(fileBuf);
      } catch (err) {
        console.warn(`[Backfill PDF warning] ${book._id}:`, err?.message);
      }
    }

    if (fileBuf) {
      const normalizedExistingAuthor = normalizeAuthorName(book.author);
      const meta = await extractBookMetadataAndCover({
        buffer: fileBuf,
        format: book.format,
        filename: book.originalFilename || book.title,
        suppliedTitle: book.title,
        suppliedAuthor: hasDirtyAuthor
          ? pdfRendered?.author || normalizedExistingAuthor || ''
          : book.author,
        allowOnlineLookup: true,
      });

      const resolvedAuthor = normalizedExistingAuthor || meta.author;
      if (hasDirtyAuthor && resolvedAuthor && resolvedAuthor !== 'Unknown Author' && resolvedAuthor !== book.author) {
        changes.author = resolvedAuthor;
        book.author = resolvedAuthor;
      }

      // Populate pre-parsed chapters & OPF spine hrefs once for fast on-demand chapter loading & EPUB TOC parity
      const extracted = extractBookChapters({ buffer: fileBuf, format: book.format, title: book.title });
      if (!dryRun) {
        await writeParsedChaptersCache(book.userId, book._id, extracted);
      }
      if (book.format === 'epub' && extracted.some((c) => c.href)) {
        const prevCompleted = new Map((book.chapters || []).map((c) => [c.index, c.completedAt || null]));
        const missingHrefs = !(book.chapters || []).some((c) => c.href);
        if (missingHrefs) {
          book.chapters = extracted.map((c) => ({
            index: c.index,
            title: c.title,
            href: c.href || '',
            wordCount: c.wordCount,
            textPreview: c.textPreview,
            completedAt: prevCompleted.get(c.index) || null,
          }));
          changes.chaptersUpdated = book.chapters.length;
        }
      }

      const candidateCover = meta.coverBuffer || pdfRendered?.coverBuffer || null;
      if (!book.coverKey && candidateCover) {
        const imgMeta = detectImageMime(candidateCover);
        if (imgMeta) {
          let finalBuf = candidateCover;
          let finalExt = imgMeta.ext;
          let finalMime = imgMeta.mime;
          if (finalBuf.length > 120 * 1024) {
            try {
              const shrunk = await compressCoverViaBrowser(finalBuf, imgMeta.mime);
              if (shrunk && shrunk.length < finalBuf.length) {
                finalBuf = shrunk;
                finalExt = '.jpg';
                finalMime = 'image/jpeg';
              }
            } catch {}
          }
          const coverKey = `cover_${Date.now()}_${crypto.randomBytes(6).toString('hex')}${finalExt}`;
          if (!dryRun) {
            const coverPath = await getPrivateBookPath(book.userId, coverKey);
            await fs.mkdir(path.dirname(coverPath), { recursive: true });
            await fs.writeFile(coverPath, finalBuf);
          }
          book.coverKey = coverKey;
          book.coverMime = finalMime;
          changes.coverKey = coverKey;
          changes.coverMime = finalMime;
        }
      } else if (book.coverKey) {
        try {
          const oldCoverPath = await getPrivateBookPath(book.userId, book.coverKey);
          const curCovBuf = await fs.readFile(oldCoverPath);
          if (curCovBuf.length > 120 * 1024) {
            const shrunk = await compressCoverViaBrowser(curCovBuf, book.coverMime || 'image/jpeg');
            if (shrunk && shrunk.length < curCovBuf.length) {
              const newKey = `cover_${Date.now()}_${crypto.randomBytes(6).toString('hex')}.jpg`;
              if (!dryRun) {
                const newPath = await getPrivateBookPath(book.userId, newKey);
                await fs.writeFile(newPath, shrunk);
                await fs.unlink(oldCoverPath).catch(() => {});
              }
              book.coverKey = newKey;
              book.coverMime = 'image/jpeg';
              changes.coverCompressed = `${curCovBuf.length} -> ${shrunk.length}`;
            }
          }
        } catch {}
      }

      if (pdfRendered?.numPages > 0 && book.totalPages !== pdfRendered.numPages) {
        book.totalPages = pdfRendered.numPages;
        changes.totalPages = pdfRendered.numPages;
      }
    }

    if (book.format === 'pdf' && book.totalPages > 1 && book.currentPage > 1) {
      const calcPct = Math.min(100, Math.round((book.currentPage / book.totalPages) * 100));
      if (calcPct > (book.progressPct || 0)) {
        book.progressPct = calcPct;
        changes.progressPct = calcPct;
      }
    }

    if (Object.keys(changes).length > 0 && !dryRun) {
      await book.save();
    }

    report.push({
      id: String(book._id),
      title: book.title,
      author: book.author,
      format: book.format,
      hasCover: Boolean(book.coverKey),
      progressPct: book.progressPct,
      changes,
    });
  }

  return report;
}

if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(__filename)) {
  const dryRun = process.argv.includes('--dry-run');
  await connectDB();
  try {
    const out = await runReadingBackfill({ dryRun });
    console.log(JSON.stringify({ dryRun, processed: out.length, books: out }, null, 2));
  } finally {
    await mongoose.disconnect();
  }
}

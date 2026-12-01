import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import mongoose from 'mongoose';
import { connectDB } from '../../config/db.js';
import { ReadingBook } from './ReadingBook.model.js';
import { getPrivateBookPath } from './readingStudy.service.js';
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

    const needsAuthor = !book.author || book.author === 'Unknown Author' || book.author === 'Local Folder';
    let pdfRendered = null;

    if (book.format === 'pdf' && fileBuf && (!book.coverKey || needsAuthor)) {
      try {
        pdfRendered = await renderPdfCoverAndMetaViaBrowser(fileBuf);
      } catch (err) {
        console.warn(`[Backfill PDF warning] ${book._id}:`, err?.message);
      }
    }

    if (fileBuf) {
      const meta = await extractBookMetadataAndCover({
        buffer: fileBuf,
        format: book.format,
        filename: book.originalFilename || book.title,
        suppliedTitle: book.title,
        suppliedAuthor: needsAuthor ? pdfRendered?.author || '' : book.author,
        allowOnlineLookup: true,
      });

      if (needsAuthor && meta.author && meta.author !== 'Unknown Author') {
        changes.author = meta.author;
        book.author = meta.author;
      }

      const candidateCover = meta.coverBuffer || pdfRendered?.coverBuffer || null;
      if (!book.coverKey && candidateCover) {
        const imgMeta = detectImageMime(candidateCover);
        if (imgMeta) {
          const coverKey = `cover_${Date.now()}_${crypto.randomBytes(6).toString('hex')}${imgMeta.ext}`;
          if (!dryRun) {
            const coverPath = await getPrivateBookPath(book.userId, coverKey);
            await fs.mkdir(path.dirname(coverPath), { recursive: true });
            await fs.writeFile(coverPath, candidateCover);
          }
          book.coverKey = coverKey;
          book.coverMime = imgMeta.mime;
          changes.coverKey = coverKey;
          changes.coverMime = imgMeta.mime;
        }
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

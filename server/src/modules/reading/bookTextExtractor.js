import * as cheerio from 'cheerio';
import { parseZipCentralDirectory, readZipEntry } from './bookMetadataExtractor.js';

/**
 * Splits plain text into chapters using "Chapter N" headings or ~2,200-word sections.
 */
export function extractChaptersFromTxt(rawText, fallbackTitle = 'Book') {
  const clean = String(rawText || '').replace(/\r\n/g, '\n').trim();
  if (!clean) {
    return [{ index: 0, title: `${fallbackTitle} — Chapter 1`, text: '', wordCount: 0, textPreview: '' }];
  }

  const chapterRegex = /(?:^|\n)(chapter\s+(?:\d+|[ivxlcdm]+|one|two|three|four|five|six|seven|eight|nine|ten)[^\n]*)/gi;
  const matches = [...clean.matchAll(chapterRegex)];

  if (matches.length >= 2) {
    const chapters = [];
    for (let i = 0; i < matches.length; i += 1) {
      const start = matches[i].index;
      const end = i + 1 < matches.length ? matches[i + 1].index : clean.length;
      const heading = matches[i][1].trim().slice(0, 120);
      const body = clean.slice(start, end).trim();
      const words = body.split(/\s+/).filter(Boolean).length;
      chapters.push({
        index: i,
        title: heading || `Chapter ${i + 1}`,
        text: body,
        wordCount: words,
        textPreview: body.slice(0, 260),
      });
    }
    return chapters;
  }

  // Fallback: chunk into ~2,200-word sections
  const words = clean.split(/\s+/).filter(Boolean);
  const chunkSize = 2200;
  const chapters = [];
  for (let i = 0; i < words.length; i += chunkSize) {
    const slice = words.slice(i, i + chunkSize).join(' ');
    const idx = Math.floor(i / chunkSize);
    chapters.push({
      index: idx,
      title: `Section ${idx + 1}`,
      text: slice,
      wordCount: Math.min(chunkSize, words.length - i),
      textPreview: slice.slice(0, 260),
    });
  }
  return chapters.length ? chapters : [{ index: 0, title: 'Chapter 1', text: clean, wordCount: words.length, textPreview: clean.slice(0, 260) }];
}

/**
 * ZIP Central Directory reader for EPUB XHTML chapter text extraction.
 */
export function extractChaptersFromEpubBuffer(buffer, fallbackTitle = 'EPUB Book') {
  const entries = [];
  const zipEntries = parseZipCentralDirectory(buffer);
  for (const zipEntry of zipEntries) {
    if (!/\.(xhtml|html|htm)$/i.test(zipEntry.name) || /nav|toc|cover/i.test(zipEntry.name)) {
      continue;
    }
    try {
      const raw = readZipEntry(buffer, zipEntry);
      if (!raw) continue;
      const $ = cheerio.load(raw.toString('utf8'));
      const title = ($('h1,h2,title').first().text() || '').trim().slice(0, 120);
      const text = $('body').text().replace(/\s+/g, ' ').trim();
      if (text.length >= 60) {
        entries.push({ name: zipEntry.name, title, text });
      }
    } catch {
      // Skip malformed/encrypted zip entries safely
    }
  }

  if (entries.length === 0) {
    return [
      {
        index: 0,
        title: `${fallbackTitle} — Chapter 1`,
        text: '',
        wordCount: 0,
        textPreview: 'Rendered interactively in browser EPUB reader.',
      },
    ];
  }

  return entries.slice(0, 120).map((e, idx) => ({
    index: idx,
    title: e.title || `Chapter ${idx + 1}`,
    text: e.text,
    wordCount: e.text.split(/\s+/).filter(Boolean).length,
    textPreview: e.text.slice(0, 260),
  }));
}

/**
 * Extract chapters metadata from uploaded buffer.
 * PDFs are rendered & text-extracted accurately client-side via pdfjs-dist; server extracts basic sections as fallback.
 */
export function extractBookChapters({ buffer, format, title }) {
  if (format === 'txt') {
    return extractChaptersFromTxt(buffer.toString('utf8'), title);
  }
  if (format === 'epub') {
    return extractChaptersFromEpubBuffer(buffer, title);
  }
  // PDF: count /Type /Page markers for honest initial page count estimate; client pdfjs-dist provides exact pages & chapter text
  const rawLatin = buffer.toString('latin1');
  const pageMatches = rawLatin.match(/\/Type\s*\/Page\b/g);
  const estPages = Math.max(1, pageMatches ? pageMatches.length : 1);
  const sectionCount = Math.max(1, Math.min(40, Math.ceil(estPages / 12)));
  return Array.from({ length: sectionCount }, (_, idx) => ({
    index: idx,
    title: `Part ${idx + 1} (Pages ${idx * 12 + 1}–${Math.min(estPages, (idx + 1) * 12)})`,
    text: '',
    wordCount: 0,
    textPreview: 'PDF pages rendered via pdf.js; chapter text passed on completion when AI reading is allowed.',
  }));
}

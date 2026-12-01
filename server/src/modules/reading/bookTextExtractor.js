import path from 'node:path';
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
 * Parses OPF manifest + spine in true reading order, preserving hrefs and TOC labels.
 */
export function extractChaptersFromEpubBuffer(buffer, fallbackTitle = 'EPUB Book') {
  const entries = [];
  const zipEntries = parseZipCentralDirectory(buffer);
  const findEntryCI = (target) => {
    const clean = String(target || '').replace(/^\/+/, '');
    const lower = clean.toLowerCase();
    return zipEntries.find((e) => e.name.toLowerCase() === lower) || null;
  };

  let opfPath = '';
  const containerEntry = findEntryCI('META-INF/container.xml');
  if (containerEntry) {
    try {
      const xml = readZipEntry(buffer, containerEntry)?.toString('utf8') || '';
      const $c = cheerio.load(xml, { xmlMode: true });
      opfPath = $c('rootfile').first().attr('full-path') || '';
    } catch {}
  }

  const opfEntry =
    (opfPath ? findEntryCI(opfPath) : null) || zipEntries.find((e) => /\.opf$/i.test(e.name)) || null;
  const opfDir = opfEntry ? path.posix.dirname(opfEntry.name) : '';
  const resolveOpfRel = (href) => {
    if (!href) return '';
    const decoded = decodeURIComponent(String(href).split('#')[0]);
    if (!opfDir || opfDir === '.') return path.posix.normalize(decoded);
    return path.posix.normalize(path.posix.join(opfDir, decoded));
  };

  if (opfEntry) {
    try {
      const opfXml = readZipEntry(buffer, opfEntry)?.toString('utf8') || '';
      const $ = cheerio.load(opfXml, { xmlMode: true });
      const manifestById = new Map();
      let ncxHref = '';
      let navHref = '';

      $('manifest item').each((_, el) => {
        const id = $(el).attr('id');
        const href = $(el).attr('href') || '';
        const mediaType = $(el).attr('media-type') || '';
        const props = $(el).attr('properties') || '';
        if (id && href) {
          manifestById.set(id, { id, href, resolved: resolveOpfRel(href), mediaType, props });
        }
        if (/ncx/i.test(mediaType) && href) ncxHref = resolveOpfRel(href);
        if (/\bnav\b/i.test(props) && href) navHref = resolveOpfRel(href);
      });

      const tocLabelByPath = new Map();
      if (navHref) {
        const navEntry = findEntryCI(navHref);
        const navRaw = navEntry ? readZipEntry(buffer, navEntry)?.toString('utf8') : '';
        if (navRaw) {
          const $nav = cheerio.load(navRaw);
          const navDir = path.posix.dirname(navHref);
          $nav('nav a[href]').each((_, a) => {
            const href = $nav(a).attr('href') || '';
            const label = $nav(a).text().replace(/\s+/g, ' ').trim();
            if (!href || !label) return;
            const rel = path.posix.normalize(path.posix.join(navDir === '.' ? '' : navDir, decodeURIComponent(href.split('#')[0])));
            if (!tocLabelByPath.has(rel.toLowerCase())) tocLabelByPath.set(rel.toLowerCase(), label.slice(0, 120));
          });
        }
      }
      if (ncxHref) {
        const ncxEntry = findEntryCI(ncxHref);
        const ncxRaw = ncxEntry ? readZipEntry(buffer, ncxEntry)?.toString('utf8') : '';
        if (ncxRaw) {
          const $ncx = cheerio.load(ncxRaw, { xmlMode: true });
          const ncxDir = path.posix.dirname(ncxHref);
          $ncx('navPoint').each((_, np) => {
            const label = $ncx(np).find('> navLabel > text').first().text().replace(/\s+/g, ' ').trim();
            const src = $ncx(np).find('> content').first().attr('src') || '';
            if (!src || !label) return;
            const rel = path.posix.normalize(path.posix.join(ncxDir === '.' ? '' : ncxDir, decodeURIComponent(src.split('#')[0])));
            if (!tocLabelByPath.has(rel.toLowerCase())) tocLabelByPath.set(rel.toLowerCase(), label.slice(0, 120));
          });
        }
      }

      const spineRefs = $('spine itemref').toArray().map((el) => $(el).attr('idref')).filter(Boolean);
      for (const idref of spineRefs) {
        const item = manifestById.get(idref);
        if (!item) continue;
        if (!/html|xml/i.test(item.mediaType) && !/\.(xhtml|html|htm)$/i.test(item.href)) continue;
        if (/\bnav\b/i.test(item.props)) continue;
        const zipEntry = findEntryCI(item.resolved);
        if (!zipEntry) continue;
        try {
          const raw = readZipEntry(buffer, zipEntry);
          if (!raw) continue;
          const $doc = cheerio.load(raw.toString('utf8'));
          const tocTitle = tocLabelByPath.get(item.resolved.toLowerCase()) || '';
          const headingTitle = ($doc('h1,h2,h3,title').first().text() || '').replace(/\s+/g, ' ').trim().slice(0, 120);
          const text = $doc('body').text().replace(/\s+/g, ' ').trim();
          const title = tocTitle || (/cover|untitled/i.test(headingTitle) ? '' : headingTitle);
          if (text.length >= 25 || tocTitle) {
            entries.push({
              name: item.resolved,
              href: item.href,
              title,
              text,
            });
          }
        } catch {}
      }
    } catch {}
  }

  if (entries.length === 0) {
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
          entries.push({ name: zipEntry.name, href: zipEntry.name, title, text });
        }
      } catch {}
    }
  }

  if (entries.length === 0) {
    return [
      {
        index: 0,
        title: `${fallbackTitle} — Chapter 1`,
        href: '',
        text: '',
        wordCount: 0,
        textPreview: 'Rendered interactively in browser EPUB reader.',
      },
    ];
  }

  return entries.slice(0, 200).map((e, idx) => ({
    index: idx,
    title: e.title || `Chapter ${idx + 1}`,
    href: e.href || e.name || '',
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

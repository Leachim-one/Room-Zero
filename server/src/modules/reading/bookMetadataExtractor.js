import path from 'node:path';
import zlib from 'node:zlib';
import * as cheerio from 'cheerio';

const PLACEHOLDER_AUTHORS = new Set([
  '',
  'unknown',
  'unknown author',
  'n/a',
  'na',
  'none',
  'anonymous',
  'admin',
  'user',
  'calibre',
  'local folder',
]);

/**
 * Inspects image magic bytes and returns safe MIME + extension, or null if invalid.
 */
export function detectImageMime(buffer) {
  if (!Buffer.isBuffer(buffer) || buffer.length < 12) return null;
  // JPEG: FF D8 FF
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return { mime: 'image/jpeg', ext: '.jpg' };
  }
  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47
  ) {
    return { mime: 'image/png', ext: '.png' };
  }
  // WebP: RIFF....WEBP
  if (
    buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buffer.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    return { mime: 'image/webp', ext: '.webp' };
  }
  // GIF: GIF8
  if (buffer.subarray(0, 4).toString('ascii') === 'GIF8') {
    return { mime: 'image/gif', ext: '.gif' };
  }
  return null;
}

/**
 * Normalizes extracted author strings, flipping "Last, First" into "First Last"
 * and rejecting known placeholders.
 */
export function normalizeAuthorName(raw = '') {
  let clean = String(raw || '')
    .replace(/[\r\n\t]+/g, ' ')
    .replace(/\s*\[[^\]]*\]\s*/g, ' ')
    .replace(/^by\s+/i, '')
    .replace(/[,;\s]+$/, '')
    .replace(/\s+/g, ' ')
    .trim();

  if (!clean || clean.length < 2) return '';
  if (PLACEHOLDER_AUTHORS.has(clean.toLowerCase())) return '';
  if (/^calibre\b/i.test(clean)) return '';

  // Flip "Hay, Louise L." -> "Louise L. Hay" (avoid flipping "Acme, Inc." or "A, B, C")
  const commaParts = clean.split(',').map((s) => s.trim()).filter(Boolean);
  if (
    commaParts.length === 2 &&
    commaParts[0].split(/\s+/).length <= 2 &&
    commaParts[1].split(/\s+/).length <= 3 &&
    !/\b(inc|llc|ltd|corp|press|books|publishing)\b/i.test(commaParts[1])
  ) {
    clean = `${commaParts[1]} ${commaParts[0]}`.replace(/\s+/g, ' ').trim();
  }

  return clean.slice(0, 160);
}

/**
 * Attempts to extract author from filename patterns like
 * "Atomic_Habits_..._by_James_Clear.epub" or "James Clear - Atomic Habits.pdf".
 */
export function extractAuthorFromFilename(filename = '') {
  const base = path
    .basename(String(filename || ''), path.extname(String(filename || '')))
    .replace(/[_]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!base) return '';

  const byMatch = base.match(/\bby\s+([A-Za-z][A-Za-z.\s'-]{1,70})$/i);
  if (byMatch) {
    const candidate = normalizeAuthorName(byMatch[1]);
    if (candidate && candidate.split(/\s+/).length <= 5) {
      return candidate;
    }
  }
  return '';
}

/**
 * Cleans up a filename-derived title by removing raw underscores and trailing "by Author".
 */
export function cleanBookTitle(rawTitle = '', detectedAuthor = '') {
  let title = String(rawTitle || '')
    .replace(/[_]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!title) return '';
  if (detectedAuthor) {
    const escaped = detectedAuthor.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    title = title.replace(new RegExp(`\\s+by\\s+${escaped}$`, 'i'), '').trim();
  }
  return title.slice(0, 240);
}

/**
 * Parses ZIP Central Directory so compressed sizes work reliably even when local headers
 * use bit-3 data descriptors (compSize === 0). Falls back to local header scan if needed.
 */
export function parseZipCentralDirectory(buffer) {
  if (!Buffer.isBuffer(buffer) || buffer.length < 30) return [];

  let eocd = -1;
  const minOffset = Math.max(0, buffer.length - 65558);
  for (let i = buffer.length - 22; i >= minOffset; i -= 1) {
    if (buffer.readUInt32LE(i) === 0x06054b50) {
      eocd = i;
      break;
    }
  }

  if (eocd !== -1) {
    const cdSize = buffer.readUInt32LE(eocd + 12);
    const cdOffset = buffer.readUInt32LE(eocd + 16);
    if (cdOffset + cdSize <= buffer.length) {
      const entries = [];
      let pos = cdOffset;
      while (pos < cdOffset + cdSize && pos + 46 <= buffer.length) {
        if (buffer.readUInt32LE(pos) !== 0x02014b50) break;
        const compMethod = buffer.readUInt16LE(pos + 10);
        const compSize = buffer.readUInt32LE(pos + 20);
        const uncompSize = buffer.readUInt32LE(pos + 24);
        const nameLen = buffer.readUInt16LE(pos + 28);
        const extraLen = buffer.readUInt16LE(pos + 30);
        const commentLen = buffer.readUInt16LE(pos + 32);
        const localOffset = buffer.readUInt32LE(pos + 42);
        const name = buffer.subarray(pos + 46, pos + 46 + nameLen).toString('utf8');
        entries.push({ name, compMethod, compSize, uncompSize, localOffset });
        pos += 46 + nameLen + extraLen + commentLen;
      }
      if (entries.length > 0) return entries;
    }
  }

  // Fallback local-file-header scan for minimal synthetic ZIP buffers in tests
  const localEntries = [];
  let offset = 0;
  while (offset + 30 < buffer.length) {
    if (buffer.readUInt32LE(offset) !== 0x04034b50) {
      offset += 1;
      continue;
    }
    const compMethod = buffer.readUInt16LE(offset + 8);
    const compSize = buffer.readUInt32LE(offset + 18);
    const uncompSize = buffer.readUInt32LE(offset + 22);
    const nameLen = buffer.readUInt16LE(offset + 26);
    const extraLen = buffer.readUInt16LE(offset + 28);
    const nameStart = offset + 30;
    const dataStart = nameStart + nameLen + extraLen;
    if (nameStart + nameLen <= buffer.length) {
      const name = buffer.subarray(nameStart, nameStart + nameLen).toString('utf8');
      if (compSize > 0 && dataStart + compSize <= buffer.length) {
        localEntries.push({ name, compMethod, compSize, uncompSize, localOffset: offset });
        offset = dataStart + compSize;
        continue;
      }
    }
    offset += 4;
  }
  return localEntries;
}

/**
 * Inflates or copies one ZIP entry buffer safely.
 */
export function readZipEntry(buffer, entry) {
  if (!entry || entry.localOffset === undefined) return null;
  try {
    const loc = entry.localOffset;
    if (loc + 30 > buffer.length || buffer.readUInt32LE(loc) !== 0x04034b50) return null;
    const nameLen = buffer.readUInt16LE(loc + 26);
    const extraLen = buffer.readUInt16LE(loc + 28);
    const dataStart = loc + 30 + nameLen + extraLen;
    if (dataStart + entry.compSize > buffer.length) return null;
    const raw = buffer.subarray(dataStart, dataStart + entry.compSize);
    if (entry.compMethod === 0) return Buffer.from(raw);
    if (entry.compMethod === 8) return zlib.inflateRawSync(raw);
    return null;
  } catch {
    return null;
  }
}

/**
 * Extracts EPUB OPF title, author (dc:creator), and embedded cover image buffer.
 */
export function extractEpubMetadataAndCover(buffer) {
  const result = { title: '', author: '', coverBuffer: null, coverMime: '', coverExt: '' };
  const entries = parseZipCentralDirectory(buffer);
  if (entries.length === 0) return result;

  const findEntryCI = (targetPath) => {
    const norm = path.posix.normalize(String(targetPath || '').replace(/^\/+/, ''));
    return (
      entries.find((e) => e.name === norm) ||
      entries.find((e) => e.name.toLowerCase() === norm.toLowerCase()) ||
      null
    );
  };

  let opfPath = '';
  const containerEntry = findEntryCI('META-INF/container.xml');
  if (containerEntry) {
    const containerXml = readZipEntry(buffer, containerEntry)?.toString('utf8') || '';
    const $c = cheerio.load(containerXml, { xmlMode: true });
    opfPath = $c('rootfile').first().attr('full-path') || '';
  }

  const opfEntry =
    (opfPath ? findEntryCI(opfPath) : null) || entries.find((e) => /\.opf$/i.test(e.name)) || null;

  const opfDir = opfEntry ? path.posix.dirname(opfEntry.name) : '';
  const resolveOpfRel = (href) => {
    if (!href) return '';
    const decoded = decodeURIComponent(String(href).split('#')[0]);
    if (!opfDir || opfDir === '.') return path.posix.normalize(decoded);
    return path.posix.normalize(path.posix.join(opfDir, decoded));
  };

  let coverCandidateHrefs = [];
  if (opfEntry) {
    const opfXml = readZipEntry(buffer, opfEntry)?.toString('utf8') || '';
    const $ = cheerio.load(opfXml, { xmlMode: true });

    // Metadata title & author
    const rawTitle = $('dc\\:title, title').first().text().trim();
    const rawCreator = $('dc\\:creator, creator').first().text().trim();
    result.title = rawTitle.slice(0, 240);
    result.author = normalizeAuthorName(rawCreator);

    // 1. EPUB3 properties="cover-image"
    const items = $('manifest item').toArray();
    for (const el of items) {
      const props = String($(el).attr('properties') || '');
      const href = $(el).attr('href');
      if (/\bcover-image\b/i.test(props) && href) {
        coverCandidateHrefs.push(resolveOpfRel(href));
      }
    }

    // 2. EPUB2 <meta name="cover" content="<itemId>" />
    const coverMetaId = $('metadata meta[name="cover"]').attr('content');
    if (coverMetaId) {
      const byId = items.find((el) => $(el).attr('id') === coverMetaId);
      const href = byId ? $(byId).attr('href') : '';
      if (href) coverCandidateHrefs.push(resolveOpfRel(href));
    }

    // 3. Manifest image item matching "cover"
    for (const el of items) {
      const id = String($(el).attr('id') || '');
      const href = String($(el).attr('href') || '');
      const mediaType = String($(el).attr('media-type') || '');
      if (/^image\//i.test(mediaType) && /cover/i.test(`${id} ${href}`) && href) {
        coverCandidateHrefs.push(resolveOpfRel(href));
      }
    }
  }

  // 4. Fallback scan of image zip entries named cover
  for (const e of entries) {
    if (/cover/i.test(e.name) && /\.(jpe?g|png|webp|gif)$/i.test(e.name)) {
      coverCandidateHrefs.push(e.name);
    }
  }

  for (const candPath of coverCandidateHrefs) {
    const entry = findEntryCI(candPath);
    if (!entry) continue;
    const imgBuf = readZipEntry(buffer, entry);
    if (!imgBuf || imgBuf.length > 5 * 1024 * 1024) continue;
    const imgMeta = detectImageMime(imgBuf);
    if (imgMeta) {
      result.coverBuffer = imgBuf;
      result.coverMime = imgMeta.mime;
      result.coverExt = imgMeta.ext;
      break;
    }
  }

  return result;
}

function decodePdfStringLiteral(raw = '') {
  return String(raw || '')
    .replace(/\\n/g, ' ')
    .replace(/\\r/g, ' ')
    .replace(/\\t/g, ' ')
    .replace(/\\([()\\])/g, '$1')
    .trim();
}

function decodePdfHexString(hex = '') {
  const clean = String(hex || '').replace(/[^0-9A-Fa-f]/g, '');
  if (clean.length < 4) return '';
  const buf = Buffer.from(clean, 'hex');
  if (buf.length >= 2 && buf[0] === 0xfe && buf[1] === 0xff) {
    let out = '';
    for (let i = 2; i + 1 < buf.length; i += 2) {
      out += String.fromCharCode(buf.readUInt16BE(i));
    }
    return out.trim();
  }
  return buf.toString('utf8').trim();
}

/**
 * Extracts PDF /Author, /Title, and XMP <dc:creator>/<dc:title> from raw PDF buffer.
 */
export function extractPdfMetadata(buffer) {
  if (!Buffer.isBuffer(buffer)) return { title: '', author: '' };
  const sample = buffer.toString('latin1');
  let author = '';
  let title = '';

  const xmpAuthor = sample.match(/<dc:creator\b[^>]*>([\s\S]{1,800}?)<\/dc:creator>/i);
  if (xmpAuthor) {
    const $ = cheerio.load(`<root>${xmpAuthor[1]}</root>`, { xmlMode: true });
    author = normalizeAuthorName($('rdf\\:li, li').first().text() || $(xmpAuthor[1]).text());
  }

  if (!author) {
    const infoAuthor = sample.match(/\/Author\s*(?:\(([^()]{1,200})\)|<([0-9A-Fa-f]{4,400})>)/);
    if (infoAuthor) {
      const rawAuth = infoAuthor[1]
        ? decodePdfStringLiteral(infoAuthor[1])
        : decodePdfHexString(infoAuthor[2]);
      author = normalizeAuthorName(rawAuth);
    }
  }

  const xmpTitle = sample.match(/<dc:title\b[^>]*>([\s\S]{1,800}?)<\/dc:title>/i);
  if (xmpTitle) {
    const $ = cheerio.load(`<root>${xmpTitle[1]}</root>`, { xmlMode: true });
    title = ($('rdf\\:li, li').first().text() || '').trim().slice(0, 240);
  }

  if (!title) {
    const infoTitle = sample.match(/\/Title\s*(?:\(([^()]{1,200})\)|<([0-9A-Fa-f]{4,400})>)/);
    if (infoTitle) {
      const rawTitle = infoTitle[1]
        ? decodePdfStringLiteral(infoTitle[1])
        : decodePdfHexString(infoTitle[2]);
      title = rawTitle.slice(0, 240);
    }
  }

  return { title, author };
}

/**
 * Scans opening lines of a TXT book for "Author: ..." or "By ..." headers.
 */
export function extractTxtMetadata(buffer) {
  if (!Buffer.isBuffer(buffer)) return { title: '', author: '' };
  const head = buffer.subarray(0, Math.min(4096, buffer.length)).toString('utf8');
  const lines = head
    .replace(/\r\n/g, '\n')
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean)
    .slice(0, 20);

  let title = '';
  let author = '';

  for (const line of lines) {
    if (!title) {
      const tMatch = line.match(/^Title\s*:\s*(.{2,180})$/i);
      if (tMatch) title = tMatch[1].trim().slice(0, 240);
    }
    if (!author) {
      const aMatch = line.match(/^(?:Author|Written\s+by|By)\s*[:\-]?\s*(.{2,120})$/i);
      if (aMatch) {
        const candidate = normalizeAuthorName(aMatch[1]);
        if (candidate && candidate.split(/\s+/).length <= 6) {
          author = candidate;
        }
      }
    }
  }
  return { title, author };
}

/**
 * Optional online Open Library lookup by title when embedded & filename authors are missing.
 * Fails silently and never blocks uploads when offline or in NODE_ENV=test.
 */
export async function lookupAuthorOnlineByTitle(
  title = '',
  { fetchImpl = fetch, timeoutMs = 4000 } = {}
) {
  if (process.env.NODE_ENV === 'test' && fetchImpl === fetch) return '';
  const cleaned = cleanBookTitle(title);
  if (!cleaned || cleaned.length < 3) return '';

  const candidates = [cleaned];
  const shortMain = cleaned.split(/[:\-—]/)[0]?.trim();
  if (shortMain && shortMain.length >= 4 && shortMain !== cleaned) {
    candidates.push(shortMain);
  }
  const tokens = cleaned.split(/\s+/).filter(Boolean);
  if (tokens.length > 7) {
    candidates.push(tokens.slice(0, 7).join(' '));
  }

  for (const queryTitle of candidates) {
    const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timer = controller ? setTimeout(() => controller.abort(), timeoutMs) : null;
    try {
      const url = `https://openlibrary.org/search.json?title=${encodeURIComponent(queryTitle)}&limit=3`;
      const res = await fetchImpl(url, { signal: controller?.signal });
      if (!res?.ok) continue;
      const json = await res.json();
      const docs = Array.isArray(json?.docs) ? json.docs : [];
      for (const doc of docs) {
        const firstAuthor = Array.isArray(doc?.author_name) ? doc.author_name[0] : '';
        const norm = normalizeAuthorName(firstAuthor);
        if (norm) return norm;
      }
    } catch {
      // Ignore network/timeout errors safely
    } finally {
      if (timer) clearTimeout(timer);
    }
  }

  return '';
}

/**
 * Orchestrates title, author, and embedded cover extraction across EPUB, PDF, and TXT.
 */
export async function extractBookMetadataAndCover({
  buffer,
  format,
  filename = '',
  suppliedTitle = '',
  suppliedAuthor = '',
  allowOnlineLookup = true,
  fetchImpl = fetch,
} = {}) {
  let metaTitle = '';
  let metaAuthor = '';
  let coverBuffer = null;
  let coverMime = '';
  let coverExt = '';

  if (format === 'epub' && Buffer.isBuffer(buffer)) {
    const epubMeta = extractEpubMetadataAndCover(buffer);
    metaTitle = epubMeta.title;
    metaAuthor = epubMeta.author;
    coverBuffer = epubMeta.coverBuffer;
    coverMime = epubMeta.coverMime;
    coverExt = epubMeta.coverExt;
  } else if (format === 'pdf' && Buffer.isBuffer(buffer)) {
    const pdfMeta = extractPdfMetadata(buffer);
    metaTitle = pdfMeta.title;
    metaAuthor = pdfMeta.author;
  } else if (format === 'txt' && Buffer.isBuffer(buffer)) {
    const txtMeta = extractTxtMetadata(buffer);
    metaTitle = txtMeta.title;
    metaAuthor = txtMeta.author;
  }

  const filenameAuthor = extractAuthorFromFilename(filename);
  const cleanedSuppliedAuthor = normalizeAuthorName(suppliedAuthor);

  const fallbackFilenameTitle = path.basename(
    String(filename || 'Untitled Book'),
    path.extname(String(filename || ''))
  );
  const title =
    String(suppliedTitle || '').trim().slice(0, 240) ||
    cleanBookTitle(metaTitle, metaAuthor || filenameAuthor) ||
    cleanBookTitle(fallbackFilenameTitle, metaAuthor || filenameAuthor) ||
    'Untitled Book';

  let author = metaAuthor || cleanedSuppliedAuthor || filenameAuthor;
  if (!author && allowOnlineLookup) {
    author = await lookupAuthorOnlineByTitle(title, { fetchImpl });
  }

  return {
    title,
    author: author || 'Unknown Author',
    coverBuffer,
    coverMime,
    coverExt,
  };
}

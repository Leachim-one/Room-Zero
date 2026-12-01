import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import zlib from 'node:zlib';
import jwt from 'jsonwebtoken';
import mongoose from 'mongoose';
import { connectDB } from '../src/config/db.js';
import { env } from '../src/config/env.js';
import app from '../src/app.js';
import { User } from '../src/models/User.js';
import { ModulePreference } from '../src/modules/navigation/ModulePreference.model.js';
import { updateUserModuleFlag } from '../src/modules/navigation/moduleFlags.service.js';
import { ReadingBook } from '../src/modules/reading/ReadingBook.model.js';
import { ReadingChapterStudy } from '../src/modules/reading/ReadingChapterStudy.model.js';
import { ReadingSetting } from '../src/modules/reading/ReadingSetting.model.js';
import {
  extractBookMetadataAndCover,
  normalizeAuthorName,
  detectImageMime,
} from '../src/modules/reading/bookMetadataExtractor.js';
import { extractChaptersFromEpubBuffer } from '../src/modules/reading/bookTextExtractor.js';
import { readParsedChapterFromCache } from '../src/modules/reading/readingStudy.service.js';

/**
 * Builds a minimal valid EPUB ZIP buffer with proper Central Directory (optionally using bit-3
 * zeroed local compressedSize to verify bit-3 EPUB support) and an embedded JPEG cover.
 */
function buildSyntheticEpub({ title, creator, coverBytes, chapterHtml, zeroLocalSizes = false }) {
  const files = [
    { name: 'mimetype', data: Buffer.from('application/epub+zip'), compress: false },
    {
      name: 'META-INF/container.xml',
      data: Buffer.from(
        '<?xml version="1.0"?><container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container"><rootfiles><rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml"/></rootfiles></container>'
      ),
      compress: true,
    },
    {
      name: 'OEBPS/content.opf',
      data: Buffer.from(`<?xml version="1.0" encoding="utf-8"?>
<package xmlns="http://www.idpf.org/2007/opf" version="3.0">
  <metadata xmlns:dc="http://purl.org/dc/elements/1.1/">
    <dc:title>${title}</dc:title>
    <dc:creator>${creator}</dc:creator>
    <meta name="cover" content="cov-img"/>
  </metadata>
  <manifest>
    <item id="cov-img" href="images/cover.jpg" media-type="image/jpeg" properties="cover-image"/>
    <item id="ch1" href="text/ch1.xhtml" media-type="application/xhtml+xml"/>
  </manifest>
  <spine><itemref idref="ch1"/></spine>
</package>`),
      compress: true,
    },
    { name: 'OEBPS/images/cover.jpg', data: coverBytes, compress: false },
    {
      name: 'OEBPS/text/ch1.xhtml',
      data: Buffer.from(`<html><head><title>Chapter One</title></head><body><h1>Chapter One</h1><p>${chapterHtml}</p></body></html>`),
      compress: true,
    },
  ];

  const localChunks = [];
  const cdChunks = [];
  let offset = 0;

  for (const f of files) {
    const raw = f.data;
    const comp = f.compress ? zlib.deflateRawSync(raw) : raw;
    const method = f.compress ? 8 : 0;
    const flags = zeroLocalSizes ? 0x08 : 0x00;
    const nameBuf = Buffer.from(f.name, 'utf8');

    const lh = Buffer.alloc(30);
    lh.writeUInt32LE(0x04034b50, 0);
    lh.writeUInt16LE(20, 4);
    lh.writeUInt16LE(flags, 6);
    lh.writeUInt16LE(method, 8);
    lh.writeUInt32LE(zeroLocalSizes ? 0 : comp.length, 18);
    lh.writeUInt32LE(zeroLocalSizes ? 0 : raw.length, 22);
    lh.writeUInt16LE(nameBuf.length, 26);
    lh.writeUInt16LE(0, 28);

    const localRec = Buffer.concat([lh, nameBuf, comp]);
    localChunks.push(localRec);

    const cd = Buffer.alloc(46);
    cd.writeUInt32LE(0x02014b50, 0);
    cd.writeUInt16LE(20, 4);
    cd.writeUInt16LE(20, 6);
    cd.writeUInt16LE(flags, 8);
    cd.writeUInt16LE(method, 10);
    cd.writeUInt32LE(comp.length, 20);
    cd.writeUInt32LE(raw.length, 24);
    cd.writeUInt16LE(nameBuf.length, 28);
    cd.writeUInt32LE(offset, 42);
    cdChunks.push(Buffer.concat([cd, nameBuf]));

    offset += localRec.length;
  }

  const cdBuf = Buffer.concat(cdChunks);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(files.length, 8);
  eocd.writeUInt16LE(files.length, 10);
  eocd.writeUInt32LE(cdBuf.length, 12);
  eocd.writeUInt32LE(offset, 16);

  return Buffer.concat([...localChunks, cdBuf, eocd]);
}

const SAMPLE_JPEG = Buffer.from([
  0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01, 0x01, 0x00, 0x00, 0x01,
  0x00, 0x01, 0x00, 0x00, 0xff, 0xd9,
]);

const SAMPLE_PDF = Buffer.from(
  `%PDF-1.4\n1 0 obj << /Title (Focus Manual) /Author (Cal Newport) >> endobj\ntrailer << /Root 1 0 R >>\n%%EOF`
);

describe('Reading Module Overhaul (Metadata, Covers, Per-Book Zoom/Font, Security)', () => {
  let server;
  let baseUrl;
  let userA;
  let userB;
  let tokenA;
  let tokenB;

  before(async () => {
    await connectDB();
    server = http.createServer(app);
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    baseUrl = `http://127.0.0.1:${server.address().port}`;

    const ts = Date.now();
    userA = await User.create({
      name: `Read Overhaul A ${ts}`,
      email: `read_overhaul_a_${ts}@roomzero.test`,
      password: 'Password123!',
      signupDate: new Date(),
    });
    userB = await User.create({
      name: `Read Overhaul B ${ts}`,
      email: `read_overhaul_b_${ts}@roomzero.test`,
      password: 'Password123!',
      signupDate: new Date(),
    });
    tokenA = jwt.sign({ userId: String(userA._id) }, env.JWT_SECRET, { expiresIn: '1h' });
    tokenB = jwt.sign({ userId: String(userB._id) }, env.JWT_SECRET, { expiresIn: '1h' });
    await Promise.all([
      updateUserModuleFlag(userA._id, { flagKey: 'library', enabled: true }),
      updateUserModuleFlag(userB._id, { flagKey: 'library', enabled: true }),
    ]);
  });

  after(async () => {
    if (server) await new Promise((resolve) => server.close(resolve));
    for (const u of [userA, userB]) {
      if (!u?._id) continue;
      await ReadingChapterStudy.deleteMany({ userId: u._id });
      await ReadingBook.deleteMany({ userId: u._id });
      await ReadingSetting.deleteMany({ userId: u._id });
      await ModulePreference.deleteMany({ userId: u._id });
      await User.deleteOne({ _id: u._id });
    }
    await mongoose.disconnect();
  });

  it('extracts OPF dc:creator (including bit-3 ZIP & Last, First), embedded EPUB cover, PDF metadata & online fallback', async () => {
    assert.equal(normalizeAuthorName('Hay, Louise L.'), 'Louise L. Hay');
    assert.equal(normalizeAuthorName('Tolle, Eckhart [Eckhart, Tolle,]'), 'Eckhart Tolle');
    assert.equal(normalizeAuthorName('Unknown Author'), '');

    const epubBuf = buildSyntheticEpub({
      title: 'Deep Mastery',
      creator: 'Clear, James',
      coverBytes: SAMPLE_JPEG,
      chapterHtml: 'This is enough chapter text content so extractor includes chapter one cleanly.',
      zeroLocalSizes: true,
    });

    const epubMeta = await extractBookMetadataAndCover({
      buffer: epubBuf,
      format: 'epub',
      filename: 'deep_mastery.epub',
      allowOnlineLookup: false,
    });
    assert.equal(epubMeta.title, 'Deep Mastery');
    assert.equal(epubMeta.author, 'James Clear');
    assert.ok(Buffer.isBuffer(epubMeta.coverBuffer));
    assert.equal(detectImageMime(epubMeta.coverBuffer)?.mime, 'image/jpeg');

    const chapters = extractChaptersFromEpubBuffer(epubBuf, 'Deep Mastery');
    assert.equal(chapters.length, 1);
    assert.equal(chapters[0].href, 'text/ch1.xhtml');
    assert.match(chapters[0].text, /chapter text content/i);

    const pdfMeta = await extractBookMetadataAndCover({
      buffer: SAMPLE_PDF,
      format: 'pdf',
      filename: 'focus_manual.pdf',
      allowOnlineLookup: false,
    });
    assert.equal(pdfMeta.author, 'Cal Newport');
    assert.equal(pdfMeta.title, 'Focus Manual');

    const onlineFallback = await extractBookMetadataAndCover({
      buffer: Buffer.from('%PDF-1.4\n%%EOF'),
      format: 'pdf',
      filename: 'Think_and_Grow_Rich.pdf',
      allowOnlineLookup: true,
      fetchImpl: async () => ({
        ok: true,
        json: async () => ({ docs: [{ author_name: ['Napoleon Hill'] }] }),
      }),
    });
    assert.equal(onlineFallback.author, 'Napoleon Hill');
  });

  it('uploads EPUB & PDF cover + persists author, zoomLevel, fontSizePx, metadata edit, IDOR isolation & delete cleanup', async () => {
    const epubBuf = buildSyntheticEpub({
      title: 'Atomic Execution',
      creator: 'James Clear',
      coverBytes: SAMPLE_JPEG,
      chapterHtml: 'Action builds discipline across every single day you show up for your work.',
    });

    const fdA = new FormData();
    fdA.append('book', new Blob([epubBuf], { type: 'application/epub+zip' }), 'Atomic_Execution.epub');
    const upRes = await fetch(`${baseUrl}/api/v1/reading/books/upload`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${tokenA}` },
      body: fdA,
    });
    assert.equal(upRes.status, 201);
    const upJson = await upRes.json();
    const book = upJson.data;
    assert.equal(book.author, 'James Clear');
    assert.equal(book.hasCover, true);
    assert.equal(book.status, 'to_read');

    // Fetch cover image + verify ETag 304
    const covRes = await fetch(`${baseUrl}/api/v1/reading/books/${book._id}/cover`, {
      headers: { Authorization: `Bearer ${tokenA}` },
    });
    assert.equal(covRes.status, 200);
    assert.equal(covRes.headers.get('content-type'), 'image/jpeg');
    const etag = covRes.headers.get('etag');
    assert.ok(etag);
    const cov304 = await fetch(`${baseUrl}/api/v1/reading/books/${book._id}/cover`, {
      headers: { Authorization: `Bearer ${tokenA}`, 'If-None-Match': etag },
    });
    assert.equal(cov304.status, 304);

    // Lightweight /overview omits chapters[] and exposes chapterCount
    const ovRes = await fetch(`${baseUrl}/api/v1/reading/overview`, {
      headers: { Authorization: `Bearer ${tokenA}` },
    });
    assert.equal(ovRes.status, 200);
    const ovBook = (await ovRes.json()).data.books[0];
    assert.equal(ovBook.chapters, undefined);
    assert.equal(ovBook.chapterCount, 1);

    // ?includeStudies=0 omits chapters.textPreview & returns empty studies array
    const bookRes = await fetch(`${baseUrl}/api/v1/reading/books/${book._id}?includeStudies=0`, {
      headers: { Authorization: `Bearer ${tokenA}` },
    });
    assert.equal(bookRes.status, 200);
    const bookJson = await bookRes.json();
    assert.equal(bookJson.data.studies.length, 0);
    assert.equal(bookJson.data.book.chapters[0].textPreview, undefined);
    assert.equal(bookJson.data.book.chapters[0].href, 'text/ch1.xhtml');

    // Pre-parsed chapter cache is populated at upload
    const cachedChText = await readParsedChapterFromCache(userA._id, book._id, 0);
    assert.match(cachedChText, /Action builds discipline/i);

    // User B IDOR blocked on cover & metadata edit
    const idorCov = await fetch(`${baseUrl}/api/v1/reading/books/${book._id}/cover`, {
      headers: { Authorization: `Bearer ${tokenB}` },
    });
    assert.equal(idorCov.status, 404);

    const idorMeta = await fetch(`${baseUrl}/api/v1/reading/books/${book._id}/metadata`, {
      method: 'PATCH',
      headers: {
        Authorization: `Bearer ${tokenB}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ author: 'Hacked Author' }),
    });
    assert.equal(idorMeta.status, 404);

    // Edit metadata & persist zoomLevel / fontSizePx per book
    const metaPatch = await fetch(`${baseUrl}/api/v1/reading/books/${book._id}/metadata`, {
      method: 'PATCH',
      headers: {
        Authorization: `Bearer ${tokenA}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ title: 'Atomic Execution (Updated)', author: 'J. Clear' }),
    });
    assert.equal(metaPatch.status, 200);
    const metaBody = await metaPatch.json();
    assert.equal(metaBody.data.author, 'J. Clear');
    assert.equal(metaBody.data.title, 'Atomic Execution (Updated)');

    const posPatch = await fetch(`${baseUrl}/api/v1/reading/books/${book._id}/position`, {
      method: 'PATCH',
      headers: {
        Authorization: `Bearer ${tokenA}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ zoomLevel: 1.45, fontSizePx: 21, addedSeconds: 30 }),
    });
    assert.equal(posPatch.status, 200);
    const posBody = await posPatch.json();
    assert.equal(posBody.data.zoomLevel, 1.45);
    assert.equal(posBody.data.fontSizePx, 21);
    assert.ok(posBody.readingSettings?.streakDays >= 1);
    assert.ok(posBody.readingSettings?.totalMinutesRead > 0);

    // Delete cleans up disk book, cover, and parsed chapter cache cleanly
    const delRes = await fetch(`${baseUrl}/api/v1/reading/books/${book._id}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${tokenA}` },
    });
    assert.equal(delRes.status, 200);
    const afterDelCache = await readParsedChapterFromCache(userA._id, book._id, 0);
    assert.equal(afterDelCache, null);
  });
});

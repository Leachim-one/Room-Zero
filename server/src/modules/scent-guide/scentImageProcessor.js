import fs from 'node:fs/promises';
import path from 'node:path';
import dns from 'node:dns';
import net from 'node:net';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export const SCENT_PUBLIC_MEDIA_ROOT = path.resolve(__dirname, '../../../uploads/scents');
export const SCENT_PRIVATE_STORAGE_ROOT = path.resolve(__dirname, '../../../private_storage/scents');

export const VALID_IMAGE_LABELS = new Set(['in_carton', 'out_of_carton', 'other']);
export const MAX_SCENT_IMAGE_BYTES = 8 * 1024 * 1024;
export const SAFE_MEDIA_SLUG_RE = /^[a-z0-9-]{2,90}$/i;
export const SAFE_MEDIA_FILENAME_RE = /^[a-z0-9._-]{4,140}\.(webp|jpg|jpeg|png|gif)$/i;

export function detectImageFormat(buffer) {
  if (!Buffer.isBuffer(buffer) || buffer.length < 12) return null;
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return { ext: '.jpg', mime: 'image/jpeg' };
  }
  if (
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47 &&
    buffer[4] === 0x0d &&
    buffer[5] === 0x0a &&
    buffer[6] === 0x1a &&
    buffer[7] === 0x0a
  ) {
    return { ext: '.png', mime: 'image/png' };
  }
  if (
    buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buffer.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    return { ext: '.webp', mime: 'image/webp' };
  }
  const head6 = buffer.subarray(0, 6).toString('ascii');
  if (head6 === 'GIF87a' || head6 === 'GIF89a') {
    return { ext: '.gif', mime: 'image/gif' };
  }
  return null;
}

export function isPrivateIp(rawIp) {
  const ip = String(rawIp || '').trim().toLowerCase().replace(/^\[|\]$/g, '');
  if (!ip) return true;

  // Handle IPv4-mapped IPv6 addresses like ::ffff:127.0.0.1 or ::ffff:7f00:1
  if (ip.startsWith('::ffff:')) {
    const rest = ip.slice(7);
    if (net.isIPv4(rest)) return isPrivateIp(rest);
    const hexParts = rest.split(':');
    if (hexParts.length === 2) {
      const hi = parseInt(hexParts[0], 16);
      const lo = parseInt(hexParts[1], 16);
      if (!Number.isNaN(hi) && !Number.isNaN(lo)) {
        const ipv4 = `${(hi >> 8) & 0xff}.${hi & 0xff}.${(lo >> 8) & 0xff}.${lo & 0xff}`;
        return isPrivateIp(ipv4);
      }
    }
  }

  if (net.isIPv4(ip)) {
    const parts = ip.split('.').map(Number);
    const [a, b] = parts;
    if (a === 0 || a === 10 || a === 127) return true;
    if (a === 169 && b === 254) return true; // link-local & cloud metadata
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 100 && b >= 64 && b <= 127) return true; // CGNAT
    if (a === 192 && b === 0) return true;
    if (a === 198 && (b === 18 || b === 19)) return true; // benchmark
    if (a >= 224) return true; // multicast & reserved
    return false;
  }

  if (net.isIPv6(ip)) {
    const bare = ip.split('%')[0];
    if (bare === '::' || bare === '::1') return true;
    if (bare.startsWith('fe80:') || bare.startsWith('fe9') || bare.startsWith('fea') || bare.startsWith('feb')) {
      return true;
    }
    if (bare.startsWith('fc') || bare.startsWith('fd')) return true; // unique local
    if (bare.startsWith('ff')) return true; // multicast
    return false;
  }

  return true;
}

/**
 * Validates that a remote image URL uses http(s) and does not target localhost,
 * internal domain suffixes, or any private/loopback/metadata IP after DNS resolution.
 */
export async function assertSafeRemoteImageUrl(rawUrl) {
  let parsed;
  try {
    parsed = new URL(String(rawUrl || '').trim());
  } catch {
    const err = new Error('Invalid image URL format.');
    err.status = 400;
    throw err;
  }

  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    const err = new Error('Only http:// or https:// image URLs are allowed.');
    err.status = 400;
    throw err;
  }

  const hostname = parsed.hostname.toLowerCase().replace(/^\[|\]$/g, '');
  if (
    !hostname ||
    hostname === 'localhost' ||
    hostname.endsWith('.local') ||
    hostname.endsWith('.internal') ||
    hostname.endsWith('.localhost')
  ) {
    const err = new Error('Private or local network URLs are not permitted.');
    err.status = 400;
    throw err;
  }

  if (net.isIP(hostname)) {
    if (isPrivateIp(hostname)) {
      const err = new Error('Private IP addresses are not permitted.');
      err.status = 400;
      throw err;
    }
    return parsed;
  }

  let records;
  try {
    records = await dns.promises.lookup(hostname, { all: true });
  } catch {
    const err = new Error(`Could not resolve image host "${hostname}".`);
    err.status = 400;
    throw err;
  }

  if (!Array.isArray(records) || records.length === 0) {
    const err = new Error(`No DNS records found for "${hostname}".`);
    err.status = 400;
    throw err;
  }

  for (const rec of records) {
    if (isPrivateIp(rec.address)) {
      const err = new Error('Resolved host points to a private or internal network address.');
      err.status = 400;
      throw err;
    }
  }

  return parsed;
}

/**
 * Downloads a remote image safely (SSRF-checked across redirects, max byte limit, magic-byte check).
 */
export async function downloadRemoteImage(
  rawUrl,
  {
    userAgent = 'RoomZeroScentGuideBot/1.0 (+https://roomzero.local)',
    timeoutMs = 15000,
    maxBytes = MAX_SCENT_IMAGE_BYTES,
    referer = '',
  } = {}
) {
  let currentUrl = rawUrl;
  let res = null;

  for (let hop = 0; hop <= 3; hop += 1) {
    const parsed = await assertSafeRemoteImageUrl(currentUrl);
    const headers = {
      'User-Agent': userAgent,
      Accept: 'image/avif,image/webp,image/png,image/jpeg,image/*,*/*;q=0.8',
    };
    if (referer) headers.Referer = referer;

    res = await fetch(parsed.toString(), {
      method: 'GET',
      headers,
      redirect: 'manual',
      signal: AbortSignal.timeout(timeoutMs),
    });

    if (res.status >= 300 && res.status < 400) {
      const loc = res.headers.get('location');
      if (!loc) break;
      currentUrl = new URL(loc, parsed).toString();
      continue;
    }
    break;
  }

  if (!res || !res.ok) {
    const err = new Error(`Failed to fetch image (${res ? res.status : 'no response'}).`);
    err.status = 400;
    err.httpStatus = res?.status || 0;
    throw err;
  }

  const contentType = String(res.headers.get('content-type') || '').toLowerCase();
  if (
    contentType &&
    !contentType.startsWith('image/') &&
    !contentType.includes('octet-stream')
  ) {
    const err = new Error(`URL did not return an image (Content-Type: ${contentType}).`);
    err.status = 400;
    throw err;
  }

  const contentLength = Number(res.headers.get('content-length') || 0);
  if (contentLength > maxBytes) {
    const err = new Error(`Remote image exceeds ${(maxBytes / (1024 * 1024)).toFixed(0)}MB limit.`);
    err.status = 400;
    throw err;
  }

  const chunks = [];
  let totalBytes = 0;
  const reader = res.body?.getReader();
  if (!reader) {
    const buf = Buffer.from(await res.arrayBuffer());
    totalBytes = buf.length;
    chunks.push(buf);
  } else {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      totalBytes += value.byteLength;
      if (totalBytes > maxBytes) {
        await reader.cancel().catch(() => {});
        const err = new Error(`Remote image exceeds ${(maxBytes / (1024 * 1024)).toFixed(0)}MB limit.`);
        err.status = 400;
        throw err;
      }
      chunks.push(Buffer.from(value));
    }
  }

  const buffer = Buffer.concat(chunks, totalBytes);
  const format = detectImageFormat(buffer);
  if (!format) {
    const err = new Error('Downloaded file is not a valid JPEG, PNG, WebP, or GIF image.');
    err.status = 400;
    throw err;
  }

  return {
    buffer,
    format,
    finalUrl: currentUrl,
  };
}

function buildPublicMediaUrl(slug, filename) {
  return `/api/v1/scent-guide/media/${slug}/${filename}`;
}

function buildPrivateMediaUrl(filename) {
  return `/api/v1/scent-guide/images/${filename}`;
}

/**
 * Validates, resizes (thumb/card/detail WebP + JPEG fallback), strips EXIF metadata,
 * deduplicates by sha256, and writes files deterministically.
 */
export async function processAndStoreScentImage({
  buffer,
  slug,
  label = 'other',
  index = 1,
  imageId = '',
  isPrivate = false,
  userId = null,
  enforceMinSize = false,
  minDimension = 400,
  sourceUrl = '',
  sourceSite = '',
  license = '',
  attribution = '',
  caption = '',
  order = 0,
  existingHashes = [],
}) {
  const format = detectImageFormat(buffer);
  if (!format) {
    const err = new Error('Unsupported or corrupt image file. Upload JPEG, PNG, WebP, or GIF.');
    err.status = 400;
    throw err;
  }

  const sha256 = crypto.createHash('sha256').update(buffer).digest('hex');
  if (existingHashes.includes(sha256)) {
    const err = new Error('Duplicate image detected (already stored for this perfume).');
    err.status = 409;
    err.code = 'DUPLICATE_IMAGE';
    throw err;
  }

  let metadata;
  try {
    metadata = await sharp(buffer).rotate().metadata();
  } catch {
    const err = new Error('Could not decode image file.');
    err.status = 400;
    throw err;
  }

  const width = Number(metadata.width) || 0;
  const height = Number(metadata.height) || 0;
  const shorter = Math.min(width, height);
  const ratio = width && height ? width / height : 0;

  if (enforceMinSize) {
    if (shorter < minDimension) {
      const err = new Error(`Image too small (${width}x${height}; min ${minDimension}px on shorter side).`);
      err.status = 400;
      err.code = 'IMAGE_TOO_SMALL';
      throw err;
    }
    if (ratio > 2.8 || ratio < 0.35) {
      const err = new Error(`Extreme aspect ratio (${width}x${height}) rejected.`);
      err.status = 400;
      err.code = 'BAD_ASPECT_RATIO';
      throw err;
    }
    try {
      const stats = await sharp(buffer).stats();
      const maxStdev = Math.max(...(stats.channels || []).map((c) => c.stdev || 0));
      if (maxStdev < 5) {
        const err = new Error('Rejected blank or nearly uniform solid-color image.');
        err.status = 400;
        err.code = 'BLANK_IMAGE';
        throw err;
      }
    } catch (statErr) {
      if (statErr.code === 'BLANK_IMAGE') throw statErr;
    }
  }

  const safeLabel = VALID_IMAGE_LABELS.has(label) ? label : 'other';
  const safeSlug = String(slug || 'scent').replace(/[^a-z0-9-]/gi, '-').slice(0, 80);
  const id = imageId || `img-${crypto.randomBytes(5).toString('hex')}`;
  const uniq = isPrivate ? `-${crypto.randomUUID().slice(0, 8)}` : '';
  const baseName = `${safeSlug}-${safeLabel}-${index}${uniq}`;

  const thumbFile = `${baseName}-thumb.webp`;
  const cardFile = `${baseName}-card.webp`;
  const detailFile = `${baseName}-detail.webp`;
  const fallbackFile = `${baseName}-detail.jpg`;

  const targetDir = isPrivate
    ? path.join(SCENT_PRIVATE_STORAGE_ROOT, String(userId))
    : path.join(SCENT_PUBLIC_MEDIA_ROOT, safeSlug);

  await fs.mkdir(targetDir, { recursive: true });

  // Omitting .withMetadata() strips EXIF/IPTC/ICC bloat cleanly while flattening alpha onto white for JPEG fallback
  const basePipe = sharp(buffer).rotate();
  await Promise.all([
    basePipe
      .clone()
      .resize({ width: 160, height: 160, fit: 'inside', withoutEnlargement: true })
      .webp({ quality: 78 })
      .toFile(path.join(targetDir, thumbFile)),
    basePipe
      .clone()
      .resize({ width: 400, height: 400, fit: 'inside', withoutEnlargement: true })
      .webp({ quality: 82 })
      .toFile(path.join(targetDir, cardFile)),
    basePipe
      .clone()
      .resize({ width: 1000, height: 1000, fit: 'inside', withoutEnlargement: true })
      .webp({ quality: 85 })
      .toFile(path.join(targetDir, detailFile)),
    basePipe
      .clone()
      .flatten({ background: '#ffffff' })
      .resize({ width: 1000, height: 1000, fit: 'inside', withoutEnlargement: true })
      .jpeg({ quality: 84, mozjpeg: true })
      .toFile(path.join(targetDir, fallbackFile)),
  ]);

  const makeUrl = isPrivate
    ? (f) => buildPrivateMediaUrl(f)
    : (f) => buildPublicMediaUrl(safeSlug, f);

  return {
    id,
    url: makeUrl(detailFile),
    thumbUrl: makeUrl(thumbFile),
    cardUrl: makeUrl(cardFile),
    detailUrl: makeUrl(detailFile),
    fallbackUrl: makeUrl(fallbackFile),
    localPath: isPrivate
      ? `private_storage/scents/${String(userId)}/${detailFile}`
      : `uploads/scents/${safeSlug}/${detailFile}`,
    label: safeLabel,
    caption: String(caption || '').trim().slice(0, 120),
    sourceUrl: String(sourceUrl || '').trim().slice(0, 600),
    sourceSite: String(sourceSite || '').trim().slice(0, 120),
    license: String(license || '').trim().slice(0, 120),
    attribution: String(attribution || '').trim().slice(0, 200),
    width,
    height,
    sha256,
    order: Number(order) || 0,
    isUploaded: isPrivate,
    filename: detailFile,
  };
}

/**
 * Deletes all generated WebP/JPEG variants and any legacy filename belonging to an image entry.
 */
export async function removeStoredImageFiles(imageRecord, { isPrivate = false, userId = null, slug = '' } = {}) {
  if (!imageRecord) return;
  const candidates = new Set();
  for (const field of ['thumbUrl', 'cardUrl', 'detailUrl', 'fallbackUrl', 'url', 'filename']) {
    const val = String(imageRecord[field] || '');
    if (!val) continue;
    const fname = path.basename(val.split('?')[0]);
    if (SAFE_MEDIA_FILENAME_RE.test(fname)) {
      candidates.add(fname);
    }
  }

  const dirs = [];
  if (isPrivate && userId) {
    dirs.push(path.join(SCENT_PRIVATE_STORAGE_ROOT, String(userId)));
  } else {
    if (slug) dirs.push(path.join(SCENT_PUBLIC_MEDIA_ROOT, String(slug)));
    if (userId) dirs.push(path.join(SCENT_PRIVATE_STORAGE_ROOT, String(userId)));
  }

  for (const dir of dirs) {
    for (const fname of candidates) {
      await fs.unlink(path.join(dir, fname)).catch(() => {});
    }
  }
}

import path from 'node:path';

export const UPLOAD_PROFILES = Object.freeze({
  book: {
    maxBytes: 25 * 1024 * 1024, // 25 MB
    extensions: new Set(['.epub', '.pdf', '.txt']),
    mimes: new Set([
      'application/epub+zip',
      'application/pdf',
      'text/plain',
      'application/octet-stream', // some browsers send octet-stream for .epub; magic bytes still verified!
    ]),
  },
  audio: {
    maxBytes: 10 * 1024 * 1024, // 10 MB
    extensions: new Set(['.mp3', '.wav', '.ogg', '.webm', '.m4a', '.flac']),
    mimes: new Set([
      'audio/mpeg',
      'audio/mp3',
      'audio/wav',
      'audio/x-wav',
      'audio/ogg',
      'audio/webm',
      'audio/mp4',
      'audio/flac',
      'application/octet-stream',
    ]),
  },
  csv: {
    maxBytes: 2 * 1024 * 1024, // 2 MB
    extensions: new Set(['.csv', '.txt']),
    mimes: new Set(['text/csv', 'text/plain', 'application/vnd.ms-excel']),
  },
});

export function sanitizeUploadFilename(originalName = 'upload') {
  const base = path.basename(String(originalName || 'upload'));
  const clean = base.replace(/[^a-zA-Z0-9._\- ]/g, '_').replace(/\s+/g, '_');
  return clean.slice(0, 120) || 'upload';
}

export function detectMagicFormat(buffer) {
  if (!Buffer.isBuffer(buffer) || buffer.length < 4) {
    return buffer && buffer.length > 0 ? 'text' : 'empty';
  }
  const b0 = buffer[0];
  const b1 = buffer[1];
  const b2 = buffer[2];
  const b3 = buffer[3];

  // PDF: %PDF
  if (b0 === 0x25 && b1 === 0x50 && b2 === 0x44 && b3 === 0x46) return 'pdf';
  // ZIP / EPUB: PK\x03\x04
  if (b0 === 0x50 && b1 === 0x4b && b2 === 0x03 && b3 === 0x04) return 'zip_epub';
  // WAV: RIFF
  if (b0 === 0x52 && b1 === 0x49 && b2 === 0x46 && b3 === 0x46) return 'wav';
  // OGG: OggS
  if (b0 === 0x4f && b1 === 0x67 && b2 === 0x67 && b3 === 0x53) return 'ogg';
  // FLAC: fLaC
  if (b0 === 0x66 && b1 === 0x4c && b2 === 0x61 && b3 === 0x43) return 'flac';
  // WebM / Matroska: 1A 45 DF A3
  if (b0 === 0x1a && b1 === 0x45 && b2 === 0xdf && b3 === 0xa3) return 'webm';
  // MP3: ID3 or frame sync FF FB / FF F3 / FF F2
  if (
    (b0 === 0x49 && b1 === 0x44 && b2 === 0x33) ||
    (b0 === 0xff && (b1 === 0xfb || b1 === 0xf3 || b1 === 0xf2))
  ) {
    return 'mp3';
  }
  // MP4 / M4A: ....ftyp
  if (buffer.length >= 8 && buffer.slice(4, 8).toString('ascii') === 'ftyp') return 'm4a';

  // Reject executable headers explicitly (MZ / ELF / Mach-O / Shebang)
  if (b0 === 0x4d && b1 === 0x5a) return 'executable';
  if (b0 === 0x7f && b1 === 0x45 && b2 === 0x4c && b3 === 0x46) return 'executable';

  // Check if plain UTF-8 text (no NUL bytes in first 1024 bytes)
  const sample = buffer.subarray(0, Math.min(1024, buffer.length));
  if (!sample.includes(0x00)) return 'text';
  return 'unknown_binary';
}

export function validateUploadBuffer({
  buffer,
  filename = '',
  mimeType = '',
  profile = 'book',
} = {}) {
  const cfg = UPLOAD_PROFILES[profile];
  if (!cfg) {
    return { valid: false, reason: `Unknown upload profile: ${profile}` };
  }
  if (!Buffer.isBuffer(buffer) || buffer.length === 0) {
    return { valid: false, reason: 'Uploaded file is empty.' };
  }
  if (buffer.length > cfg.maxBytes) {
    return {
      valid: false,
      reason: `File exceeds max size limit (${Math.round(cfg.maxBytes / (1024 * 1024))} MB).`,
    };
  }

  const safeName = sanitizeUploadFilename(filename);
  const ext = path.extname(safeName).toLowerCase();
  if (!cfg.extensions.has(ext)) {
    return { valid: false, reason: `Unsupported file extension "${ext || '(none)'}".` };
  }

  const cleanMime = String(mimeType || '').toLowerCase().split(';')[0].trim();
  if (cleanMime && !cfg.mimes.has(cleanMime)) {
    return { valid: false, reason: `Unsupported MIME type "${cleanMime}".` };
  }

  const magic = detectMagicFormat(buffer);
  if (magic === 'executable') {
    return { valid: false, reason: 'Executable binary files are strictly forbidden.' };
  }

  if (profile === 'book') {
    if (ext === '.pdf' && magic !== 'pdf') {
      return { valid: false, reason: 'File extension is .pdf but magic bytes do not match PDF (%PDF).' };
    }
    if (ext === '.epub' && magic !== 'zip_epub') {
      return { valid: false, reason: 'File extension is .epub but magic bytes do not match EPUB/ZIP.' };
    }
    if (ext === '.txt' && magic !== 'text') {
      return { valid: false, reason: 'File extension is .txt but content contains binary NUL bytes.' };
    }
  } else if (profile === 'audio') {
    const validAudioMagics = new Set(['mp3', 'wav', 'ogg', 'webm', 'm4a', 'flac']);
    if (!validAudioMagics.has(magic)) {
      return { valid: false, reason: `Audio file magic bytes invalid (detected: ${magic}).` };
    }
  } else if (profile === 'csv') {
    if (magic !== 'text') {
      return { valid: false, reason: 'CSV file must be plain UTF-8 text.' };
    }
  }

  return {
    valid: true,
    safeName,
    ext,
    magic,
    sizeBytes: buffer.length,
  };
}

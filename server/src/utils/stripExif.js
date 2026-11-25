/**
 * Pure Node.js Deterministic EXIF Stripper (BF-3)
 * Strips EXIF metadata, GPS coordinates, device info, and ancillary text tags
 * from JPEG, PNG, and WebP buffers without requiring external binaries or heavy dependencies.
 */

/**
 * Strips APP1 (Exif) and metadata markers from a JPEG buffer.
 * @param {Buffer} buffer
 * @returns {Buffer} Sanitized JPEG buffer
 */
export function stripJpegExif(buffer) {
  if (buffer.length < 4 || buffer[0] !== 0xff || buffer[1] !== 0xd8) {
    return buffer; // Not a valid JPEG
  }

  const chunks = [];
  chunks.push(buffer.subarray(0, 2)); // SOI marker (0xFFD8)

  let offset = 2;
  while (offset < buffer.length) {
    if (buffer[offset] !== 0xff) {
      // Misaligned marker; return rest as-is
      chunks.push(buffer.subarray(offset));
      break;
    }

    const marker = buffer[offset + 1];

    // Standalone markers without length: RST0-RST7, SOI, EOI, TEM
    if (
      marker === 0xd8 || // SOI
      marker === 0xd9 || // EOI
      marker === 0x01 || // TEM
      (marker >= 0xd0 && marker <= 0xd7) // RSTn
    ) {
      chunks.push(buffer.subarray(offset, offset + 2));
      offset += 2;
      continue;
    }

    // SOS (Start of Scan) - all following bytes up to EOI are entropy-coded scan data
    if (marker === 0xda) {
      chunks.push(buffer.subarray(offset));
      break;
    }

    // Read 2-byte big-endian segment length (includes the 2 length bytes)
    if (offset + 4 > buffer.length) {
      chunks.push(buffer.subarray(offset));
      break;
    }

    const segmentLength = buffer.readUInt16BE(offset + 2);
    const nextOffset = offset + 2 + segmentLength;

    // Strip APP1 (Exif/XMP), APP13 (IPTC/Photoshop), and COM (comment) metadata segments
    if (marker === 0xe1 || marker === 0xed || marker === 0xfe) {
      offset = nextOffset;
      continue;
    }

    // Keep other valid segments (SOF, DHT, DQT, APP0 JFIF, etc.)
    chunks.push(buffer.subarray(offset, Math.min(nextOffset, buffer.length)));
    offset = nextOffset;
  }

  return Buffer.concat(chunks);
}

/**
 * Strips eXIf and ancillary text metadata chunks from a PNG buffer.
 * @param {Buffer} buffer
 * @returns {Buffer} Sanitized PNG buffer
 */
export function stripPngExif(buffer) {
  const PNG_HEADER = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  if (buffer.length < 8 || !buffer.subarray(0, 8).equals(PNG_HEADER)) {
    return buffer; // Not a valid PNG
  }

  const chunks = [PNG_HEADER];
  let offset = 8;

  while (offset + 8 <= buffer.length) {
    const chunkLength = buffer.readUInt32BE(offset);
    const chunkType = buffer.subarray(offset + 4, offset + 8).toString('ascii');
    const totalChunkLength = 12 + chunkLength; // 4 (len) + 4 (type) + data + 4 (crc)

    if (offset + totalChunkLength > buffer.length) {
      // Truncated chunk, preserve remaining bytes
      chunks.push(buffer.subarray(offset));
      break;
    }

    // Strip EXIF and textual metadata chunks (eXIf, tEXt, zTXt, iTXt)
    const isExifOrMeta = ['eXIf', 'tEXt', 'zTXt', 'iTXt'].includes(chunkType);
    if (!isExifOrMeta) {
      chunks.push(buffer.subarray(offset, offset + totalChunkLength));
    }

    offset += totalChunkLength;
  }

  return Buffer.concat(chunks);
}

/**
 * Strips EXIF chunks from a WebP buffer.
 * @param {Buffer} buffer
 * @returns {Buffer} Sanitized WebP buffer
 */
export function stripWebpExif(buffer) {
  if (
    buffer.length < 12 ||
    buffer.subarray(0, 4).toString('ascii') !== 'RIFF' ||
    buffer.subarray(8, 12).toString('ascii') !== 'WEBP'
  ) {
    return buffer; // Not a valid WebP
  }

  const chunks = [];
  let offset = 12;

  while (offset + 8 <= buffer.length) {
    const chunkType = buffer.subarray(offset, offset + 4).toString('ascii');
    const chunkSize = buffer.readUInt32LE(offset + 4);
    // WebP chunks are padded to even length
    const paddedSize = chunkSize + (chunkSize % 2);
    const totalLength = 8 + paddedSize;

    if (offset + totalLength > buffer.length) {
      chunks.push(buffer.subarray(offset));
      break;
    }

    // Strip EXIF and XMP metadata chunks
    if (chunkType === 'EXIF' || chunkType === 'XMP ') {
      offset += totalLength;
      continue;
    }

    // Clear EXIF (0x08) and XMP (0x04) feature flags in VP8X extended header so strict decoders remain valid
    if (chunkType === 'VP8X' && totalLength >= 12) {
      const vp8xChunk = Buffer.from(buffer.subarray(offset, offset + totalLength));
      vp8xChunk[8] = vp8xChunk[8] & ~(0x08 | 0x04);
      chunks.push(vp8xChunk);
      offset += totalLength;
      continue;
    }

    chunks.push(buffer.subarray(offset, offset + totalLength));
    offset += totalLength;
  }

  // Calculate new total file size (minus 8 bytes for 'RIFF' and size field)
  const payloadBuffer = Buffer.concat(chunks);
  const newTotalSize = 4 + payloadBuffer.length; // 'WEBP' (4) + payload

  const header = Buffer.alloc(12);
  header.write('RIFF', 0, 'ascii');
  header.writeUInt32LE(newTotalSize, 4);
  header.write('WEBP', 8, 'ascii');

  return Buffer.concat([header, payloadBuffer]);
}

/**
 * Universal EXIF & privacy cleaner based on buffer inspection or mimetype.
 * @param {Buffer} buffer
 * @param {string} [mimetype]
 * @returns {Buffer}
 */
export function stripExif(buffer, mimetype = '') {
  if (!buffer || !Buffer.isBuffer(buffer)) return buffer;

  // JPEG check
  if (buffer[0] === 0xff && buffer[1] === 0xd8) {
    return stripJpegExif(buffer);
  }

  // PNG check
  if (
    buffer.length >= 8 &&
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47
  ) {
    return stripPngExif(buffer);
  }

  // WebP check
  if (
    buffer.length >= 12 &&
    buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buffer.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    return stripWebpExif(buffer);
  }

  return buffer;
}

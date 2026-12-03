import crypto from 'node:crypto';
import { env } from '../../config/env.js';

const PREFIX = 'enc:v1:';
const IV_BYTES = 12;
const KEY_BYTES = 32;
const DERIVE_SALT = 'roomzero:fieldcrypto:aes256gcm:v1';

let cachedRing = null;

export function resetFieldCryptoCacheForTests() {
  cachedRing = null;
}

function normalizeKeyMaterial(raw) {
  const str = String(raw || '').trim();
  if (!str) return null;
  if (/^[0-9a-f]{64}$/i.test(str)) {
    return Buffer.from(str, 'hex');
  }
  try {
    const asB64 = Buffer.from(str, 'base64');
    if (asB64.length === KEY_BYTES && asB64.toString('base64') === str) {
      return asB64;
    }
  } catch {
    // fall through to scrypt derivation
  }
  return crypto.scryptSync(str, DERIVE_SALT, KEY_BYTES);
}

function getKeyRing(overrideKeys = null) {
  if (overrideKeys) {
    return {
      keyVersion: overrideKeys.keyVersion || 'k1',
      primaryKey: normalizeKeyMaterial(overrideKeys.primary),
      previousKey: normalizeKeyMaterial(overrideKeys.previous || ''),
      usingDedicatedKey: true,
    };
  }

  const envKey = process.env.TREASURY_ENCRYPTION_KEY ?? env.TREASURY_ENCRYPTION_KEY ?? '';
  const prevKey =
    process.env.TREASURY_ENCRYPTION_PREVIOUS_KEY ?? env.TREASURY_ENCRYPTION_PREVIOUS_KEY ?? '';
  const keyVersion =
    String(
      process.env.TREASURY_ENCRYPTION_KEY_VERSION ?? env.TREASURY_ENCRYPTION_KEY_VERSION ?? 'k1'
    ).trim() || 'k1';
  const cacheSig = `${envKey.length}:${prevKey.length}:${keyVersion}:${env.JWT_SECRET.length}`;

  if (cachedRing && cachedRing.cacheSig === cacheSig) {
    return cachedRing;
  }

  const dedicated = normalizeKeyMaterial(envKey);
  const nodeEnv = process.env.NODE_ENV ?? env.NODE_ENV;
  if (!dedicated && nodeEnv === 'production') {
    throw new Error(
      'TREASURY_ENCRYPTION_KEY is required in production (refusing fallback to JWT_SECRET).'
    );
  }
  const fallback = crypto.scryptSync(env.JWT_SECRET, DERIVE_SALT, KEY_BYTES);
  const primaryKey = dedicated || fallback;
  const previousKey = normalizeKeyMaterial(prevKey);

  cachedRing = {
    cacheSig,
    keyVersion,
    primaryKey,
    previousKey,
    usingDedicatedKey: Boolean(dedicated),
  };
  return cachedRing;
}

export function getFieldCryptoStatus() {
  const ring = getKeyRing();
  return {
    algorithm: 'AES-256-GCM',
    keyVersion: ring.keyVersion,
    usingDedicatedKey: ring.usingDedicatedKey,
    rotationKeyConfigured: Boolean(ring.previousKey),
    note: ring.usingDedicatedKey
      ? 'Field-level AES-256-GCM active with dedicated TREASURY_ENCRYPTION_KEY.'
      : 'Field-level AES-256-GCM active (derived fallback key). Set TREASURY_ENCRYPTION_KEY in server/.env for dedicated production key isolation.',
  };
}

export function encryptFieldText(plaintext, opts = {}) {
  if (plaintext === null || plaintext === undefined) return '';
  const str = String(plaintext);
  if (str === '' || str.startsWith(PREFIX)) return str;

  const { primaryKey, keyVersion } = getKeyRing(opts.overrideKeys || null);
  const iv = crypto.randomBytes(IV_BYTES);
  const cipher = crypto.createCipheriv('aes-256-gcm', primaryKey, iv);
  const ciphertext = Buffer.concat([cipher.update(str, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();

  return `${PREFIX}${keyVersion}:${iv.toString('base64')}:${tag.toString('base64')}:${ciphertext.toString('base64')}`;
}

export function decryptFieldText(encoded, opts = {}) {
  if (encoded === null || encoded === undefined || encoded === '') return '';
  const str = String(encoded);
  if (!str.startsWith(PREFIX)) return str;

  const rest = str.slice(PREFIX.length);
  const parts = rest.split(':');
  if (parts.length !== 4) {
    throw new Error('Malformed encrypted field payload.');
  }
  const [, ivB64, tagB64, ctB64] = parts;
  const iv = Buffer.from(ivB64, 'base64');
  const tag = Buffer.from(tagB64, 'base64');
  const ct = Buffer.from(ctB64, 'base64');

  const ring = getKeyRing(opts.overrideKeys || null);
  const candidates = [ring.primaryKey, ring.previousKey].filter(Boolean);

  for (const key of candidates) {
    try {
      const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv);
      decipher.setAuthTag(tag);
      const out = Buffer.concat([decipher.update(ct), decipher.final()]);
      return out.toString('utf8');
    } catch {
      // Try next rotation key
    }
  }

  throw new Error('Unable to decrypt field payload with configured key(s).');
}

export function encryptMinorUnits(minorInt, opts = {}) {
  const n = Math.round(Number(minorInt || 0));
  const safe = Number.isFinite(n) ? n : 0;
  return encryptFieldText(String(safe), opts);
}

export function decryptMinorUnits(encoded, opts = {}) {
  const raw = decryptFieldText(encoded, opts);
  if (raw === '') return 0;
  const n = Number(raw);
  return Number.isFinite(n) ? Math.round(n) : 0;
}

export function majorToMinorUnits(majorAmount) {
  const n = Number(majorAmount);
  if (!Number.isFinite(n)) return 0;
  return Math.round(n * 100);
}

export function minorToMajorUnits(minorInt) {
  const n = Number(minorInt);
  if (!Number.isFinite(n)) return 0;
  return Math.round(n) / 100;
}

export function isEncryptedValue(value) {
  return typeof value === 'string' && value.startsWith(PREFIX);
}

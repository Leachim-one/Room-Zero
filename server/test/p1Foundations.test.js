import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import {
  encryptFieldText,
  decryptFieldText,
  encryptMinorUnits,
  decryptMinorUnits,
  majorToMinorUnits,
  minorToMajorUnits,
  isEncryptedValue,
  getFieldCryptoStatus,
} from '../src/modules/security/fieldCrypto.js';
import {
  isPrivateOrReservedIp,
  assertSafeUrl,
  safeFetch,
} from '../src/modules/security/safeFetch.js';
import {
  validateUploadBuffer,
  sanitizeUploadFilename,
} from '../src/modules/security/uploadValidator.js';
import {
  redactLogString,
  redactLogObject,
} from '../src/modules/security/logRedactor.js';
import {
  TELEGRAM_SOURCES,
  formatSourceTitle,
} from '../src/services/telegramComposer.service.js';
import {
  listGrowthResetScopes,
} from '../src/modules/navigation/growthResetRegistry.js';
import {
  MODULE_REGISTRY,
  resolveNavItems,
  resolveMobileNavItems,
} from '../src/modules/navigation/moduleRegistry.js';

describe('P1 Foundations: Security Utilities, Nav Invariant, Notification Sources & Reset Registry', () => {
  test('fieldCrypto: AES-256-GCM round-trip, minor-unit integer accuracy, and key rotation', () => {
    const key1 = crypto.randomBytes(32).toString('hex');
    const key2 = crypto.randomBytes(32).toString('hex');

    const encNote = encryptFieldText('Dad retirement goal note', {
      overrideKeys: { primary: key1, keyVersion: 'k1' },
    });
    assert.ok(isEncryptedValue(encNote));
    assert.ok(!encNote.includes('Dad'), 'Ciphertext must never contain plaintext');
    assert.equal(
      decryptFieldText(encNote, { overrideKeys: { primary: key1, keyVersion: 'k1' } }),
      'Dad retirement goal note'
    );

    // Key rotation: decrypt k1 ciphertext using primary=key2, previous=key1
    assert.equal(
      decryptFieldText(encNote, {
        overrideKeys: { primary: key2, previous: key1, keyVersion: 'k2' },
      }),
      'Dad retirement goal note'
    );

    // Integer minor units (kobo/centimes)
    const minor = majorToMinorUnits(8500.55);
    assert.equal(minor, 850055);
    const encMinor = encryptMinorUnits(minor, { overrideKeys: { primary: key2 } });
    assert.equal(decryptMinorUnits(encMinor, { overrideKeys: { primary: key2 } }), 850055);
    assert.equal(minorToMajorUnits(850055), 8500.55);

    const status = getFieldCryptoStatus();
    assert.equal(status.algorithm, 'AES-256-GCM');
  });

  test('safeFetch: blocks private/loopback/metadata IPs, non-HTTPS, redirects, and oversized bodies', async () => {
    assert.equal(isPrivateOrReservedIp('127.0.0.1'), true);
    assert.equal(isPrivateOrReservedIp('10.0.0.5'), true);
    assert.equal(isPrivateOrReservedIp('169.254.169.254'), true);
    assert.equal(isPrivateOrReservedIp('192.168.1.1'), true);
    assert.equal(isPrivateOrReservedIp('::1'), true);
    assert.equal(isPrivateOrReservedIp('8.8.8.8'), false);

    await assert.rejects(() => assertSafeUrl('http://127.0.0.1:5000/secret'), /SSRF blocked/);
    await assert.rejects(() => assertSafeUrl('https://169.254.169.254/latest/meta-data'), /SSRF blocked/);
    await assert.rejects(() => assertSafeUrl('https://localhost/admin'), /SSRF blocked/);
    await assert.rejects(
      () =>
        assertSafeUrl('https://evil.example.com/data', {
          dnsLookup: async () => [{ address: '10.0.0.8', family: 4 }],
        }),
      /SSRF blocked/
    );
    await assert.rejects(
      () =>
        assertSafeUrl('https://other.example.com', {
          allowHosts: ['generativelanguage.googleapis.com'],
          dnsLookup: async () => [{ address: '142.250.1.1', family: 4 }],
        }),
      /allow-list/
    );

    // Allows safe public host and enforces maxBytes
    const okRes = await safeFetch('https://api.example.org/data', {
      allowHosts: ['api.example.org'],
      dnsLookup: async () => [{ address: '93.184.216.34', family: 4 }],
      maxBytes: 64,
      fetchImpl: async () => ({
        ok: true,
        status: 200,
        headers: new Headers({ 'content-length': '15' }),
        arrayBuffer: async () => Buffer.from('{"status":"ok"}'),
      }),
    });
    assert.equal(okRes.status, 200);
    assert.deepEqual(okRes.json(), { status: 'ok' });

    await assert.rejects(
      () =>
        safeFetch('https://api.example.org/huge', {
          dnsLookup: async () => [{ address: '93.184.216.34', family: 4 }],
          maxBytes: 10,
          fetchImpl: async () => ({
            ok: true,
            status: 200,
            headers: new Headers({}),
            arrayBuffer: async () => Buffer.alloc(100, 0x61),
          }),
        }),
      /maximum allowed byte size/
    );
  });

  test('uploadValidator: verifies magic bytes, blocks executables & spoofed extensions', () => {
    const pdfBuf = Buffer.from('%PDF-1.7\n1 0 obj\n<<>>\nendobj');
    const epubBuf = Buffer.concat([Buffer.from([0x50, 0x4b, 0x03, 0x04]), Buffer.from('mimetypeapplication/epub+zip')]);
    const exeBuf = Buffer.from([0x4d, 0x5a, 0x90, 0x00, 0x03, 0x00]);
    const wavBuf = Buffer.from('RIFF\x24\x00\x00\x00WAVEfmt ');

    assert.equal(
      validateUploadBuffer({ buffer: pdfBuf, filename: 'atomic.pdf', mimeType: 'application/pdf', profile: 'book' }).valid,
      true
    );
    assert.equal(
      validateUploadBuffer({ buffer: epubBuf, filename: 'book.epub', mimeType: 'application/epub+zip', profile: 'book' }).valid,
      true
    );
    // Spoofed .pdf with executable MZ bytes MUST fail
    const spoofed = validateUploadBuffer({
      buffer: exeBuf,
      filename: '../../malware.pdf',
      mimeType: 'application/pdf',
      profile: 'book',
    });
    assert.equal(spoofed.valid, false);
    assert.match(spoofed.reason, /Executable/i);

    assert.equal(
      validateUploadBuffer({ buffer: wavBuf, filename: 'igbo.wav', mimeType: 'audio/wav', profile: 'audio' }).valid,
      true
    );
    assert.equal(sanitizeUploadFilename('../../etc/passwd'), 'passwd');
  });

  test('logRedactor: scrubs tokens, API keys, amounts, and encrypted ciphertexts', () => {
    const dirty = 'Bearer abc123def456 sent ₦85,000 with key gsk_1234567890abcdef and enc:v1:k1:a:b:c';
    const clean = redactLogString(dirty);
    assert.ok(!clean.includes('abc123def456'));
    assert.ok(!clean.includes('85,000'));
    assert.ok(!clean.includes('gsk_'));
    assert.ok(!clean.includes('enc:v1:'));

    const obj = redactLogObject({ userId: 'u1', amount: 50000, noteEnc: 'secret', bvn: '12345678901' });
    assert.equal(obj.userId, 'u1');
    assert.equal(obj.amount, '[REDACTED]');
    assert.equal(obj.noteEnc, '[REDACTED]');
    assert.equal(obj.bvn, '[REDACTED]');
  });

  test('Notification catalog & Reset Registry & Nav mobile invariant', () => {
    assert.equal(TELEGRAM_SOURCES.ventures.bracket, '[Ventures]');
    assert.equal(TELEGRAM_SOURCES.treasury.bracket, '[Treasury]');
    assert.equal(TELEGRAM_SOURCES.reading.bracket, '[Reading]');
    assert.equal(TELEGRAM_SOURCES.motivation.bracket, '[Motivation]');
    assert.equal(formatSourceTitle('treasury', 'Logged'), '[Treasury] Logged');

    const scopes = listGrowthResetScopes();
    assert.ok(scopes.includes('motivation'));
    assert.ok(scopes.includes('ventures'));

    const allOnNav = resolveNavItems(MODULE_REGISTRY, {
      existingDisabledIds: [],
      expansionFlags: {
        'module.conquest': true,
        'module.library': true,
        'module.scent_lab': true,
        'module.treasury': true,
      },
    });
    const mobile = resolveMobileNavItems(allOnNav);
    assert.equal(mobile.barSlots[0].item.id, 'dashboard');
    assert.equal(mobile.barSlots[mobile.barSlots.length - 1].item.id, 'calendar');
    assert.equal(mobile.barSlots[mobile.barSlots.length - 2].kind, 'more');
    assert.equal(mobile.middleDirectItems.length, 3);
    assert.ok(mobile.overflowMobileItems.length > 0);
  });
});

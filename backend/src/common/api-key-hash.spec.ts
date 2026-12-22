import { createHash } from 'crypto';
import { API_KEY_PREFIX_LENGTH, generateApiKey, hashApiKey } from './api-key-hash';

describe('hashApiKey', () => {
  it('is the SHA-256 hex digest of the UTF-8 key (matches the SQL backfill)', () => {
    const raw = 'gml-sk-live_0123456789abcdef';
    expect(hashApiKey(raw)).toBe(createHash('sha256').update(raw, 'utf8').digest('hex'));
    expect(hashApiKey(raw)).toMatch(/^[0-9a-f]{64}$/);
  });

  it('gives different digests for different keys', () => {
    expect(hashApiKey('gml-sk-live_a')).not.toBe(hashApiKey('gml-sk-live_b'));
  });
});

describe('generateApiKey', () => {
  it('builds test and live keys with a display prefix and the hash of the full key', () => {
    for (const type of ['TEST', 'LIVE'] as const) {
      const key = generateApiKey(type);
      expect(key.raw).toMatch(type === 'TEST' ? /^gml-sk-test_[0-9a-f]{48}$/ : /^gml-sk-live_[0-9a-f]{48}$/);
      expect(key.keyPrefix).toBe(key.raw.slice(0, API_KEY_PREFIX_LENGTH));
      expect(key.keyHash).toBe(hashApiKey(key.raw));
      expect(key.keyHash).not.toContain(key.raw);
    }
  });

  it('never repeats a key', () => {
    expect(generateApiKey('LIVE').raw).not.toBe(generateApiKey('LIVE').raw);
  });
});

import { createHash, randomBytes } from 'crypto';

/** Characters of the raw key kept for display, e.g. "gml-sk-live_1a2b3c4d". */
export const API_KEY_PREFIX_LENGTH = 20;

/**
 * SHA-256 hex digest of a raw GateML API key.
 *
 * Only this digest is stored. Keys are 24 random bytes, so a fast hash is
 * enough: there is nothing to brute-force that a slow hash would protect.
 * Migration 20261222000000_hash_api_keys computes the same digest in SQL
 * (encode(sha256(convert_to(key, 'UTF8')), 'hex')) for keys issued earlier.
 */
export function hashApiKey(raw: string): string {
  return createHash('sha256').update(raw, 'utf8').digest('hex');
}

export interface GeneratedApiKey {
  /** The full key. Return it to the user once and never store it. */
  raw:       string;
  keyPrefix: string;
  keyHash:   string;
}

export function generateApiKey(type: 'TEST' | 'LIVE'): GeneratedApiKey {
  const raw = `gml-sk-${type === 'TEST' ? 'test' : 'live'}_${randomBytes(24).toString('hex')}`;
  return { raw, keyPrefix: raw.slice(0, API_KEY_PREFIX_LENGTH), keyHash: hashApiKey(raw) };
}

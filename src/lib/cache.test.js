/**
 * Tests: TTL freshness and author-map fallback.
 */

import { describe, expect, it } from 'vitest';
import { isCacheFresh, resolveAuthorMapFallback } from './cache.js';

describe('isCacheFresh', () => {
  it('is false when timestamp is 0 / empty', () => {
    expect(isCacheFresh(0, 1000, 5000)).toBe(false);
  });

  it('is true inside the TTL window', () => {
    expect(isCacheFresh(4000, 2000, 5000)).toBe(true);
  });

  it('is false once TTL expires', () => {
    expect(isCacheFresh(2000, 2000, 5000)).toBe(false);
  });
});

describe('resolveAuthorMapFallback', () => {
  it('returns the cached map when present', () => {
    expect(resolveAuthorMapFallback({ a: 'Alice' })).toEqual({ a: 'Alice' });
  });

  it('returns empty object when cache is missing', () => {
    expect(resolveAuthorMapFallback(null)).toEqual({});
    expect(resolveAuthorMapFallback(undefined)).toEqual({});
  });
});

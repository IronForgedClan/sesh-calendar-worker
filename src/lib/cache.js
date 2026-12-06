/**
 * TTL and fallback helpers for the in-memory author map and events caches in src/index.js.
 */

/**
 * @param {number} timestamp - Epoch ms when the cache was filled (0 = empty).
 * @param {number} ttlMs
 * @param {number} [now]
 * @returns {boolean}
 */
export function isCacheFresh(timestamp, ttlMs, now = Date.now()) {
  return Boolean(timestamp) && now - timestamp < ttlMs;
}

/**
 * Prefer the last good author map; otherwise an empty object (never a hardcoded list).
 *
 * @param {Record<string, string>|null|undefined} cached
 * @returns {Record<string, string>}
 */
export function resolveAuthorMapFallback(cached) {
  return cached && typeof cached === 'object' ? cached : {};
}

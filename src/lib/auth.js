/**
 * Auth check for POST /sync. Called by src/index.js.
 */

/**
 * Validates manual sync requests with optional shared secret protection.
 *
 * Security model:
 * - If SYNC_SECRET and/or SERVICE_KEY are configured, at least one must match.
 * - If neither is configured, manual sync is open (kept so an unconfigured deploy still works).
 *
 * @param {Request} request
 * @param {Record<string, string>} env
 * @returns {boolean}
 */
export function isAuthorizedManualSyncRequest(request, env) {
  const syncSecret = String(env.SYNC_SECRET || '').trim();
  const serviceKey = String(env.SERVICE_KEY || '').trim();
  if (!syncSecret && !serviceKey) {
    return true;
  }

  const authHeader = String(request.headers.get('Authorization') || '').trim();
  const bearerToken = authHeader.toLowerCase().startsWith('bearer ')
    ? authHeader.slice(7).trim()
    : '';
  const providedSyncSecret = String(request.headers.get('X-Sync-Secret') || '').trim();
  const providedServiceKey = String(request.headers.get('X-Service-Key') || '').trim();

  const hasValidSyncSecret =
    Boolean(syncSecret) && (providedSyncSecret === syncSecret || bearerToken === syncSecret);
  const hasValidServiceKey = Boolean(serviceKey) && providedServiceKey === serviceKey;

  return hasValidSyncSecret || hasValidServiceKey;
}

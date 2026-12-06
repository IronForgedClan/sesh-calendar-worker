/**
 * Tests: POST /sync authorization (SYNC_SECRET / SERVICE_KEY).
 */

import { describe, expect, it } from 'vitest';
import { isAuthorizedManualSyncRequest } from './auth.js';

function req(headers = {}) {
  return new Request('https://example.test/sync', {
    method: 'POST',
    headers,
  });
}

describe('isAuthorizedManualSyncRequest', () => {
  it('allows sync when no secrets are configured', () => {
    expect(isAuthorizedManualSyncRequest(req(), {})).toBe(true);
  });

  it('accepts X-Sync-Secret or Bearer when SYNC_SECRET is set', () => {
    const env = { SYNC_SECRET: 's3cret' };
    expect(isAuthorizedManualSyncRequest(req({ 'X-Sync-Secret': 's3cret' }), env)).toBe(true);
    expect(isAuthorizedManualSyncRequest(req({ Authorization: 'Bearer s3cret' }), env)).toBe(true);
    expect(isAuthorizedManualSyncRequest(req({ 'X-Sync-Secret': 'nope' }), env)).toBe(false);
  });

  it('accepts X-Service-Key when SERVICE_KEY is set', () => {
    const env = { SERVICE_KEY: 'svc' };
    expect(isAuthorizedManualSyncRequest(req({ 'X-Service-Key': 'svc' }), env)).toBe(true);
    expect(isAuthorizedManualSyncRequest(req(), env)).toBe(false);
  });
});

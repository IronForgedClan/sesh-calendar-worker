/**
 * Tests: /health payload matches version.json.
 */

import { describe, expect, it } from 'vitest';
import { APP_NAME, APP_VERSION, healthPayload } from './meta.js';
import versionInfo from '../../version.json';

describe('worker meta / health payload', () => {
  it('matches version.json', () => {
    expect(APP_NAME).toBe(versionInfo.name);
    expect(APP_VERSION).toBe(versionInfo.version);
  });

  it('advertises healthy status with service + version', () => {
    expect(healthPayload()).toEqual({
      status: 'healthy',
      service: versionInfo.name,
      version: versionInfo.version,
    });
  });
});

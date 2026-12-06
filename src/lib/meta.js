/**
 * Worker name and version from version.json, for /health and /status in src/index.js.
 */

import versionInfo from '../../version.json';

export const APP_NAME = versionInfo.name;
export const APP_VERSION = versionInfo.version;

/** Shape advertised by GET /health (minus timestamp). */
export function healthPayload() {
  return {
    status: 'healthy',
    service: APP_NAME,
    version: APP_VERSION,
  };
}

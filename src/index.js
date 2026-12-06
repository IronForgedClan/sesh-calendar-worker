/**
 * Worker entry: a cron every 2 hours syncs sesh.fyi events into a Google Sheet via the
 * ironforged-services gateway at IF_API_ORIGIN (only SERVICE_KEY is held here). Also serves /events
 * (public calendar JSON, consumed by the staff calendar and the plugin events feed), /sync, /status,
 * /health and /config.
 */

import { APP_NAME, APP_VERSION, healthPayload } from './lib/meta.js';
import { isCacheFresh, resolveAuthorMapFallback } from './lib/cache.js';
import { getCalendarRangeForMonth } from './lib/calendarRange.js';
import {
  parseEvents,
  applyResolvedHosts,
  eventsToRows,
  dedupeAndSortEvents,
} from './lib/events.js';
import { isAuthorizedManualSyncRequest } from './lib/auth.js';

// =========================
// Author Map
// =========================
// Host names come exclusively from the website DB via the API's /sesh-author-map
// endpoint (users.rsn / clan_members / Iron Forged nicknames, then Discord
// fallbacks). There is intentionally no hardcoded fallback list — if the API is
// unreachable we reuse the last good map, or an empty map so unresolved hosts
// show their raw ID rather than stale names.

let cachedAuthorMap = null;
let cacheTimestamp = 0;
const CACHE_TTL = 5 * 60 * 1000; // 5 minutes

// sesh.fyi is slow (two upstream calls per request), so /events is memoized per isolate and
// also cached at the Cloudflare edge (see the /events handler).
let cachedEventsPayload = null;
let cachedEventsTimestamp = 0;
const EVENTS_CACHE_TTL = 2 * 60 * 1000; // 2 minutes
const EVENTS_EDGE_MAX_AGE = 120; // seconds; matches EVENTS_CACHE_TTL

/** fetch() that aborts after timeoutMs so a hung upstream cannot stall the cron. */
async function fetchWithTimeout(url, options = {}, timeoutMs = 10000) {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const response = await fetch(url, {
      ...options,
      signal: controller.signal,
    });
    return response;
  } finally {
    clearTimeout(timeoutId);
  }
}

/**
 * Fetch the author map (Discord ID -> host name) from the API.
 * The website users DB is the sole source of truth. If the API is unavailable,
 * reuse the last successfully cached map, or an empty map when we have none —
 * there is no hardcoded fallback list.
 */
async function getAuthorMap(env) {
  if (cachedAuthorMap && isCacheFresh(cacheTimestamp, CACHE_TTL)) {
    return cachedAuthorMap;
  }

  const apiUrl = env.IF_API_ORIGIN;

  try {
    const response = await fetchWithTimeout(
      `${apiUrl}/sesh-author-map`,
      {
        headers: {
          Accept: 'application/json',
          'X-Service-Key': env.SERVICE_KEY,
        },
      },
      15000,
    );

    if (response.ok) {
      const data = await response.json();
      if (data.authors && Object.keys(data.authors).length > 0) {
        cachedAuthorMap = data.authors;
        cacheTimestamp = Date.now();
        console.log(`Loaded ${Object.keys(data.authors).length} authors from API`);
        return cachedAuthorMap;
      }
    }

    console.warn('Failed to fetch author map from API; reusing last cached map (or empty)');
    return resolveAuthorMapFallback(cachedAuthorMap);
  } catch (err) {
    console.warn(`Error fetching author map: ${err.message}; reusing last cached map (or empty)`);
    return resolveAuthorMapFallback(cachedAuthorMap);
  }
}

/**
 * Resolves Discord host IDs against the cached Iron Forged / clan / users tables.
 *
 * @param {Record<string, string>} env
 * @param {string[]} discordIds
 * @returns {Promise<Record<string, string>>}
 */
async function resolveHostsFromCache(env, discordIds) {
  const ids = [...new Set((discordIds || []).map((id) => String(id || '').trim()).filter(Boolean))];
  if (ids.length === 0) return {};

  const apiUrl = env.IF_API_ORIGIN;
  const response = await fetchWithTimeout(
    `${apiUrl}/internal/sesh-hosts/resolve`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        'X-Service-Key': env.SERVICE_KEY,
      },
      body: JSON.stringify({ discord_ids: ids }),
    },
    15000,
  );

  if (!response.ok) {
    const errorText = await response.text();
    throw new Error(`Host resolve failed: ${response.status} ${errorText.slice(0, 200)}`);
  }

  const data = await response.json();
  return data.hosts && typeof data.hosts === 'object' ? data.hosts : {};
}

/**
 * Parses sesh payloads, then replaces Discord IDs with cached RSNs.
 *
 * @param {Record<string, string>} env
 * @param {string} currentMonthJson
 * @param {string} nextMonthJson
 * @returns {Promise<{ events: object[], hostMap: Record<string, string> }>}
 */
async function assembleNamedEvents(env, currentMonthJson, nextMonthJson) {
  const events = dedupeAndSortEvents([
    ...parseEvents(currentMonthJson),
    ...parseEvents(nextMonthJson),
  ]);
  const authorIds = events.map((event) => event.authorId).filter(Boolean);

  try {
    const hostMap = await resolveHostsFromCache(env, authorIds);
    return { events: applyResolvedHosts(events, hostMap), hostMap };
  } catch (err) {
    console.warn(`Targeted host lookup failed (${err.message}); falling back to author map`);
    const hostMap = await getAuthorMap(env);
    return { events: applyResolvedHosts(events, hostMap), hostMap };
  }
}

// =========================
// Google Sheets (via Gateway)
// =========================

/** Replaces the sheet's contents through the gateway, so no Google credentials live here. */
async function writeToGoogleSheets(env, spreadsheetId, sheetName, rows) {
  const apiUrl = env.IF_API_ORIGIN;

  const response = await fetchWithTimeout(
    `${apiUrl}/internal/sheets/write`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Service-Key': env.SERVICE_KEY,
      },
      body: JSON.stringify({
        spreadsheet_id: spreadsheetId,
        sheet_name: sheetName,
        rows: rows,
        clear_first: true,
      }),
    },
    60000,
  );

  if (!response.ok) {
    const error = await response.text();
    throw new Error(`Failed to write to sheets via gateway: ${error}`);
  }

  return response.json();
}

// =========================
// Sesh API
// =========================

/** Raw sesh.fyi tRPC calendar.view body for one calendar month. */
async function fetchSeshEventsForMonth(guildId, monthOffset = 0) {
  const { start, end } = getCalendarRangeForMonth(monthOffset);

  const payload = {
    0: {
      guild_id: guildId,
      range: { begin: start, end: end },
    },
  };

  const url = `https://sesh.fyi/trpc/calendar.view?batch=1&input=${encodeURIComponent(JSON.stringify(payload))}`;

  const response = await fetchWithTimeout(
    url,
    {
      headers: {
        'User-Agent': 'Mozilla/5.0',
        Accept: '*/*',
      },
    },
    15000,
  );

  if (!response.ok) {
    throw new Error(`Sesh API error: ${response.status}`);
  }

  return response.text();
}

/** Current and next month as two requests: sesh.fyi misbehaves on large date ranges. */
async function fetchSeshEvents(guildId) {
  const results = await Promise.allSettled([
    fetchSeshEventsForMonth(guildId, 0),
    fetchSeshEventsForMonth(guildId, 1),
  ]);

  const currentMonthJson = results[0].status === 'fulfilled' ? results[0].value : '';
  const nextMonthJson = results[1].status === 'fulfilled' ? results[1].value : '';

  if (results[0].status === 'rejected') {
    console.error('Failed to fetch current month:', results[0].reason);
  }
  if (results[1].status === 'rejected') {
    console.error('Failed to fetch next month:', results[1].reason);
  }

  if (!currentMonthJson && !nextMonthJson) {
    throw new Error('Failed to fetch events from both months');
  }

  return { currentMonthJson, nextMonthJson };
}

/** The /events response body: deduplicated, sorted events with hosts resolved. */
async function buildEventsPayload(env) {
  const { currentMonthJson, nextMonthJson } = await fetchSeshEvents(env.GUILD_ID);
  const { events } = await assembleNamedEvents(env, currentMonthJson, nextMonthJson);

  return {
    success: true,
    events,
    count: events.length,
    timestamp: new Date().toISOString(),
  };
}

// =========================
// Main Sync Function
// =========================

/** One full sync (sesh.fyi -> sheet). Never throws: failures come back as { success: false }. */
async function syncCalendar(env) {
  const startTime = Date.now();

  try {
    console.log('Fetching events from sesh.fyi...');
    const { currentMonthJson, nextMonthJson } = await fetchSeshEvents(env.GUILD_ID);
    const { events, hostMap } = await assembleNamedEvents(env, currentMonthJson, nextMonthJson);

    console.log(`Found ${events.length} events; resolved ${Object.keys(hostMap).length} hosts`);

    console.log('Writing to Google Sheets via gateway...');
    const rows = eventsToRows(events);
    await writeToGoogleSheets(env, env.SPREADSHEET_ID, env.SHEET_NAME, rows);

    const duration = Date.now() - startTime;
    console.log(`Sync complete in ${duration}ms`);

    return {
      success: true,
      eventsCount: events.length,
      authorCount: Object.keys(hostMap).length,
      duration,
      timestamp: new Date().toISOString(),
    };
  } catch (error) {
    console.error('Sync failed:', error);
    return {
      success: false,
      error: error.message,
      duration: Date.now() - startTime,
      timestamp: new Date().toISOString(),
    };
  }
}

// =========================
// Worker Entry Points
// =========================

const jsonResponse = (body, headers, status = 200) =>
  new Response(JSON.stringify(body), { status, headers });

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);

    const corsHeaders = {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type, Authorization, X-Service-Key, X-Sync-Secret',
      'Content-Type': 'application/json',
    };

    if (request.method === 'OPTIONS') {
      return new Response(null, { headers: corsHeaders });
    }

    if (url.pathname === '/health') {
      return jsonResponse({ ...healthPayload(), timestamp: new Date().toISOString() }, corsHeaders);
    }

    if (url.pathname === '/status' || url.pathname === '/') {
      return jsonResponse(
        {
          worker: APP_NAME,
          status: 'online',
          version: APP_VERSION,
          endpoints: {
            'GET /': 'Status',
            'GET /health': 'Health check',
            'GET /status': 'Status',
            'POST /sync': 'Trigger manual sync',
            'GET /config': 'View current configuration',
          },
          timestamp: new Date().toISOString(),
        },
        corsHeaders,
      );
    }

    if (url.pathname === '/config') {
      return jsonResponse(
        {
          guildId: env.GUILD_ID,
          spreadsheetId: env.SPREADSHEET_ID,
          sheetName: env.SHEET_NAME,
          apiUrl: env.IF_API_ORIGIN,
          serviceKeyConfigured: !!env.SERVICE_KEY,
          architecture: 'gateway-pattern',
        },
        corsHeaders,
      );
    }

    if (url.pathname === '/events') {
      const cachedHeaders = {
        ...corsHeaders,
        'Cache-Control': `public, max-age=${EVENTS_EDGE_MAX_AGE}`,
      };

      if (cachedEventsPayload && isCacheFresh(cachedEventsTimestamp, EVENTS_CACHE_TTL)) {
        return jsonResponse(cachedEventsPayload, { ...cachedHeaders, 'X-Cache': 'memory' });
      }

      const cache = caches.default;
      const cacheKey = new Request(new URL('/events', request.url).toString());
      const edgeHit = await cache.match(cacheKey);
      if (edgeHit) {
        return edgeHit;
      }

      try {
        const payload = await buildEventsPayload(env);
        cachedEventsPayload = payload;
        cachedEventsTimestamp = Date.now();

        const response = jsonResponse(payload, { ...cachedHeaders, 'X-Cache': 'miss' });
        ctx.waitUntil(cache.put(cacheKey, response.clone()));
        return response;
      } catch (error) {
        return jsonResponse(
          { success: false, error: error.message, events: [], timestamp: new Date().toISOString() },
          corsHeaders,
          500,
        );
      }
    }

    if (url.pathname === '/sync' && request.method === 'POST') {
      if (!isAuthorizedManualSyncRequest(request, env)) {
        return jsonResponse({ error: 'Unauthorized' }, corsHeaders, 401);
      }

      const result = await syncCalendar(env);
      return jsonResponse(result, corsHeaders, result.success ? 200 : 500);
    }

    return jsonResponse({ error: 'Not found' }, corsHeaders, 404);
  },

  async scheduled(event, env, _ctx) {
    console.log(`Cron triggered at ${event.scheduledTime}`);
    const result = await syncCalendar(env);
    console.log('Scheduled sync result:', result);
  },
};

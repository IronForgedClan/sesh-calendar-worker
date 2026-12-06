/**
 * Parses sesh.fyi payloads and shapes events into sheet rows. Called by src/index.js.
 */

/**
 * Reads a Discord snowflake from a sesh native_event without number coercion.
 *
 * @param {object} event
 * @returns {string}
 */
export function extractAuthorId(event) {
  const raw = event?.author_id ?? event?.author?.id ?? event?.author?.discord_id ?? '';
  return String(raw ?? '').trim();
}

/**
 * Parse events from a sesh.fyi tRPC calendar.view JSON body.
 *
 * @param {string} rawJson
 * @param {Record<string, string>} [authorMap]
 * @returns {Array<{title:string,startTime:string,endTime:string,location:string,description:string,authorId:string,postedBy:string,url:string}>}
 */
export function parseEvents(rawJson, authorMap = {}) {
  try {
    const parsedResponse = JSON.parse(rawJson);
    const nativeEvents = parsedResponse?.[0]?.result?.data?.native_events;
    if (!Array.isArray(nativeEvents)) {
      return [];
    }

    const events = [];
    for (const event of nativeEvents) {
      const authorId = extractAuthorId(event);
      events.push({
        title: event?.name || '',
        startTime: event?.start_time_str || '',
        endTime: event?.end_time_str || '',
        location: event?.location || '',
        description: event?.description || '',
        authorId,
        postedBy: authorMap[authorId] || authorId || 'Unknown',
        url: event?.url || event?.event_url || event?.dashboard_url || '',
      });
    }
    return events;
  } catch (error) {
    console.error('Failed to parse sesh response JSON:', error);
    return [];
  }
}

/**
 * Overwrites Host names from a Discord ID → RSN map.
 *
 * @param {Array<{authorId?: string, postedBy?: string}>} events
 * @param {Record<string, string>} hostMap
 * @returns {typeof events}
 */
export function applyResolvedHosts(events, hostMap) {
  const map = hostMap && typeof hostMap === 'object' ? hostMap : {};
  return events.map((event) => {
    const authorId = String(event?.authorId || '').trim();
    const resolved = authorId ? map[authorId] : '';
    return {
      ...event,
      postedBy: resolved || event.postedBy || authorId || 'Unknown',
    };
  });
}

/**
 * Split ISO datetime into date and time (UTC).
 *
 * @param {string} raw
 * @returns {{ date: string, time: string }}
 */
export function splitDateTime(raw) {
  if (!raw) return { date: '', time: '' };
  try {
    const dt = new Date(raw);
    return {
      date: dt.toISOString().substring(0, 10),
      time: dt.toISOString().substring(11, 16),
    };
  } catch {
    return { date: raw, time: '' };
  }
}

/**
 * Convert events to sheet rows (header + data).
 *
 * @param {Array<{title:string,description:string,startTime:string,endTime:string,postedBy:string,location:string,url:string}>} events
 * @returns {string[][]}
 */
export function eventsToRows(events) {
  const rows = [
    ['Event Name', 'Description', 'Date', 'Start Time', 'End Time', 'Host', 'Location', 'URL'],
  ];

  for (const ev of events) {
    const { date, time: startTime } = splitDateTime(ev.startTime);
    const { time: endTime } = splitDateTime(ev.endTime);

    rows.push([
      ev.title,
      ev.description,
      date,
      startTime,
      endTime,
      ev.postedBy,
      ev.location,
      ev.url,
    ]);
  }

  return rows;
}

/**
 * Deduplicate by title|startTime and sort ascending by startTime.
 *
 * @param {Array<{title:string,startTime:string}>} events
 * @returns {typeof events}
 */
export function dedupeAndSortEvents(events) {
  const seenEvents = new Set();
  const out = [];
  for (const event of events) {
    const key = `${event.title}|${event.startTime}`;
    if (!seenEvents.has(key)) {
      seenEvents.add(key);
      out.push(event);
    }
  }
  out.sort((a, b) => new Date(a.startTime) - new Date(b.startTime));
  return out;
}

/**
 * Tests: Parsing, host resolution, dedupe and sheet rows.
 */

import { describe, expect, it } from 'vitest';
import {
  parseEvents,
  extractAuthorId,
  applyResolvedHosts,
  splitDateTime,
  eventsToRows,
  dedupeAndSortEvents,
} from './events.js';

describe('parseEvents', () => {
  it('maps native_events and resolves author names', () => {
    const raw = JSON.stringify([
      {
        result: {
          data: {
            native_events: [
              {
                name: 'Boss night',
                author_id: '111',
                start_time_str: '2026-03-10T18:00:00.000Z',
                end_time_str: '2026-03-10T20:00:00.000Z',
                location: 'Discord',
                description: 'Bring gear',
                url: 'https://example.com/e/1',
              },
            ],
          },
        },
      },
    ]);
    const events = parseEvents(raw, { 111: 'Bob' });
    expect(events).toHaveLength(1);
    expect(events[0].title).toBe('Boss night');
    expect(events[0].postedBy).toBe('Bob');
  });

  it('resolves numeric author_id against string map keys', () => {
    const raw = JSON.stringify([
      {
        result: {
          data: {
            native_events: [{ name: 'Raid', author_id: 111 }],
          },
        },
      },
    ]);
    expect(parseEvents(raw, { 111: 'HostRsn' })[0].postedBy).toBe('HostRsn');
  });

  it('returns [] for invalid JSON or missing native_events', () => {
    expect(parseEvents('not-json', {})).toEqual([]);
    expect(parseEvents('{}', {})).toEqual([]);
  });

  it('keeps authorId so a later cache lookup can replace the snowflake', () => {
    const raw = JSON.stringify([
      {
        result: {
          data: {
            native_events: [{ name: 'Raid', author_id: '402576224800473098' }],
          },
        },
      },
    ]);
    const events = parseEvents(raw);
    expect(events[0].authorId).toBe('402576224800473098');
    expect(events[0].postedBy).toBe('402576224800473098');
    expect(applyResolvedHosts(events, { '402576224800473098': 'Sycamonia' })[0].postedBy).toBe(
      'Sycamonia',
    );
  });
});

describe('extractAuthorId', () => {
  it('prefers author_id and stringifies without dropping digits', () => {
    expect(extractAuthorId({ author_id: '402576224800473098' })).toBe('402576224800473098');
    expect(extractAuthorId({ author: { id: '111' } })).toBe('111');
  });
});

describe('splitDateTime', () => {
  it('splits ISO strings into UTC date + HH:MM', () => {
    expect(splitDateTime('2026-03-10T18:30:00.000Z')).toEqual({
      date: '2026-03-10',
      time: '18:30',
    });
  });

  it('handles empty input', () => {
    expect(splitDateTime('')).toEqual({ date: '', time: '' });
  });
});

describe('eventsToRows', () => {
  it('includes a header row then one row per event', () => {
    const rows = eventsToRows([
      {
        title: 'A',
        description: 'd',
        startTime: '2026-03-10T18:00:00.000Z',
        endTime: '2026-03-10T19:00:00.000Z',
        postedBy: 'Host',
        location: 'Here',
        url: 'https://x',
      },
    ]);
    expect(rows[0][0]).toBe('Event Name');
    expect(rows).toHaveLength(2);
    expect(rows[1][0]).toBe('A');
    expect(rows[1][5]).toBe('Host');
  });
});

describe('dedupeAndSortEvents', () => {
  it('dedupes by title|startTime and sorts ascending', () => {
    const out = dedupeAndSortEvents([
      { title: 'B', startTime: '2026-03-11T12:00:00.000Z' },
      { title: 'A', startTime: '2026-03-10T12:00:00.000Z' },
      { title: 'A', startTime: '2026-03-10T12:00:00.000Z' },
    ]);
    expect(out).toHaveLength(2);
    expect(out[0].title).toBe('A');
    expect(out[1].title).toBe('B');
  });
});

import { describe, it, expect } from 'vitest';
import { nextDate, upcomingHolidays, calendarFile } from '../src/lib/utils/holidays.js';

const day = (date) => [date.getFullYear(), date.getMonth() + 1, date.getDate()];

describe('holidays', () => {
  it('finds the next date, today included', () => {
    const now = new Date(2026, 11, 29, 23, 30);
    expect(day(nextDate({ month: 12, day: 29 }, now))).toEqual([2026, 12, 29]);
    expect(day(nextDate({ month: 12, day: 28 }, now))).toEqual([2027, 12, 28]);
    expect(day(nextDate({ month: 1, day: 1 }, now))).toEqual([2027, 1, 1]);
  });

  it('celebrates 29 February on the 28th in other years', () => {
    expect(day(nextDate({ month: 2, day: 29 }, new Date(2027, 0, 1)))).toEqual([2027, 2, 28]);
    expect(day(nextDate({ month: 2, day: 29 }, new Date(2027, 2, 1)))).toEqual([2028, 2, 29]);
  });

  it('sorts holidays of all users by the days left', () => {
    const users = [
      { name: 'A', holidays: [{ id: 1, month: 7, day: 1 }] },
      { name: 'B', holidays: [{ id: 2, month: 1, day: 5 }] },
      { name: 'C' },
    ];
    const list = upcomingHolidays(users, new Date(2026, 11, 29, 12));
    expect(list.map(({ id, days }) => [id, days])).toEqual([
      [2, 7],
      [1, 184],
    ]);
  });

  it('writes a calendar file with yearly events and a reminder', () => {
    const file = calendarFile(
      [
        { id: 3, month: 2, day: 29, summary: 'A; B, C', url: 'https://example.test/#/a' },
        {
          id: 4,
          month: 5,
          day: 7,
          summary: 'День рождения '.repeat(8),
          url: 'https://example.test/',
        },
      ],
      new Date(Date.UTC(2026, 11, 29, 12))
    );
    expect(file).toContain(
      'DTSTART;VALUE=DATE:20270228\r\nRRULE:FREQ=YEARLY;BYMONTH=2;BYMONTHDAY=-1'
    );
    expect(file).toContain('DTSTAMP:20261229T120000Z');
    expect(file).toContain('SUMMARY:A\\; B\\, C');
    expect(file).toContain('TRIGGER:-P14D');
    const lines = file.split('\r\n');
    for (const line of lines) expect(new TextEncoder().encode(line).length).toBeLessThanOrEqual(75);
    expect(file.replace(/\r\n /g, '')).toContain(`SUMMARY:${'День рождения '.repeat(8)}\r\n`);
  });
});

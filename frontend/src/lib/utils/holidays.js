const DAY_MS = 24 * 60 * 60 * 1000;

/** 29 February is celebrated on the 28th in other years. */
function dateInYear(year, { month, day }) {
  const lastDay = new Date(year, month, 0).getDate();
  return new Date(year, month - 1, Math.min(day, lastDay));
}

/** The next time this yearly date comes, today included. */
export function nextDate(holiday, now = new Date()) {
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const date = dateInYear(today.getFullYear(), holiday);
  return date < today ? dateInYear(today.getFullYear() + 1, holiday) : date;
}

/** Holidays of these users, the nearest first. */
export function upcomingHolidays(users, now = new Date()) {
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  return users
    .flatMap((user) =>
      (user.holidays || []).map((holiday) => {
        const date = nextDate(holiday, now);
        // Rounded: a day is 23 or 25 hours long when the clocks change.
        const days = Math.round((date.getTime() - today.getTime()) / DAY_MS);
        return { ...holiday, user, date, days };
      })
    )
    .sort((a, b) => a.days - b.days || a.user.name.localeCompare(b.user.name));
}

const two = (value) => String(value).padStart(2, '0');
const escapeText = (text) =>
  text.replace(/[\\;,]/g, (char) => `\\${char}`).replace(/\r?\n/g, '\\n');

/** iCalendar allows 75 bytes in a line; longer lines continue after a space. */
function fold(line) {
  const encoder = new TextEncoder();
  let result = '';
  let bytes = 0;
  for (const char of line) {
    const size = encoder.encode(char).length;
    if (bytes + size > 73) {
      result += '\r\n ';
      bytes = 1;
    }
    result += char;
    bytes += size;
  }
  return result;
}

/**
 * Yearly events with a reminder two weeks before, for the calendar of the phone.
 * The UID stays the same, so adding the file again does not make duplicates
 * in calendars that support it.
 * @param {{ id: number, month: number, day: number, summary: string, url: string }[]} holidays
 */
export function calendarFile(holidays, now = new Date()) {
  const stamp = now.toISOString().replace(/[-:]/g, '').replace(/\.\d+/, '');
  const events = holidays.flatMap(({ id, month, day, summary, url }) => {
    const date = nextDate({ month, day }, now);
    const leapDay = month === 2 && day === 29;
    return [
      'BEGIN:VEVENT',
      `UID:holiday-${id}@wishlist`,
      `DTSTAMP:${stamp}`,
      `DTSTART;VALUE=DATE:${date.getFullYear()}${two(date.getMonth() + 1)}${two(date.getDate())}`,
      `RRULE:FREQ=YEARLY${leapDay ? ';BYMONTH=2;BYMONTHDAY=-1' : ''}`,
      `SUMMARY:${escapeText(summary)}`,
      `URL:${url}`,
      'TRANSP:TRANSPARENT',
      'BEGIN:VALARM',
      'ACTION:DISPLAY',
      `DESCRIPTION:${escapeText(summary)}`,
      'TRIGGER:-P14D',
      'END:VALARM',
      'END:VEVENT',
    ];
  });
  return (
    ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Wishlist//Holidays//EN', ...events]
      .concat('END:VCALENDAR')
      .map(fold)
      .join('\r\n') + '\r\n'
  );
}

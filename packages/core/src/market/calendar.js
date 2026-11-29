// Trading-calendar helpers shared by web, mobile and API. Dates are ISO strings (YYYY-MM-DD) in Vietnam time.

// FR-M2-03: adds trading days to an ISO date, skipping weekends and exchange holidays (from /market/status).
export function addTradingDays(isoDate, days, holidays = []) {
  if (!isoDate) return null;
  const closed = new Set(holidays);
  const date = new Date(`${isoDate}T00:00:00Z`);
  let left = days;
  while (left > 0) {
    date.setUTCDate(date.getUTCDate() + 1);
    const iso = date.toISOString().slice(0, 10);
    if (date.getUTCDay() !== 0 && date.getUTCDay() !== 6 && !closed.has(iso)) left -= 1;
  }
  return date.toISOString().slice(0, 10);
}

// FR-M4-06 cut-off: an article published at or after 15:00 (ICT) counts for the next day.
export function newsSession(publishedAt) {
  const parts = Object.fromEntries(new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Ho_Chi_Minh', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', hourCycle: 'h23' })
    .formatToParts(new Date(publishedAt)).map((part) => [part.type, part.value]));
  const day = `${parts.year}-${parts.month}-${parts.day}`;
  if (Number(parts.hour) < 15) return day;
  const next = new Date(`${day}T00:00:00Z`);
  next.setUTCDate(next.getUTCDate() + 1);
  return next.toISOString().slice(0, 10);
}

// Confirmed trading calendar (spec 2026-11-29-market-calendar-coverage, section 3). A Calendar is
// { days, inferred, names, ranges, confirmedThrough, version, exceptions }: `days` are closures with a notice, `inferred`
// weekdays without a VN-Index session and without a notice, `ranges` the merged range both exchanges confirmed.
const nextDay = (iso) => new Date(Date.parse(`${iso}T00:00:00Z`) + 86_400_000).toISOString().slice(0, 10);

export function mergeRanges(list) {
  const out = [];
  for (const r of [...list].sort((a, b) => a.from.localeCompare(b.from))) {
    const last = out.at(-1);
    if (last && nextDay(last.to) >= r.from) { if (r.to > last.to) last.to = r.to; } else out.push({ from: r.from, to: r.to });
  }
  return out;
}

export function intersectRanges(a, b) {
  const out = [];
  for (const x of a) for (const y of b) {
    const from = x.from > y.from ? x.from : y.from;
    const to = x.to < y.to ? x.to : y.to;
    if (from <= to) out.push({ from, to });
  }
  return mergeRanges(out);
}

export function confirmedThroughFrom(ranges, today) {
  return ranges.find((r) => r.from <= today && today <= r.to)?.to ?? null;
}

// VN has no weekend sessions; an announced weekend session would need an "open" exception list.
export function dayStatus(iso, calendar) {
  const weekday = new Date(`${iso}T00:00:00Z`).getUTCDay();
  if (weekday === 0 || weekday === 6 || calendar.days?.includes(iso)) return 'closed';
  if (calendar.inferred?.includes(iso)) return 'unknown';
  return (calendar.ranges ?? []).some((r) => r.from <= iso && iso <= r.to) ? 'scheduled_session' : 'unknown';
}

// Counts n sessions after `from`, checking every day on the way; stops at the first day the calendar cannot vouch for.
export function addTradingSessions(from, n, calendar) {
  let day = from;
  for (let left = n; left > 0;) {
    day = nextDay(day);
    const status = dayStatus(day, calendar);
    if (status === 'unknown') return { status: 'calendar_incomplete', firstUnknownDate: day };
    if (status === 'scheduled_session') left -= 1;
  }
  return { status: 'ok', date: day };
}

// Due date of a band: the n-th session after its data date (AI_Core targets the h-th session, so the date is a label).
export function forecastTarget({ dataDate, sessions, calendar, exceptions = [] }) {
  const calendarVersion = calendar.version;
  if (!dataDate) return { date: null, status: 'calendar_incomplete', firstUnknownDate: null, calendarVersion };
  const counted = addTradingSessions(dataDate, sessions, calendar);
  if (counted.status !== 'ok') return { date: null, status: counted.status, firstUnknownDate: counted.firstUnknownDate, calendarVersion };
  if (exceptions.some((e) => e.from <= counted.date && e.to > dataDate)) return { date: null, status: 'symbol_exception', firstUnknownDate: null, calendarVersion };
  return { date: counted.date, status: 'confirmed', firstUnknownDate: null, calendarVersion };
}

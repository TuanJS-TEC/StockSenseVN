// NV1 / NV2 (new_usecase.md M15, M16): forecast state of a symbol, its band in VND, and the settlement context of a plan.
// Bands only ever come from forecast_ranges (AI-Core). Without them the state says why, and the calendar, cumulative
// limit and pulse parts keep working (BR-M15-06).
import { addTradingDays, addTradingSessions, dayStatus, forecastTarget } from '@stocksense/core/calendar';
import { bandPrices, cumulativeLimit } from '@stocksense/core/session-band';
import { BAND_READY_MINUTES, expectedTradeDate, lastClosedSession, longBreaks, planStatements, sessionsBetween,
  settlementDates, vnDate } from '@stocksense/core/settlement';

const HORIZON_SESSIONS = { t2: 2, t5: 5 };
const dm = (iso) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;

export const FORECAST_STATUSES = Object.freeze(['not_modelled', 'no_model_data', 'missing_symbol', 'stale', 'ok']);

// Sessions whose band should exist by now: the AI-Core batch for a session lands before 17:00 that day.
export function bandCutoff(now, holidays) {
  return lastClosedSession(now, holidays, BAND_READY_MINUTES);
}

// forecasts: { t2, t5 } as built by the market repository (or null). Mutates `stale` on bands older than the cutoff.
export function forecastState({ analysisEnabled, forecasts, hasRangeBatch, cutoff }) {
  if (!analysisEnabled) return { status: 'not_modelled', reason: 'Mã không có mô hình dự báo: không có dải, nhịp phiên và lịch thanh toán vẫn có.' };
  if (!hasRangeBatch) return { status: 'no_model_data', reason: 'Chưa có dải dự báo: mô hình chưa chạy hoặc chưa đẩy batch nào lên hệ thống.' };
  const list = [forecasts?.t2, forecasts?.t5].filter(Boolean);
  if (!list.length) return { status: 'missing_symbol', reason: 'Batch dự báo mới nhất không có dải cho mã này.' };
  for (const f of list) if (cutoff && f.dataDate < cutoff) f.stale = true;
  const f = list[0];
  if (f.baseClose == null) return { status: 'missing_symbol', reason: `Chưa có giá đóng cửa ngày ${dm(f.dataDate)} để quy dải ra giá.` };
  if (list.some((x) => x.stale)) return { status: 'stale', reason: `Dải ngày ${dm(f.dataDate)} — chưa cập nhật.` };
  return { status: 'ok', reason: null };
}

export function applyForecastState(item, { hasRangeBatch, cutoff, calendar = null }) {
  const state = forecastState({ analysisEnabled: item.analysisEnabled, forecasts: item.forecasts, hasRangeBatch, cutoff });
  // The one due date every channel shows (web, mobile, chat, Trade Plan).
  if (calendar) {
    for (const h of ['t2', 't5']) {
      const f = item.forecasts?.[h];
      if (f?.dataDate) f.target = forecastTarget({ dataDate: f.dataDate, sessions: HORIZON_SESSIONS[h], calendar, exceptions: calendar.exceptions?.[item.symbol] ?? [] });
    }
  }
  return { ...item, forecastStatus: state.status, forecastReason: state.reason };
}

// Today's real daily limit from the live board (covers ±20% first-day / after-suspension limits), as fractions.
function liveFirstLimit(quote) {
  if (!(quote?.reference > 0) || !(quote.ceiling > 0) || !(quote.floor > 0)) return null;
  return { up: quote.ceiling / quote.reference - 1, down: 1 - quote.floor / quote.reference };
}

// Closed days for counting positions: noticed closures plus weekdays without a VN-Index session (past only).
const closedDays = (calendar) => [...(calendar?.days ?? []), ...(calendar?.inferred ?? [])];

// UC-32 step 2: the T+2 / T+5 bands of a symbol in VND, placed on their target sessions. null without a usable band.
// `due` is the served target date, null unless confirmed; `placeAt` is the counted session that places the band on the
// chart and is never shown as a date.
export function priceBands(item, { quote = null, calendar = null, today }) {
  if (!['ok', 'stale'].includes(item.forecastStatus)) return null;
  const holidays = closedDays(calendar);
  const out = {};
  for (const h of ['t2', 't5']) {
    const f = item.forecasts?.[h];
    if (!f?.range || f.baseClose == null) continue;
    const sessions = HORIZON_SESSIONS[h];
    const previousSession = addTradingDays(f.dataDate, 1, holidays) === today;
    const band = bandPrices({ lowPct: f.range.lowPct, highPct: f.range.highPct, baseClose: f.baseClose, exchange: item.exchange, sessions,
      reference: previousSession ? quote?.reference ?? null : null, previousSession, first: previousSession ? liveFirstLimit(quote) : null });
    if (!band) continue;
    out[h] = { ...band, horizon: h, sessions, dataDate: f.dataDate, due: f.target?.status === 'confirmed' ? f.target.date : null,
      placeAt: f.target?.date ?? addTradingDays(f.dataDate, sessions, holidays),
      targetStatus: f.target?.status ?? 'calendar_incomplete', firstUnknownDate: f.target?.firstUnknownDate ?? null,
      todayOffset: today > f.dataDate ? sessionsBetween(f.dataDate, today, holidays) : 0,
      coverage: f.range.coverage, riskLevel: f.riskLevel, stale: Boolean(f.stale), batchId: f.batchId ?? null, modelVersion: f.modelVersion ?? null };
  }
  return out.t2 || out.t5 ? out : null;
}

// Sessions from a band's target session to the sell session: > 0 sell is later, < 0 earlier, 0 the same session.
function relation(due, sell, holidays) {
  if (due === sell) return 0;
  return due < sell ? sessionsBetween(due, sell, holidays) : -sessionsBetween(sell, due, holidays);
}

// UC-34 / UC-35: everything the settlement calendar and the "đặt cạnh dải" panel show, computed on the server.
// Whether the sell session of a buy on `trade` is confirmed: every day up to it on the confirmed calendar, no halt of the symbol.
function settlementStatusOf(symbol, settlement, calendar, days) {
  if (dayStatus(settlement.trade, calendar) === 'unknown' || addTradingSessions(settlement.trade, days, calendar).status !== 'ok') return 'calendar_incomplete';
  const halts = calendar.exceptions?.[symbol] ?? [];
  return halts.some((e) => e.from <= settlement.sell && e.to >= settlement.trade) ? 'symbol_exception' : 'ok';
}

export function planContext({ item, quote = null, calendar, now = Date.now(), settlementDays = 2, plan = null }) {
  const holidays = closedDays(calendar);
  const today = vnDate(now);
  const bands = priceBands(item, { quote, calendar, today });
  const settlement = settlementDates(expectedTradeDate(now, holidays), holidays, settlementDays);
  const settlementStatus = settlementStatusOf(item.symbol, settlement, calendar, settlementDays);
  const reference = quote?.reference > 0 ? quote.reference : item.closePrice ?? null;
  const start = bands ? [bands.t2?.dataDate, bands.t5?.dataDate].filter(Boolean).sort()[0] : today;
  const end = [settlement.sell, bands?.t5?.placeAt, bands?.t2?.placeAt].filter(Boolean).sort().at(-1);
  const context = {
    symbol: item.symbol, exchange: item.exchange, today, forecastStatus: item.forecastStatus, forecastReason: item.forecastReason,
    cutoffTime: '14:45', reference, settlement, bands,
    limit: { sessions: settlement.sessions.length, ...cumulativeLimit(item.exchange, settlement.sessions.length) },
    relations: bands ? Object.fromEntries(Object.entries(bands).map(([h, b]) => [h, relation(b.placeAt, settlement.sell, holidays)])) : null,
    longBreaks: longBreaks(start < settlement.trade ? start : settlement.trade, end, holidays, calendar.names),
    settlementStatus,
    calendarComplete: settlementStatus === 'ok' && Object.values(bands ?? {}).every((b) => b.targetStatus === 'confirmed'),
    calendarConfirmedThrough: calendar.confirmedThrough ?? null, calendarVersion: calendar.version ?? null,
    holidays: holidays.filter((day) => day >= start && day <= end).map((day) => ({ date: day, name: calendar.names?.[day] ?? null })),
    range: { from: start < settlement.trade ? start : settlement.trade, to: end },
    statements: [],
    // Positions on the fan chart, in sessions after the band's data date.
    offsets: bands ? { trade: sessionsBetween(start, settlement.trade, holidays), sell: sessionsBetween(start, settlement.sell, holidays),
      today: today > start ? sessionsBetween(start, today, holidays) : 0 } : null,
  };
  if (plan) {
    context.statements = planStatements({ side: plan.side, stop: plan.stop_price, target: plan.target_price, reference, exchange: item.exchange,
      settlement, bands: bands?.t2 && bands?.t5 ? bands : null, expiresOn: plan.expires_on, holidays });
  }
  return context;
}

// BR-M16-06: what a plan stores about the band it was checked against.
export function bandSnapshot(context, plan) {
  const pick = (b) => b && { low: b.low, high: b.high, rawLow: b.rawLow, rawHigh: b.rawHigh, base: b.base, due: b.due, targetStatus: b.targetStatus, dataDate: b.dataDate,
    riskLevel: b.riskLevel, coverage: b.coverage, clippedLow: b.clippedLow, clippedHigh: b.clippedHigh, adjusted: b.adjusted };
  const t2 = context.bands?.t2 ?? null;
  return {
    batchId: t2?.batchId ?? context.bands?.t5?.batchId ?? null,
    modelVersion: t2?.modelVersion ?? context.bands?.t5?.modelVersion ?? null,
    dataDate: t2?.dataDate ?? context.bands?.t5?.dataDate ?? null,
    stale: context.forecastStatus === 'stale',
    band: { t2: pick(t2), t5: pick(context.bands?.t5 ?? null), settlement: { trade: context.settlement.trade, sell: context.settlement.sell },
      reference: context.reference, statements: context.statements,
      plan: { side: plan.side, entry_price: plan.entry_price, entry_price_max: plan.entry_price_max ?? null, stop_price: plan.stop_price, target_price: plan.target_price } },
  };
}

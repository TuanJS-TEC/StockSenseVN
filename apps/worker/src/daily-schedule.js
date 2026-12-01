// FR-M7-07: the market pipeline runs after the close (15:30 ICT) on trading days; session.profile (NV1) runs after
// market.sync so σ/β use the day's close. chat.retention runs every day, weekends and holidays included, so expired chat
// history is deleted within 24 hours (spec 2026-11-30 §10.5).
export const DAILY_PIPELINE = ['market.sync', 'session.profile', 'news.sync', 'notifications.deliver'];

export function dailyJobs({ weekday, holiday, clock, scheduleTime }) {
  const market = weekday <= 5 && !holiday && clock >= scheduleTime ? DAILY_PIPELINE : [];
  return [...market, 'chat.retention'];
}

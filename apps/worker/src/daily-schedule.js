// FR-M7-07: the market pipeline runs after the close (15:30 ICT) on trading days; session.profile (NV1) runs after
// market.sync so σ/β use the day's close. chat.retention runs every day, weekends and holidays included, so expired chat
// history is deleted within 24 hours (spec 2026-11-30 §10.5).
export const DAILY_PIPELINE = ['market.sync', 'session.profile', 'news.sync', 'notifications.deliver'];
// Foreign flows arrive at about 15:41 (AI_Core cron), so the digest waits for them.
const DIGEST_TIME = '16:00';

export function dailyJobs({ weekday, holiday, clock, scheduleTime, digest = false }) {
  const market = weekday <= 5 && !holiday && clock >= scheduleTime ? DAILY_PIPELINE : [];
  const digestJob = digest && market.length && clock >= DIGEST_TIME ? ['market.digest'] : [];
  return [...market, ...digestJob, 'chat.retention'];
}

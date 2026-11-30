import { describe, it, expect } from 'vitest';
import { dailyJobs, DAILY_PIPELINE } from './daily-schedule.js';

describe('dailyJobs: what the watch worker queues today', () => {
  it('runs chat.retention every day, weekends and holidays included', () => {
    expect(dailyJobs({ weekday: 7, holiday: false, clock: '09:00', scheduleTime: '15:30' })).toEqual(['chat.retention']);
    expect(dailyJobs({ weekday: 2, holiday: true, clock: '16:00', scheduleTime: '15:30' })).toEqual(['chat.retention']);
    expect(dailyJobs({ weekday: 3, holiday: false, clock: '00:01', scheduleTime: '15:30' })).toEqual(['chat.retention']);
  });
  it('adds the market pipeline after the close on trading days', () => {
    expect(dailyJobs({ weekday: 3, holiday: false, clock: '15:30', scheduleTime: '15:30' })).toEqual([...DAILY_PIPELINE, 'chat.retention']);
  });
});

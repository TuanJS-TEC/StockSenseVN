import { describe, expect, it } from 'vitest';
import { DEMO_FORECAST_NOTE, forecastStateNote } from './disclaimer.js';

describe('forecastStateNote', () => {
  it('warns for demo batches only', () => {
    expect(forecastStateNote('demo')).toBe(DEMO_FORECAST_NOTE);
    expect(forecastStateNote('experimental')).toBeNull();
    expect(forecastStateNote('live')).toBeNull();
    expect(forecastStateNote(undefined)).toBeNull();
  });
});

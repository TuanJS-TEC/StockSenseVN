// FR-M14-05: web and mobile show the same disclaimer text.
export const DISCLAIMER = 'Dự báo chỉ mang tính tham khảo, không phải khuyến nghị đầu tư.';
// Shown while forecasts come from the demo dataset (/market/status state=demo).
export const DEMO_FORECAST_NOTE = 'Dự báo đang là dữ liệu mẫu';
// The note to show for a batch state, or null when the forecasts need no warning (the experimental note was removed 2026-12-11 by owner request).
export const forecastStateNote = (state) => ({ demo: DEMO_FORECAST_NOTE })[state] ?? null;

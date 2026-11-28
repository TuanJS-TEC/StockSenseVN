-- News status, filled by AI_Core, so the app can tell "no news" from "news not summarised" and "not followed".
-- forecast_ranges.news_status: ai_core.fusion.stocksense (news_context). NULL = rows stored before this migration; every
-- one of them had a news snapshot, so the API reads NULL as 'ok'.
ALTER TABLE forecast_ranges ADD COLUMN news_status text CHECK (news_status IN ('ok', 'unsupported', 'unavailable'));
-- symbols.news_tracked: ai_core.fusion.stocksense_news. NULL = not reported yet, treated as followed.
ALTER TABLE symbols ADD COLUMN news_tracked boolean;

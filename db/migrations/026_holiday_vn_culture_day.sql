-- Ngày Văn hóa Việt Nam (Nghị quyết 28/2026/QH16): HOSE và HNX không giao dịch ngày 24/11/2026.
INSERT INTO market_holidays (holiday, name) VALUES
  ('2026-11-24', 'Ngày Văn hóa Việt Nam')
ON CONFLICT (holiday) DO NOTHING;

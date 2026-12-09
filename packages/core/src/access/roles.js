export const ROLES = Object.freeze({
  RETAIL: 'retail',
  TRADER: 'trader',
  ANALYST: 'analyst',
  ADMIN: 'admin',
});

export const ROLE_LABELS = Object.freeze({
  [ROLES.RETAIL]: 'Nhà đầu tư cá nhân',
  [ROLES.TRADER]: 'Nhà giao dịch',
  [ROLES.ANALYST]: 'Chuyên viên phân tích',
  [ROLES.ADMIN]: 'Quản trị viên',
});

const commonUserCapabilities = [
  'market.read',
  'alerts.inbox.read.self',
  'account.manage.self',
];

export const ROLE_CAPABILITIES = Object.freeze({
  [ROLES.RETAIL]: [
    ...commonUserCapabilities,
    'symbols.read', 'forecast.read',
    'news.read', 'history.read', 'watchlist.manage.self', 'alerts.manage.self',
    'screener.read', 'portfolio.manage.self', 'plans.manage.self',
    'plans.calculate.rr', 'journal.read.self', 'journal.update.self',
    'chat.use.self', 'reports.symbol.export', 'reports.portfolio.export.self',
    'reports.plan.export.self', 'notifications.channels.manage.self',
    'profile.role.manage.self',
  ],
  [ROLES.TRADER]: [
    ...commonUserCapabilities,
    'symbols.read', 'forecast.read', 'news.read', 'history.read',
    'watchlist.manage.self', 'alerts.manage.self', 'screener.read', 'screener.saved.manage.self', 'portfolio.manage.self',
    'portfolio.import.self', 'plans.manage.self',
    'plans.calculate.rr', 'plans.calculate.quantity', 'profile.investment.manage.self',
    'journal.read.self', 'journal.update.self', 'journal.manual.create.self',
    'journal.stats.read.self', 'chat.use.self', 'reports.symbol.export',
    'reports.portfolio.export.self', 'reports.plan.export.self',
    'reports.journal.export.self', 'notifications.channels.manage.self',
    'profile.role.manage.self',
  ],
  [ROLES.ANALYST]: [
    ...commonUserCapabilities,
    'symbols.read', 'forecast.read', 'news.read', 'history.read',
    'history.csv.export', 'watchlist.manage.self', 'alerts.manage.self',
    'screener.read', 'screener.saved.manage.self',
    'portfolio.manage.self', 'portfolio.import.self',
    'plans.manage.self', 'plans.calculate.rr', 'plans.calculate.quantity',
    'profile.investment.manage.self', 'journal.read.self', 'journal.update.self',
    'journal.manual.create.self', 'journal.stats.read.self', 'chat.use.self',
    'reports.symbol.export', 'reports.portfolio.export.self',
    'reports.plan.export.self', 'reports.journal.export.self',
    'admin.chat-log.read.redacted', 'notifications.channels.manage.self',
  ],
  [ROLES.ADMIN]: [
    'market.read', 'alerts.inbox.read.self', 'admin.users.manage', 'admin.jobs.read',
    'admin.jobs.enqueue', 'admin.audit.read',
    'admin.notifications.read', 'admin.ops-events.read',
    'admin.chat-log.read.redacted', 'admin.role-requests.manage',
    // FR-M7-08: admins link their own email/Telegram to receive job-failure alerts.
    'notifications.channels.manage.self',
  ],
});

/**
 * UI-only capability check. The API must independently enforce every permission.
 */
export function hasCapability(role, capability) {
  return ROLE_CAPABILITIES[role]?.includes(capability) ?? false;
}

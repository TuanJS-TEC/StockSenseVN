import { describe, it, expect } from 'vitest';
import { readdirSync, readFileSync } from 'node:fs';
import { ROLES, ROLE_CAPABILITIES, ROLE_LABELS, hasCapability } from './roles.js';

describe('hasCapability', () => {
  it('returns true when the role has the capability', () => {
    expect(hasCapability(ROLES.INVESTOR, 'market.read')).toBe(true);
    expect(hasCapability(ROLES.ADMIN, 'admin.users.manage')).toBe(true);
  });

  it('returns false when the role lacks the capability', () => {
    expect(hasCapability(ROLES.INVESTOR, 'admin.users.manage')).toBe(false);
    expect(hasCapability(ROLES.INVESTOR, 'admin.jobs.read')).toBe(false);
  });

  it('returns false for an unknown role instead of throwing', () => {
    expect(hasCapability('not-a-role', 'market.read')).toBe(false);
    expect(hasCapability(undefined, 'market.read')).toBe(false);
  });

  it('every role capability list only contains unique, known strings', () => {
    for (const role of Object.keys(ROLE_CAPABILITIES)) {
      const capabilities = ROLE_CAPABILITIES[role];
      expect(new Set(capabilities).size).toBe(capabilities.length);
      expect(ROLE_LABELS[role]).toBeTypeOf('string');
    }
  });

  it('admin does not inherit the self-service capabilities granted to other roles', () => {
    expect(hasCapability(ROLES.ADMIN, 'watchlist.manage.self')).toBe(false);
  });

  it('admin can manage own notification channels to receive job-failure alerts', () => {
    expect(hasCapability(ROLES.ADMIN, 'notifications.channels.manage.self')).toBe(true);
  });
});

describe('ROLE_CAPABILITIES', () => {
  // A capability nobody checks is a promise without a screen (the dead ones were removed 2026-12-09).
  it('every capability is checked somewhere in the API or the web app', () => {
    const root = new URL('../../../../', import.meta.url);
    const source = ['apps/api/src', 'apps/web/src'].flatMap((dir) => readdirSync(new URL(dir, root), { recursive: true })
      .filter((file) => /\.(js|jsx)$/.test(file) && !/\.test\./.test(file))
      .map((file) => readFileSync(new URL(`${dir}/${file}`, root), 'utf8'))).join('\n');
    // Any quote style: JSX passes some as capability="...". Checked 2026-12-09: no capability name is built from parts.
    const unchecked = [...new Set(Object.values(ROLE_CAPABILITIES).flat())].filter((capability) => !['\'', '"', '`'].some((q) => source.includes(`${q}${capability}${q}`)));
    expect(unchecked).toEqual([]);
  });
});

import { describe, expect, it, vi } from 'vitest';
import { createCommodities, parseCommodities } from './commodities.js';

// Trimmed https://gw.vnexpress.net/cr/?name=tygia_vangv202206 answer of 2026-12-12.
const payload = () => ({ code: 200, data: { updated_at: '2026-12-12T21:45:07.738+07:00', data: {
  gold: {
    new: { tphcm_sjc: { buy: 132000, sell: 136000, date_label: '12/12/2026' }, tphcm_pnj: { buy: 129000, sell: 134000, date_label: '12/12/2026' },
      thegioi: { buy: 3729.8, sell: 3731.8, date_label: '12/12/2026' } },
    old: { tphcm_sjc: { buy: 131300, sell: 135300 }, thegioi: { buy: 3707.4, sell: 3709.4 } },
  },
  gas_oil: { date_label: '15:00 10/12/2026', ron_95: { label: 'Xăng E10 RON 95-III', price: 18730, diff: 150 },
    dau_hoa: { label: 'Dầu Hỏa', price: 0, diff: 0 }, dau_madut: { label: 'Dầu Mazut', price: 18360, diff: 780 } },
} } });
const ok = (body) => ({ ok: true, status: 200, json: async () => body });

describe('parseCommodities', () => {
  it('converts units, computes the change and drops items without a price', () => {
    const { updatedAt, items } = parseCommodities(payload());
    expect(updatedAt).toBe('2026-12-12T21:45:07.738+07:00');
    expect(items).toEqual([
      { key: 'tphcm_sjc', label: 'Vàng SJC', unit: 'VND/lượng', buy: 132_000_000, price: 136_000_000, change: 700_000, date: '2026-12-12' },
      { key: 'tphcm_pnj', label: 'Vàng PNJ', unit: 'VND/lượng', buy: 129_000_000, price: 134_000_000, change: null, date: '2026-12-12' },
      { key: 'thegioi', label: 'Vàng thế giới', unit: 'USD/oz', buy: 3729.8, price: 3731.8, change: 22.4, date: '2026-12-12' },
      { key: 'ron_95', label: 'Xăng E10 RON 95-III', unit: 'VND/lít', buy: null, price: 18730, change: 150, date: '2026-12-10' },
      { key: 'dau_madut', label: 'Dầu Mazut', unit: 'VND/kg', buy: null, price: 18360, change: 780, date: '2026-12-10' },
    ]);
  });
  it('rejects an answer with no usable price', () => {
    expect(() => parseCommodities({ code: 200, data: {} })).toThrow();
    expect(() => parseCommodities(null)).toThrow();
  });
});

describe('createCommodities', () => {
  it('asks the source once per 10 minutes and keeps the last good prices through an outage', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    let time = 0;
    const fetchImpl = vi.fn().mockRejectedValueOnce(new Error('down')).mockResolvedValueOnce(ok(payload())).mockResolvedValue({ ok: false, status: 403 });
    const prices = createCommodities({ fetchImpl, now: () => time });
    expect((await prices()).items).toEqual([]);
    await prices();
    expect(fetchImpl).toHaveBeenCalledTimes(1); // the failure is cached too
    time += 600_001;
    expect((await prices()).items).toHaveLength(5);
    time += 600_001;
    expect((await prices()).items).toHaveLength(5);
    expect(fetchImpl).toHaveBeenCalledTimes(3);
    log.mockRestore();
  });
});

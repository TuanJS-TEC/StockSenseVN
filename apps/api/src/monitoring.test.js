import { EventEmitter } from 'node:events';
import { describe, expect, it, vi } from 'vitest';
import { startMonitor } from './monitoring.js';

function setup(options = {}) {
  const server = new EventEmitter();
  const logs = [];
  const logger = { info: vi.fn((entry) => logs.push(entry)), warn: vi.fn((entry) => logs.push(entry)) };
  const monitor = startMonitor({ server, logger, intervalMs: 0, ...options });
  const socket = () => { const s = new EventEmitter(); s.bytesWritten = 0; s.bytesRead = 0; server.emit('connection', s); return s; };
  const lastLog = () => logs.at(-1).monitor;
  return { server, logger, monitor, socket, lastLog };
}
const response = (status, { method = 'POST', url = '/api/v1/auth/login', ip = '1.2.3.4', user = null } = {}) => [
  { method, ip, user, routeOptions: { url }, url },
  { statusCode: status },
];

describe('monitor', () => {
  it('counts bytes per sample on open sockets and on sockets that closed in between', () => {
    const { monitor, socket, lastLog } = setup();
    const a = socket();
    const b = socket();
    a.bytesWritten = 5000; a.bytesRead = 100;
    b.bytesWritten = 1000;
    b.emit('close');
    monitor.sample();
    expect(lastLog()).toMatchObject({ egressKb: 6, ingressKb: 0, openConnections: 1 });
    a.bytesWritten = 7048;
    monitor.sample();
    expect(lastLog()).toMatchObject({ egressKb: 2 });
  });

  it('logs at info when nothing is wrong, with memory and event loop figures', () => {
    const { monitor, logger } = setup();
    monitor.sample();
    expect(logger.warn).not.toHaveBeenCalled();
    const entry = logger.info.mock.calls[0][0].monitor;
    expect(entry.rssMb).toBeGreaterThan(0);
    expect(entry.heapUsedMb).toBeGreaterThan(0);
    expect(entry.heapUsedPct).toBeLessThan(80);
    expect(entry).toHaveProperty('eventLoopP99Ms');
    expect(entry.sseClients).toBe(0);
  });

  it('groups 401/403/429 by status, route and IP, ignores the anonymous session probe, and warns', () => {
    const { monitor, logger, lastLog } = setup();
    for (let i = 0; i < 12; i++) monitor.recordResponse(...response(401));
    monitor.recordResponse(...response(429, { ip: '5.6.7.8' }));
    monitor.recordResponse(...response(401, { method: 'GET', url: '/api/v1/me' }));
    monitor.recordResponse(...response(200));
    monitor.sample();
    expect(logger.warn).toHaveBeenCalledTimes(1);
    expect(lastLog().security).toEqual([
      { status: 401, route: 'POST /api/v1/auth/login', ip: '1.2.3.4', count: 12 },
      { status: 429, route: 'POST /api/v1/auth/login', ip: '5.6.7.8', count: 1 },
    ]);
    monitor.sample();
    expect(lastLog().security).toBeUndefined();
  });

  it('caps the distinct security keys kept between samples and reports what was dropped', () => {
    const { monitor, lastLog } = setup({ maxSecurityKeys: 2 });
    for (const ip of ['a', 'b', 'c', 'd']) monitor.recordResponse(...response(401, { ip }));
    monitor.sample();
    expect(lastLog().security).toHaveLength(2);
    expect(lastLog().securityDropped).toBe(2);
  });

  it('warns when egress passes the configured limit and counts open event streams', () => {
    const { monitor, socket, logger, lastLog } = setup({ egressWarnMb: 1 });
    const done = monitor.sseOpened();
    monitor.sseOpened();
    done();
    done();
    socket().bytesWritten = 2 * 1024 * 1024;
    monitor.sample();
    expect(logger.warn).toHaveBeenCalled();
    expect(lastLog()).toMatchObject({ sseClients: 1, egressKb: 2048, alerts: ['egress'] });
  });
});

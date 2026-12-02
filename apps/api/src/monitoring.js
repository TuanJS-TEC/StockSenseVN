import { monitorEventLoopDelay } from 'node:perf_hooks';
import v8 from 'node:v8';

const MB = 1024 * 1024;
const SECURITY_STATUSES = new Set([401, 403, 429]);
const HEAP_WARN_PCT = 80;
const EVENT_LOOP_WARN_MS = 200;

// One `monitor` log line per interval: memory, event loop delay, bytes in/out on every socket (SSE included),
// open board streams, and the 401/403/429 responses of the interval grouped by status, route and IP.
// The line is a warning when something needs a look (`alerts`), so `grep '"level":40'` finds them.
// ponytail: log lines only; add a push alert (Telegram/email) once someone is on call for the public domain.
export function startMonitor({ server, logger, intervalMs = 60_000, egressWarnMb = null, maxSecurityKeys = 1000 }) {
  const sockets = new Map(); // socket -> bytes already counted
  let closedWritten = 0;
  let closedRead = 0;
  server.on('connection', (socket) => {
    sockets.set(socket, { written: 0, read: 0 });
    socket.on('close', () => {
      const seen = sockets.get(socket);
      closedWritten += socket.bytesWritten - seen.written;
      closedRead += socket.bytesRead - seen.read;
      sockets.delete(socket);
    });
  });

  const loopDelay = monitorEventLoopDelay({ resolution: 20 });
  loopDelay.enable();
  let sseClients = 0;
  let security = new Map();
  let securityDropped = 0;

  function recordResponse(request, reply) {
    const status = reply.statusCode;
    if (!SECURITY_STATUSES.has(status)) return;
    const route = `${request.method} ${request.routeOptions?.url ?? request.url.split('?')[0]}`;
    if (status === 401 && route === 'GET /api/v1/me') return; // every anonymous page load (and the healthcheck) asks this
    const key = `${status} ${route} ${request.ip}`;
    const entry = security.get(key);
    if (entry) entry.count += 1;
    else if (security.size >= maxSecurityKeys) securityDropped += 1; // many distinct IPs: memory stays bounded
    else security.set(key, { status, route, ip: request.ip, count: 1 });
  }

  function sseOpened() {
    sseClients += 1;
    let closed = false;
    return () => {
      if (closed) return;
      closed = true;
      sseClients -= 1;
    };
  }

  function sample() {
    let written = closedWritten;
    let read = closedRead;
    closedWritten = 0;
    closedRead = 0;
    for (const [socket, seen] of sockets) {
      written += socket.bytesWritten - seen.written;
      read += socket.bytesRead - seen.read;
      seen.written = socket.bytesWritten;
      seen.read = socket.bytesRead;
    }
    const memory = process.memoryUsage();
    const heapUsedPct = Math.round((memory.heapUsed / v8.getHeapStatistics().heap_size_limit) * 100);
    const eventLoopP99Ms = Math.round(loopDelay.percentile(99) / 1e6);
    loopDelay.reset();
    const events = [...security.values()].sort((a, b) => b.count - a.count);

    const alerts = [];
    if (heapUsedPct >= HEAP_WARN_PCT) alerts.push('heap');
    if (eventLoopP99Ms >= EVENT_LOOP_WARN_MS) alerts.push('event_loop');
    if (egressWarnMb && written >= egressWarnMb * MB) alerts.push('egress');
    if (events.length) alerts.push('security');

    const entry = {
      rssMb: Math.round(memory.rss / MB), heapUsedMb: Math.round(memory.heapUsed / MB), heapUsedPct, eventLoopP99Ms,
      egressKb: Math.round(written / 1024), ingressKb: Math.round(read / 1024),
      openConnections: sockets.size, sseClients,
      ...(alerts.length ? { alerts } : {}),
      ...(events.length ? { security: events.slice(0, 20) } : {}),
      ...(securityDropped ? { securityDropped } : {}),
    };
    security = new Map();
    securityDropped = 0;
    logger[alerts.length ? 'warn' : 'info']({ monitor: entry }, 'monitor');
  }

  const timer = intervalMs > 0 ? setInterval(sample, intervalMs) : null;
  timer?.unref();
  return {
    recordResponse, sseOpened, sample,
    stop() { clearInterval(timer); loopDelay.disable(); },
  };
}

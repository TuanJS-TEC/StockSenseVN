import zlib from 'node:zlib';

// Server-Sent Events over a hijacked reply. @fastify/compress skips hijacked replies, and the board stream is the
// biggest outbound flow (changed rows of ~1.5k symbols every 3 s per viewer), so it gzips itself: one gzip context
// per client keeps the dictionary across events (rows repeat the same keys), and a sync flush after each event lets
// the browser decode it at once.
export function openEventStream(request, res) {
  const gzip = /\bgzip\b/.test(request.headers['accept-encoding'] ?? '');
  res.writeHead(200, {
    'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache', 'X-Accel-Buffering': 'no', Connection: 'keep-alive',
    ...(gzip ? { 'Content-Encoding': 'gzip', Vary: 'Accept-Encoding' } : {}),
  });
  res.on('error', () => {}); // a write to a half-closed socket must not crash the process; 'close' cleans up
  const out = gzip ? zlib.createGzip() : res;
  if (gzip) {
    out.on('error', () => {});
    out.pipe(res);
  }
  let open = true;
  const write = (text) => {
    if (!open) return;
    out.write(text);
    if (gzip) out.flush(zlib.constants.Z_SYNC_FLUSH); // Z_FULL_FLUSH (the default) would reset the dictionary
  };
  write(': connected\n\n');
  return {
    write,
    close() {
      open = false;
      if (gzip) out.destroy();
    },
  };
}

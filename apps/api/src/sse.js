import zlib from 'node:zlib';

export function openEventStream(request, res) {
  const gzip = /\bgzip\b/.test(request.headers['accept-encoding'] ?? '');
  res.writeHead(200, {
    'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache', 'X-Accel-Buffering': 'no', Connection: 'keep-alive',
    ...(gzip ? { 'Content-Encoding': 'gzip', Vary: 'Accept-Encoding' } : {}),
  });
  res.on('error', () => {});
  const out = gzip ? zlib.createGzip() : res;
  if (gzip) {
    out.on('error', () => {});
    out.pipe(res);
  }
  let open = true;
  const write = (text) => {
    if (!open) return;
    out.write(text);
    if (gzip) out.flush(zlib.constants.Z_SYNC_FLUSH);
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

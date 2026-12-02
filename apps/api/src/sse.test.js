import { PassThrough } from 'node:stream';
import zlib from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { openEventStream } from './sse.js';

function fakeResponse() {
  const res = new PassThrough();
  const chunks = [];
  res.on('data', (chunk) => chunks.push(chunk));
  res.writeHead = (status, headers) => { res.status = status; res.headers = headers; };
  res.body = () => Buffer.concat(chunks);
  return res;
}
const tick = () => new Promise((resolve) => setTimeout(resolve, 20)); // zlib works on the thread pool

describe('event stream', () => {
  it('gzips each event and flushes it at once, so the browser can decode it before the stream ends', async () => {
    const res = fakeResponse();
    const stream = openEventStream({ headers: { 'accept-encoding': 'gzip, deflate, br' } }, res);
    stream.write('event: board\ndata: {"rows":[]}\n\n');
    await tick();
    expect(res.headers['Content-Encoding']).toBe('gzip');
    expect(res.headers['Content-Type']).toBe('text/event-stream');
    const text = zlib.gunzipSync(res.body(), { finishFlush: zlib.constants.Z_SYNC_FLUSH }).toString();
    expect(text).toBe(': connected\n\nevent: board\ndata: {"rows":[]}\n\n');
  });

  it('sends plain text to a client that does not accept gzip', async () => {
    const res = fakeResponse();
    const stream = openEventStream({ headers: {} }, res);
    stream.write('data: x\n\n');
    await tick();
    expect(res.headers['Content-Encoding']).toBeUndefined();
    expect(res.body().toString()).toBe(': connected\n\ndata: x\n\n');
  });

  it('ignores writes after close', async () => {
    const res = fakeResponse();
    const stream = openEventStream({ headers: { 'accept-encoding': 'gzip' } }, res);
    stream.close();
    expect(() => stream.write('data: late\n\n')).not.toThrow();
  });
});

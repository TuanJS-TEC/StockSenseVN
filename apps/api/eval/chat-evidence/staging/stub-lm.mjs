// Stand-in for LM Studio (isolated tests): answers /v1/chat/completions after DELAY ms with a valid plan, or CONTENT.
import http from 'node:http';
const delay = Number(process.env.DELAY ?? 8000);
http.createServer((req, res) => {
  let body = '';
  req.on('data', (c) => { body += c; });
  req.on('end', () => setTimeout(() => {
    if (res.destroyed) return;
    res.writeHead(200, { 'content-type': 'application/json' });
    res.end(JSON.stringify({ choices: [{ message: { content: process.env.CONTENT ?? '{"items":[{"intent":"price","symbol":"FPT","horizon":null,"targets":[],"topic":null}]}' } }] }));
  }, delay));
}).listen(Number(process.env.PORT ?? 1899), '127.0.0.1');

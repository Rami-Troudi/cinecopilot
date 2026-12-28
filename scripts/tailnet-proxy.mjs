// HTTPS relay for the tailnet only: publishes the local application on the Tailscale address
// of this computer without exposing it anywhere else. Usage:
//   tailscale cert --cert-file agora.crt --key-file agora.key <machine>.<tailnet>.ts.net
//   node scripts/tailnet-proxy.mjs --cert agora.crt --key agora.key --host <machine>.<tailnet>.ts.net --bind 100.x.y.z
import https from 'node:https';
import http from 'node:http';
import { readFileSync } from 'node:fs';
import { parseArgs } from 'node:util';

const { values } = parseArgs({
  options: {
    cert: { type: 'string' },
    key: { type: 'string' },
    host: { type: 'string' },
    bind: { type: 'string' },
    port: { type: 'string', default: '3443' },
    target: { type: 'string', default: '3000' },
  },
});
if (!values.cert || !values.key || !values.host || !values.bind) {
  console.error('Options requises : --cert, --key, --host, --bind');
  process.exit(1);
}
if (!/^100\.\d+\.\d+\.\d+$/.test(values.bind)) {
  console.error('--bind must be a Tailscale address (100.x.y.z).');
  process.exit(1);
}

const publicOrigin = 'https://' + values.host + (values.port === '443' ? '' : ':' + values.port);
const localHost = 'localhost:' + values.target;
const localOrigin = 'http://' + localHost;

https.createServer({ cert: readFileSync(values.cert), key: readFileSync(values.key) }, (req, res) => {
  const headers = { ...req.headers };
  // The application accepts only the local origin. A request from another origin is still refused.
  if (headers.origin) {
    if (headers.origin !== publicOrigin) {
      res.writeHead(403, { 'content-type': 'text/plain; charset=utf-8' }).end('Origin refused.');
      return;
    }
    headers.origin = localOrigin;
  }
  if (headers.referer?.startsWith(publicOrigin)) headers.referer = localOrigin + headers.referer.slice(publicOrigin.length);
  headers.host = localHost;
  delete headers['x-forwarded-for'];
  delete headers.forwarded;

  const upstream = http.request({ host: '127.0.0.1', port: Number(values.target), method: req.method, path: req.url, headers }, (reply) => {
    const out = { ...reply.headers };
    if (out.location?.startsWith(localOrigin)) out.location = publicOrigin + out.location.slice(localOrigin.length);
    res.writeHead(reply.statusCode ?? 502, out);
    reply.pipe(res);
  });
  upstream.on('error', () => {
    if (!res.headersSent) res.writeHead(502, { 'content-type': 'text/plain; charset=utf-8' });
    res.end('Agora is not available on this computer.');
  });
  req.pipe(upstream);
}).listen(Number(values.port), values.bind, () => {
  console.log('Agora available at ' + publicOrigin);
});

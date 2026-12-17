const crypto = require('crypto'),
  http = require('http');
// Only invoked by verify-refund-postgrest.sh with a private synthetic fixture.
const host = process.env.PGHOST;
if (
  !/^\/tmp\/ob-refund\.[A-Za-z0-9]+$/.test(host) ||
  process.env.PGRST_SERVER_UNIX_SOCKET !== host + '/api.sock' ||
  process.env.PGDATABASE !== 'postgres'
)
  throw Error('local disposable sockets required');
const encode = (x) => Buffer.from(JSON.stringify(x)).toString('base64url');
function tokenFor(actor) {
  const prefix =
    encode({ alg: 'HS256', typ: 'JWT' }) +
    '.' +
    encode({
      sub: actor,
      session_id: actor.slice(0, -1) + '1',
      role: 'authenticated',
      is_anonymous: false,
      exp: Math.floor(Date.now() / 1000) + 60,
    });
  return (
    prefix +
    '.' +
    crypto.createHmac('sha256', process.env.PGRST_JWT_SECRET).update(prefix).digest('base64url')
  );
}
function adapter(actor) {
  const token = tokenFor(actor);
  return {
    rpc(name, body) {
      const res = new Promise((resolve, reject) => {
        http
          .request(
            {
              signal: AbortSignal.timeout(15000),
              socketPath: process.env.PGRST_SERVER_UNIX_SOCKET,
              path: '/rpc/' + name,
              method: 'POST',
              headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
            },
            (r) => {
              let s = '';
              r.on('data', (x) => (s += x));
              r.on('end', () => {
                if (r.statusCode !== 200) return reject(Error(r.statusCode + ' ' + JSON.parse(s).code));
                resolve({ data: JSON.parse(s), error: null });
              });
            },
          )
          .on('error', reject)
          .end(JSON.stringify(body));
      });
      res.abortSignal = () => res;
      return res;
    },
  };
}

// Exercise Supabase's actual query builder against the local PostgREST socket.
function readClient(actor) {
  const { createRequire } = require('node:module');
  const { createClient } = createRequire(require.resolve('../packages/api/package.json'))(
    '@supabase/supabase-js',
  );
  return createClient('https://isolated.invalid', 'local-qa-only', {
    auth: { autoRefreshToken: false, persistSession: false, detectSessionInUrl: false },
    accessToken: async () => tokenFor(actor),
    global: {
      fetch: async (url, options) => {
        const target = new URL(url);
        if (
          target.origin !== 'https://isolated.invalid' ||
          !target.pathname.startsWith('/rest/v1/') ||
          !['GET', 'HEAD'].includes(options.method)
        )
          throw Error('local read required');
        return new Promise((resolve, reject) => {
          const request = http.request(
            {
              socketPath: process.env.PGRST_SERVER_UNIX_SOCKET,
              method: options.method,
              path: target.pathname.slice('/rest/v1'.length) + target.search,
              headers: Object.fromEntries(new Headers(options.headers)),
              signal: AbortSignal.timeout(15000),
            },
            (res) => {
              const parts = [];
              res.on('data', (b) => parts.push(b));
              res.on('error', reject);
              res.on('end', () =>
                resolve(
                  new Response(parts.length ? Buffer.concat(parts) : null, {
                    status: res.statusCode,
                    headers: res.headers,
                  }),
                ),
              );
            },
          );
          request.on('error', reject);
          request.end();
        });
      },
    },
  });
}
module.exports = { adapter, readClient };

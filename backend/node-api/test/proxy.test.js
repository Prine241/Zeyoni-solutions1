const test = require('node:test');
const assert = require('node:assert/strict');
const { buildFastApiUrl, createDataProxy } = require('../src/proxy');

test('maps data paths to FastAPI paths while keeping the query string', () => {
  assert.equal(
    buildFastApiUrl('/api/data/customers?search=Sam&page=2', 'http://127.0.0.1:8000'),
    'http://127.0.0.1:8000/api/customers?search=Sam&page=2',
  );
});

test('maps the data root without adding or dropping a slash', () => {
  assert.equal(
    buildFastApiUrl('/api/data', 'http://127.0.0.1:8000'),
    'http://127.0.0.1:8000/api',
  );
});

test('public gateway forwards FastAPI JSON unchanged without authentication', async () => {
  const originalFetch = global.fetch;
  let upstreamUrl;
  let upstreamOptions;
  const responseState = { headers: {}, statusCode: null, body: null };
  const response = {
    setHeader(name, value) {
      responseState.headers[name] = value;
    },
    status(code) {
      responseState.statusCode = code;
      return this;
    },
    end(body) {
      responseState.body = body;
    },
    json(body) {
      responseState.body = Buffer.from(JSON.stringify(body));
    },
  };

  global.fetch = async (url, options) => {
    upstreamUrl = url;
    upstreamOptions = options;
    return new Response('{"slots":[{"startAt":"2026-12-03T10:00:00Z","staffId":"s1"}]}', {
      status: 200,
      headers: { 'content-type': 'application/json' },
    });
  };

  try {
    const handler = createDataProxy({ fastApiUrl: 'http://127.0.0.1:8000' }, null)[0];
    await handler({
      method: 'GET',
      originalUrl: '/api/data/public/availability?serviceId=s1',
      get: () => undefined,
      body: {},
    }, response);
  } finally {
    global.fetch = originalFetch;
  }

  assert.equal(upstreamUrl, 'http://127.0.0.1:8000/api/public/availability?serviceId=s1');
  assert.equal(upstreamOptions.headers.authorization, undefined);
  assert.equal(upstreamOptions.body, undefined);
  assert.equal(responseState.statusCode, 200);
  assert.equal(responseState.headers['content-type'], 'application/json');
  assert.equal(responseState.body.toString(), '{"slots":[{"startAt":"2026-12-03T10:00:00Z","staffId":"s1"}]}');
});

import {test} from 'node:test';
import assert from 'node:assert/strict';
import config from '../api/config.mjs';
import rpc from '../api/rpc.mjs';

function response() {
  return {
    statusCode: 200,
    headers: {},
    setHeader(name, value) { this.headers[name] = value; },
    status(code) { this.statusCode = code; return this; },
    json(body) { this.body = body; return this; },
  };
}

test('Vercel preview reports transaction submissions and metadata hosting disabled', () => {
  const res = response();
  config({method: 'GET'}, res);
  assert.equal(res.statusCode, 200);
  assert.equal(res.body.enabled, false);
  assert.equal(res.body.metadataHosting, false);
  assert.equal(res.headers['Cache-Control'], 'no-store');
});

test('Vercel RPC never forwards transaction submission', async () => {
  const res = response();
  await rpc({method: 'POST', body: {jsonrpc: '2.0', id: 1, method: 'sendTransaction', params: ['signed']}}, res);
  assert.equal(res.statusCode, 403);
  assert.match(res.body.error, /disabled/);
});

test('Vercel RPC rejects unlisted methods before network access', async () => {
  const res = response();
  await rpc({method: 'POST', body: {jsonrpc: '2.0', id: 1, method: 'getProgramAccounts', params: []}}, res);
  assert.equal(res.statusCode, 400);
});

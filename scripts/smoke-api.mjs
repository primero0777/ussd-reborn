#!/usr/bin/env node
// Loads the deployed function entry (api/ussd.js) with plain Node ESM, as the
// Vercel runtime does: no Vite, no TypeScript loader. Run after `pnpm build`.
import assert from 'node:assert/strict';

const { default: handler } = await import('../api/ussd.js');

/** Minimal stand-ins for VercelRequest / VercelResponse. */
function fakeReq(method, contentType, body) {
  return {
    method,
    headers: contentType ? { 'content-type': contentType } : {},
    body,
    async *[Symbol.asyncIterator]() {},
  };
}

function fakeRes() {
  const res = { statusCode: 0, headers: {}, body: undefined };
  res.status = (code) => ((res.statusCode = code), res);
  res.setHeader = (name, value) => ((res.headers[name.toLowerCase()] = value), res);
  res.send = (body) => ((res.body = body), res);
  res.end = () => res;
  return res;
}

async function call(method, contentType, body) {
  const res = fakeRes();
  await handler(fakeReq(method, contentType, body), res);
  return res;
}

const get = await call('GET');
assert.equal(get.statusCode, 405);
assert.equal(get.headers.allow, 'POST');

const form = 'application/x-www-form-urlencoded';
const menu = await call('POST', form, 'sessionId=s&serviceCode=*369%23&phoneNumber=90123456&text=');
assert.equal(menu.statusCode, 200);
assert.equal(menu.headers['content-type'], 'text/plain; charset=utf-8');
assert.match(menu.body, /^CON /);

const confirmed = await call(
  'POST',
  'application/json',
  JSON.stringify({ sessionId: 's', serviceCode: '*369#', phoneNumber: '90123456', text: '2*70123456*5000*1' }),
);
assert.match(confirmed.body, /^END .*confirmé/);

// AI mode without a Gemini key must fall back to the static French message.
delete process.env.GEMINI_API_KEY;
const ai = await call('POST', form, 'sessionId=s&serviceCode=*369%23&phoneNumber=90123456&text=0*envoyer');
assert.equal(ai.statusCode, 200);
assert.match(ai.body, /^END /);
assert.ok(ai.body.includes('*369# puis 2'), `unexpected AI fallback: ${ai.body}`);

console.log('API smoke test passed: api/ussd.js runs under plain Node ESM.');

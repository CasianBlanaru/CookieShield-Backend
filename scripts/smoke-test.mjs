#!/usr/bin/env node

/**
 * Read-only smoke tests for the deployed PixelCoda Shield Backend.
 *
 * Usage:
 *   npm run test:smoke
 *   API_BASE_URL=https://example.com API_KEY=test-api-key VISITOR_ID=v-demo-8f4a21c0 npm run test:smoke
 *
 * These checks use GET requests only. They never create, update, or delete data.
 */

import assert from 'node:assert/strict';

const baseUrl = (process.env.API_BASE_URL || 'https://cookie-shield-backend-six.vercel.app').replace(/\/+$/, '');
const apiKey = process.env.API_KEY || 'test-api-key';
const visitorId = process.env.VISITOR_ID || 'v-demo-8f4a21c0';

const checks = [
  {
    name: 'Platform health',
    path: '/up',
    validate: (body) => assert.equal(body.status, 'ok'),
  },
  {
    name: 'API health and version',
    path: '/api/test',
    validate: (body) => {
      assert.equal(body.status, 'ok');
      assert.equal(body.service, 'PixelCoda Shield Backend');
      assert.match(body.version, /^\d+\.\d+\.\d+$/);
    },
  },
  {
    name: 'Geo location',
    path: '/api/location',
    validate: (body) => {
      assert.equal(typeof body.country, 'string');
      assert.equal(typeof body.region, 'string');
    },
  },
  {
    name: 'Production configuration',
    path: `/api/prod/config.json?apiKey=${encodeURIComponent(apiKey)}&v=2.1.0`,
    validate: (body) => {
      assert.equal(body.data?.api_key, apiKey);
      assert.equal(body.data?.version, '2.1.0');
      assert.ok(Array.isArray(body.data?.categories));
      assert.ok(body.data.categories.length > 0);
    },
  },
  {
    name: 'Visitor consent lookup',
    path: `/api/prod/consent/${encodeURIComponent(visitorId)}?apiKey=${encodeURIComponent(apiKey)}`,
    validate: (body) => assert.equal(body.visitor_id, visitorId),
  },
  {
    name: 'Consent audit log',
    path: `/api/admin/consents/api-key/${encodeURIComponent(apiKey)}?page=1`,
    validate: (body) => {
      assert.ok(Array.isArray(body.data));
      assert.equal(typeof body.total, 'number');
    },
  },
];

let failures = 0;

console.log(`PixelCoda Shield smoke tests: ${baseUrl}\n`);

for (const check of checks) {
  try {
    const response = await fetch(new URL(check.path, baseUrl), {
      method: 'GET',
      headers: { accept: 'application/json' },
      signal: AbortSignal.timeout(15000),
    });

    assert.equal(response.status, 200, `Expected HTTP 200, received ${response.status}`);

    const contentType = response.headers.get('content-type') || '';
    assert.match(contentType, /application\/json/i, 'Expected an application/json response');

    const body = await response.json();
    check.validate(body);
    console.log(`PASS  ${check.name} (HTTP ${response.status})`);
  } catch (error) {
    failures += 1;
    console.error(`FAIL  ${check.name}: ${error.message}`);
  }
}

console.log(`\nResult: ${checks.length - failures}/${checks.length} checks passed.`);

if (failures > 0) {
  process.exitCode = 1;
}

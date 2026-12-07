import assert from 'node:assert/strict';

async function get(url) {
  const response = await fetch(url, { signal: AbortSignal.timeout(5000) });
  assert.ok(response.ok, `${url} returned HTTP ${response.status}`);
  return response;
}

try {
  const ml = await (await get('http://127.0.0.1:5001/health')).json();
  assert.equal(ml.face_processor_available, true);
  console.log('Face recognition processor initialized');

  const database = await (await get('http://127.0.0.1:5002/api/health/database')).json();
  assert.equal(database.status, 'healthy');
  await get('http://127.0.0.1:5002/api/docs');
  console.log('API and MongoDB ready');

  const page = await (await get('http://127.0.0.1:3000')).text();
  assert.match(page, /id=["']root["']/);
  console.log('React entry page served');
} catch (error) {
  console.error(error.message, error.cause?.message ?? '');
  process.exitCode = 1;
}

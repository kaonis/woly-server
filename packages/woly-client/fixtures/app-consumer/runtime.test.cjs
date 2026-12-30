const assert = require('node:assert/strict');
const { test } = require('node:test');
const { CncApi, NodeAgentApi } = require('@kaonis/woly-client');

test('CNC methods preserve positional arguments, authentication and JSON bodies', async (t) => {
  t.mock.method(globalThis, 'fetch', async (url, init) => {
    assert.equal(url, 'http://localhost:8080/api/hosts/Office%20Mac@Home/sleep');
    assert.equal(init.method, 'POST');
    assert.equal(init.headers.get('authorization'), 'Bearer operator-token');
    assert.equal(init.headers.get('idempotency-key'), 'sleep-once');
    assert.equal(init.headers.get('content-type'), 'application/json');
    assert.deepEqual(JSON.parse(init.body), { confirm: 'sleep' });
    return Response.json({ success: true });
  });
  const previousToken = CncApi.OpenAPI.TOKEN;
  CncApi.OpenAPI.TOKEN = async () => 'operator-token';
  t.after(() => {
    CncApi.OpenAPI.TOKEN = previousToken;
  });

  const result = CncApi.HostsService.postApiHostsSleep(
    'Office Mac@Home',
    { confirm: 'sleep' },
    'sleep-once',
  );
  assert.ok(result instanceof CncApi.CancelablePromise);
  assert.deepEqual(await result, { success: true });
});

test('node-agent errors use the node-agent ApiError and preserve status and body', async (t) => {
  t.mock.method(globalThis, 'fetch', async (url, init) => {
    assert.equal(url, 'http://localhost:8082/hosts/missing');
    assert.equal(init.headers.has('authorization'), false);
    return Response.json({ error: 'missing' }, { status: 404 });
  });

  await assert.rejects(NodeAgentApi.HostsService.getHosts1('missing'), (error) => {
    assert.ok(error instanceof NodeAgentApi.ApiError);
    assert.ok(!(error instanceof CncApi.ApiError));
    assert.equal(error.status, 404);
    assert.deepEqual(error.body, { error: 'missing' });
    return true;
  });
});

test(
  'cancel aborts an in-flight fetch and rejects with CancelError',
  { timeout: 2000 },
  async (t) => {
    const started = Promise.withResolvers();
    t.mock.method(globalThis, 'fetch', (_url, init) => {
      started.resolve(init.signal);
      return new Promise((_resolve, reject) => {
        init.signal.addEventListener('abort', () => reject(init.signal.reason), { once: true });
      });
    });

    const result = NodeAgentApi.HealthService.getHealth();
    const rejection = assert.rejects(Promise.resolve(result), NodeAgentApi.CancelError);
    const signal = await started.promise;
    result.cancel();

    assert.equal(signal.aborted, true);
    assert.equal(result.isCancelled, true);
    await rejection;
  },
);

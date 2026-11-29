import test from 'node:test';
import assert from 'node:assert/strict';
import { Stratus, runStratusCli } from '../desktop/stratus.mjs';

test('Stratus client maps read/write actions to CLI flags cleanly and rejects unsupported actions', async () => {
  const calls: string[][] = [];
  const s = new Stratus({
    runner: async args => {
      calls.push([...args]);
      return { ok: true, args };
    },
  });

  await s.callRead('overview', { project: 'hadron-browser' });
  await s.callRead('logs', { project: 'hadron-browser', filter: 'severity>=ERROR', limit: 25, demo: true });
  await s.callRead('objects', { project: 'hadron-browser', bucket: 'my-bucket', prefix: 'logs/' });
  await s.callRead('bqQuery', { project: 'hadron-browser', sql: 'SELECT 1' });
  await s.callWrite('vmAction', { project: 'hadron-browser', name: 'box-1', zone: 'us-central1-a', op: 'start' });
  await s.callWrite('toggleApi', { project: 'hadron-browser', service: 'compute.googleapis.com', op: 'enable' });

  assert.deepEqual(calls, [
    ['overview', '-p', 'hadron-browser'],
    ['logs', '--filter', 'severity>=ERROR', '--limit', '25', '-p', 'hadron-browser', '--demo'],
    ['storage', 'ls', 'my-bucket', 'logs/', '-p', 'hadron-browser'],
    ['bq', 'query', 'SELECT 1', '-p', 'hadron-browser'],
    ['vm', 'start', 'box-1', '--zone', 'us-central1-a', '-p', 'hadron-browser'],
    ['apis', 'enable', 'compute.googleapis.com', '-p', 'hadron-browser'],
  ]);

  await assert.rejects(() => s.callRead('notARealAction'), /Unsupported Stratus read action/);
  await assert.rejects(() => s.callWrite('notARealWrite'), /Unsupported Stratus write action/);
  await assert.rejects(() => s.callRead('objects', { bucket: 'bad bucket name!' }), /Invalid bucket/);
});

test('runStratusCli parses JSON output and surfaces JSON error payloads cleanly', async () => {
  const ok = await runStratusCli(['status'], {
    bin: 'stratus',
    exec: (_f, _a, _o, cb) => cb(null, JSON.stringify({ mode: 'gcloud', defaultProjectId: 'p1' }), ''),
  });
  assert.equal(ok.mode, 'gcloud');

  await assert.rejects(
    () => runStratusCli(['vm', 'list'], {
      bin: 'stratus',
      exec: (_f, _a, _o, cb) => cb(new Error('exit 1'), JSON.stringify({ error: '[403 PERMISSION_DENIED] Compute Engine API has not been used' }), ''),
    }),
    /403 PERMISSION_DENIED/,
  );
});

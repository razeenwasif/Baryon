import test from 'node:test';
import assert from 'node:assert/strict';
import { NexusPaneClient } from '../desktop/nexus-pane.mjs';

test('NexusPaneClient reads /v1/ui/snapshot, auth, track, points, and validates all write actions cleanly', async () => {
  const httpCalls: Array<{ url: string; method: string; body?: string }> = [];
  const cliCalls: string[][] = [];

  const client = new NexusPaneClient({
    coordinator: 'http://127.0.0.1:7420',
    token: 'test-tok',
    cli: 'nexus',
    http: async (url, options) => {
      httpCalls.push({ url, method: options.method, body: options.body });
      if (url.endsWith('/v1/ui/snapshot')) {
        return { status: 200, json: { pods: [{ pod_id: 'atlas', status: 'online' }], runs: [], ts: 123 } };
      }
      if (url.endsWith('/v1/ui/auth')) {
        return { status: 200, json: { auth_required: true, authenticated: true, role: 'admin', edition: 'core' } };
      }
      if (url.endsWith('/v1/jobs/j-missing/track')) {
        return { status: 404, text: 'not tracked' };
      }
      if (url.endsWith('/v1/jobs/j-1234/track')) {
        return { status: 200, json: { series: { loss: { step: [1, 2], value: [1.2, 0.8] } }, done: true } };
      }
      if (url.endsWith('/v1/nodes/forge/start')) {
        return { status: 200, json: { started: true } };
      }
      return { status: 200, json: { ok: true } };
    },
    runCli: async (_cli, args) => {
      cliCalls.push([...args]);
      return { stdout: 'submitted j-1234', stderr: '' };
    },
  });

  const snap = await client.callRead('snapshot');
  assert.equal(snap.connected, true);
  assert.equal(snap.pods[0].pod_id, 'atlas');
  assert.equal(snap.auth.role, 'admin');

  const trk = await client.callRead('jobTrack', { id: 'j-1234' });
  assert.deepEqual(trk.series.loss.value, [1.2, 0.8]);
  const trkEmpty = await client.callRead('jobTrack', { id: 'j-missing' });
  assert.deepEqual(trkEmpty.series, {});

  await client.callRead('jobPoints', { id: 'j-1234', metric: 'train/loss', lo: 0, hi: 100 });
  await client.callRead('artifactFiles', { name: 'smoke-adapter', version: 0 });

  await client.callWrite('submitJob', { target: 'gpu', pod: 'forge', name: 'train-v1', command: 'python train.py' });
  await client.callWrite('approveTicket', { id: 'j-1234' });
  await client.callWrite('submitSweep', {
    name: 'lr-sweep',
    command: 'python train.py',
    accelerator: 'cuda',
    gpu_memory_gb: 8,
    sweep: { parameters: [{ name: 'lr', values: ['1e-4', '3e-4'] }], max_concurrent: 1 },
  });
  await client.callWrite('startNode', { id: 'forge' });
  await client.callWrite('serveModel', { model: 'codegemma', plan: 'forge-only', context: 8192 });
  await client.callWrite('stopServing');
  await client.callWrite('downloadModel', { node: 'forge', url: 'ollama:qwen3:8b' });
  await client.callWrite('deleteModelFile', { node: 'forge', file: 'codegemma.gguf' });
  await client.callWrite('serveImages', { node: 'forge' });
  await client.callWrite('stopImages');
  await client.callWrite('remoteModel', { action: 'add', model: 'anthropic/claude-sonnet' });
  await client.callWrite('registerModelVersion', { new_model_name: 'adapter', run_id: 'j-1234', pod_id: 'atlas' });
  await client.callWrite('setModelStage', { id: 'ver-1', stage: 'production' });
  await client.callWrite('deleteModelVersion', { id: 'ver-1' });
  await client.callWrite('deleteRegistryModel', { id: 'mod-1' });
  await client.callWrite('markNoticeRead', { id: 'n-1' });
  await client.callWrite('markAllRead');
  await client.callWrite('clearNotifications');

  assert.deepEqual(cliCalls, [
    ['gpu', '--on', 'forge', '--name', 'train-v1', '--', 'python train.py'],
    ['approve', 'j-1234'],
  ]);
  assert.deepEqual(httpCalls.map(c => `${c.method} ${c.url}`), [
    'GET http://127.0.0.1:7420/v1/ui/snapshot',
    'GET http://127.0.0.1:7420/v1/ui/auth',
    'GET http://127.0.0.1:7420/v1/jobs/j-1234/track',
    'GET http://127.0.0.1:7420/v1/jobs/j-missing/track',
    'GET http://127.0.0.1:7420/v1/jobs/j-1234/points?metric=train%2Floss&lo=0&hi=100',
    'GET http://127.0.0.1:7420/v1/ui/artifacts/smoke-adapter/v0/files',
    'POST http://127.0.0.1:7420/v1/jobs',
    'POST http://127.0.0.1:7420/v1/nodes/forge/start',
    'POST http://127.0.0.1:7420/v1/inference/serve',
    'POST http://127.0.0.1:7420/v1/inference/stop',
    'POST http://127.0.0.1:7420/v1/models/download',
    'POST http://127.0.0.1:7420/v1/inference/delete',
    'POST http://127.0.0.1:7420/v1/inference/images/serve',
    'POST http://127.0.0.1:7420/v1/inference/images/stop',
    'POST http://127.0.0.1:7420/v1/inference/remote',
    'POST http://127.0.0.1:7420/v1/registry/versions',
    'PATCH http://127.0.0.1:7420/v1/registry/versions/ver-1/stage',
    'DELETE http://127.0.0.1:7420/v1/registry/versions/ver-1',
    'DELETE http://127.0.0.1:7420/v1/registry/models/mod-1',
    'POST http://127.0.0.1:7420/v1/notifications/n-1/read',
    'POST http://127.0.0.1:7420/v1/notifications/read-all',
    'DELETE http://127.0.0.1:7420/v1/notifications',
  ]);

  await assert.rejects(() => client.callRead('badAction'), /Unsupported Nexus read action/);
  await assert.rejects(() => client.callWrite('badWrite'), /Unsupported Nexus write action/);
  await assert.rejects(() => client.callWrite('stopJob', { id: 'bad id!' }), /Invalid job ID/);
  await assert.rejects(() => client.callWrite('deleteModelFile', { node: 'forge', file: '../secret' }), /Invalid model file/);
  await assert.rejects(() => client.callWrite('setModelStage', { id: 'ver-1', stage: 'invalid' }), /Invalid model stage/);
});

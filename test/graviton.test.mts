import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Graviton, gravitonSocketRequest, readGravitonHosts } from '../desktop/graviton.mjs';

test('readGravitonHosts parses local + paired hosts.json safely', t => {
  const dir = mkdtempSync(join(tmpdir(), 'fairy-grav-hosts-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const hostsFile = join(dir, 'hosts.json');
  writeFileSync(hostsFile, JSON.stringify({
    default: 'build-mac',
    hosts: [{ name: 'build-mac', address: '100.64.0.2', port: 7843, host_name: 'build-server' }],
  }));

  const parsed = readGravitonHosts(hostsFile);
  assert.equal(parsed.defaultHost, 'build-mac');
  assert.equal(parsed.hosts.length, 2);
  assert.equal(parsed.hosts[0].name, 'local');
  assert.equal(parsed.hosts[0].local, true);
  assert.equal(parsed.hosts[1].name, 'build-mac');
  assert.equal(parsed.hosts[1].address, '100.64.0.2');
  assert.equal(parsed.hosts[1].isDefault, true);
});

test('Graviton unix socket client handles unary RPCs, streaming pull/exec frames, errors, and allow-lists', async t => {
  const dir = mkdtempSync(join(tmpdir(), 'fairy-grav-sock-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const sockPath = join(dir, 'gravitond.sock');
  const received: any[] = [];

  const server = createServer(conn => {
    let buf = '';
    conn.on('data', chunk => {
      buf += chunk.toString('utf8');
      const nl = buf.indexOf('\n');
      if (nl < 0) return;
      const req = JSON.parse(buf.slice(0, nl));
      received.push(req);
      if (req.method === 'ping') {
        conn.write(`${JSON.stringify({ type: 'pong', data: { protocol: 2 } })}\n`);
      } else if (req.method === 'engine_info') {
        conn.write(`${JSON.stringify({ type: 'engine', data: { version: '0.3.0', protocol: 2, kernel: '6.12.118-graviton', arch: 'arm64', cpus: 8, memory_bytes: 16e9, memory_used_bytes: 2e9, disk_bytes: 1e11, disk_used_bytes: 5e9, rosetta: true } })}\n`);
      } else if (req.method === 'list_containers') {
        conn.write(`${JSON.stringify({ type: 'containers', data: [{ id: 'c123456', name: 'web', image: 'nginx:alpine', status: 'running', ports: [], mounts: [], created_at: 1795000000 }] })}\n`);
      } else if (req.method === 'pull') {
        conn.write(`${JSON.stringify({ type: 'pull_progress', data: { stage: 'resolved', layers: 1, total_bytes: 1024 } })}\n`);
        conn.write(`${JSON.stringify({ type: 'image', data: { reference: req.params.reference, repository: 'alpine', tag: 'latest', digest: 'sha256:abc', size_bytes: 1024, architecture: 'arm64', used_by: 0 } })}\n`);
      } else if (req.method === 'exec') {
        conn.write(`${JSON.stringify({ type: 'exec_output', data: { stream: 'stdout', data: [...Buffer.from('hello ')] } })}\n`);
        conn.write(`${JSON.stringify({ type: 'exec_output', data: { stream: 'stderr', data: [...Buffer.from('warn\n')] } })}\n`);
        conn.write(`${JSON.stringify({ type: 'exec_exited', data: { code: 0 } })}\n`);
      } else if (req.method === 'read_file') {
        conn.write(`${JSON.stringify({ type: 'file', data: { path: req.params.path, size: 5, data: [...Buffer.from('hello')], truncated: false } })}\n`);
      } else if (req.method === 'remove') {
        conn.write(`${JSON.stringify({ type: 'error', data: { message: 'cannot remove running container' } })}\n`);
      }
    });
  });

  await new Promise<void>(resolve => server.listen(sockPath, resolve));
  t.after(() => server.close());

  const g = new Graviton({ socketPath: sockPath });

  const pong = await g.callRead('local', 'ping');
  assert.equal(pong.protocol, 2);

  const info = await g.callRead('local', 'engineInfo');
  assert.equal(info.rosetta, true);

  const containers = await g.callRead('local', 'listContainers');
  assert.equal(containers[0].name, 'web');

  const pulled = await g.callWrite('local', 'pull', { reference: 'alpine:latest' });
  assert.equal(pulled.layers, 1);
  assert.equal(pulled.image.repository, 'alpine');

  const execed = await g.callWrite('local', 'exec', { id: 'c123456', command: 'echo hello' });
  assert.equal(execed.code, 0);
  assert.equal(execed.stdout, 'hello ');
  assert.equal(execed.stderr, 'warn\n');

  const file = await g.callRead('local', 'readFile', { id: 'c123456', path: '/etc/hostname' });
  assert.equal(file.binary, false);
  assert.equal(file.text, 'hello');

  await assert.rejects(() => g.callWrite('local', 'remove', { id: 'c123456' }), /cannot remove running container/);
  await assert.rejects(() => g.callRead('local', 'notARealAction'), /Unsupported Graviton read action/);
  await assert.rejects(() => g.callWrite('local', 'notARealWrite'), /Unsupported Graviton write action/);

  const rawRes = await gravitonSocketRequest(sockPath, { method: 'ping' });
  assert.equal(rawRes.terminal.type, 'pong');
  assert.ok(received.some(r => r.method === 'pull' && r.params.progress === true));
});

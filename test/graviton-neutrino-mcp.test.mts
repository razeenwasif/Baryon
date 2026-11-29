import test from 'node:test';
import assert from 'node:assert/strict';
import {
  GRAVITON_MCP_TOOLS,
  createGravitonMcpHandler,
  type GravExecFn,
} from '../desktop/graviton-mcp.mjs';
import {
  NEUTRINO_MCP_TOOLS,
  createNeutrinoMcpHandler,
} from '../desktop/neutrino-mcp.mjs';
import { Neutrino, type NeutrinoCaller } from '../desktop/neutrino.mjs';

test('graviton-mcp handles initialize, tools/list, status, ps, exec, and validation errors', async () => {
  const calls: Array<{ bin: string; args: string[] }> = [];
  const exec: GravExecFn = async (bin, args) => {
    calls.push({ bin, args });
    if (args.includes('ping')) return { stdout: 'gravitond is up (protocol v2)\n', stderr: '' };
    if (args.includes('info')) return { stdout: 'Graviton 0.3.0\n', stderr: '' };
    if (args.includes('hosts')) return { stdout: 'mini (online)\n', stderr: '' };
    if (args.includes('ps')) return { stdout: 'CONTAINER   IMAGE\n', stderr: '' };
    if (args.includes('exec')) return { stdout: 'hello from container\n', stderr: '' };
    return { stdout: 'ok\n', stderr: '' };
  };

  const handler = createGravitonMcpHandler({ gravBin: '/usr/local/bin/grav', exec });

  const invalid = await handler.handleMessage({ id: 9, method: 'ping' });
  assert.equal(invalid?.error?.code, -32600);

  const init = await handler.handleMessage({ jsonrpc: '2.0', id: 1, method: 'initialize' });
  assert.equal((init?.result as { serverInfo?: { name?: string } })?.serverInfo?.name, 'graviton-mcp');

  const notify = await handler.handleMessage({ jsonrpc: '2.0', method: 'notifications/initialized' });
  assert.equal(notify, null);

  const list = await handler.handleMessage({ jsonrpc: '2.0', id: 2, method: 'tools/list' });
  assert.equal((list?.result as { tools?: unknown[] })?.tools?.length, GRAVITON_MCP_TOOLS.length);

  const statusRes = await handler.handleMessage({
    jsonrpc: '2.0',
    id: 3,
    method: 'tools/call',
    params: { name: 'graviton_status', arguments: {} },
  });
  assert.equal((statusRes?.result as { isError?: boolean })?.isError, false);
  const statusStructured = (statusRes?.result as { structuredContent?: Record<string, string> })?.structuredContent;
  assert.equal(statusStructured?.ping, 'gravitond is up (protocol v2)');

  const psRes = await handler.handleMessage({
    jsonrpc: '2.0',
    id: 4,
    method: 'tools/call',
    params: { name: 'graviton_ps', arguments: { all: true, host: 'mini' } },
  });
  assert.equal((psRes?.result as { isError?: boolean })?.isError, false);
  assert.deepEqual(calls.at(-1)?.args, ['--host', 'mini', 'ps', '-a']);

  const execRes = await handler.handleMessage({
    jsonrpc: '2.0',
    id: 5,
    method: 'tools/call',
    params: { name: 'graviton_exec', arguments: { container: 'api', command: 'echo hi' } },
  });
  assert.equal((execRes?.result as { isError?: boolean })?.isError, false);
  assert.deepEqual(calls.at(-1)?.args, ['exec', 'api', '/bin/sh', '-c', 'echo hi']);

  const badHost = await handler.handleMessage({
    jsonrpc: '2.0',
    id: 6,
    method: 'tools/call',
    params: { name: 'graviton_ps', arguments: { host: 'bad host!' } },
  });
  assert.equal((badHost?.result as { isError?: boolean })?.isError, true);

  const unknownTool = await handler.handleMessage({
    jsonrpc: '2.0',
    id: 7,
    method: 'tools/call',
    params: { name: 'graviton_unknown', arguments: {} },
  });
  assert.equal((unknownTool?.result as { isError?: boolean })?.isError, true);
});

test('neutrino-mcp handles initialize, tools/list, status, vault, and errors', async () => {
  const seen: Array<{ method: string; params: Record<string, unknown> }> = [];
  const fakeCall = (async (method: string, params: Record<string, unknown> = {}) => {
    seen.push({ method, params });
    switch (method) {
      case 'engine_info':
        return { version: '0.1.0', protocol: 8, role: 'server', repos: 79 };
      case 'ci_info':
        return { graviton: true, budget_cpus: 10, used_cpus: 0, running: 0, queued: 0 };
      case 'inbox':
        return { waiting: [], ready: [], open: [], runs: [], events: [] };
      case 'mirrors':
        return [];
      case 'list_repos':
        return [{ id: 'graviton', name: 'graviton', path: '/repos/graviton.git', bare: true, head: null, error: null }];
      case 'list_secrets':
        return [{ name: 'NPM_TOKEN', kind: 'standard', updated_at: 1700000000 }];
      case 'list_variables':
        return [{ name: 'RUST_LOG', value: 'info', updated_at: 1700000000 }];
      case 'list_environments':
        return [{ name: 'production', require_approval: true, branches: ['main'] }];
      default:
        return {};
    }
  }) as NeutrinoCaller;
  const neutrino = new Neutrino({ call: fakeCall });
  const handler = createNeutrinoMcpHandler({ neutrino });

  const init = await handler.handleMessage({ jsonrpc: '2.0', id: 1, method: 'initialize' });
  assert.equal((init?.result as { serverInfo?: { name?: string } })?.serverInfo?.name, 'neutrino-mcp');

  const list = await handler.handleMessage({ jsonrpc: '2.0', id: 2, method: 'tools/list' });
  assert.equal((list?.result as { tools?: unknown[] })?.tools?.length, NEUTRINO_MCP_TOOLS.length);

  const status = await handler.handleMessage({
    jsonrpc: '2.0',
    id: 3,
    method: 'tools/call',
    params: { name: 'neutrino_status', arguments: {} },
  });
  assert.equal((status?.result as { isError?: boolean })?.isError, false);
  const statusData = (status?.result as { structuredContent?: { connected?: boolean; repos?: number } })?.structuredContent;
  assert.equal(statusData?.connected, true);
  assert.equal(statusData?.repos, 79);

  const vault = await handler.handleMessage({
    jsonrpc: '2.0',
    id: 4,
    method: 'tools/call',
    params: { name: 'neutrino_vault', arguments: { repo: 'graviton' } },
  });
  assert.equal((vault?.result as { isError?: boolean })?.isError, false);
  const vaultData = (vault?.result as { structuredContent?: { secrets?: unknown[]; variables?: unknown[]; environments?: unknown[] } })?.structuredContent;
  assert.equal(vaultData?.secrets?.length, 1);
  assert.equal(vaultData?.variables?.length, 1);
  assert.equal(vaultData?.environments?.length, 1);

  const unknownTool = await handler.handleMessage({
    jsonrpc: '2.0',
    id: 5,
    method: 'tools/call',
    params: { name: 'neutrino_unknown', arguments: {} },
  });
  assert.equal((unknownTool?.result as { isError?: boolean })?.isError, true);
});

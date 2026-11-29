import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  MCP_APP_RECIPES,
  checkMcpApp,
  installOrUpdateMcpApp,
  type ExecFn,
  type McpConnectorStoreLike,
} from '../desktop/mcp-installer.mjs';
import { LOCAL } from '../desktop/remote-channels.mjs';

test('LOCAL remote-channels includes mcp-app-check and mcp-app-install', () => {
  assert.ok(LOCAL.includes('mcp-app-check'));
  assert.ok(LOCAL.includes('mcp-app-install'));
  assert.ok(MCP_APP_RECIPES.quark);
  assert.ok(MCP_APP_RECIPES.stratus);
  assert.ok(MCP_APP_RECIPES.nexus);
  assert.ok(MCP_APP_RECIPES.proton);
  assert.ok(MCP_APP_RECIPES.graviton);
  assert.ok(MCP_APP_RECIPES.neutrino);
});

test('checkMcpApp detects installed binary, version, missing deps, GitHub release update, and MCP tools', async () => {
  const root = mkdtempSync(join(tmpdir(), 'mcp-installer-check-'));
  try {
    const homeDir = join(root, 'home');
    const configDir = join(root, 'config');
    const localBin = join(homeDir, '.local', 'bin');
    const brewBin = join(root, 'bin', 'brew');
    mkdirSync(localBin, { recursive: true });
    mkdirSync(join(root, 'bin'), { recursive: true });

    const stratusBin = join(localBin, 'stratus');
    writeFileSync(stratusBin, '#!/bin/sh\necho stratus\n', 'utf8');
    writeFileSync(brewBin, '#!/bin/sh\necho brew\n', 'utf8');

    const exec: ExecFn = async (bin, args) => {
      if (bin === stratusBin && args.includes('--version')) {
        return { stdout: 'stratus 1.2.0\n', stderr: '' };
      }
      return { stdout: '', stderr: '' };
    };

    const fetchImpl = (async (url: string | URL | Request) => {
      assert.match(String(url), /api\.github\.com\/repos\/example-org\/stratus\/releases\/latest/);
      return new Response(
        JSON.stringify({
          tag_name: 'v1.4.0',
          html_url: 'https://github.com/example-org/stratus/releases/tag/v1.4.0',
          assets: [
            { name: 'stratus-darwin-arm64.tar.gz', browser_download_url: 'https://example.invalid/stratus.tar.gz' },
          ],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      );
    }) as typeof fetch;

    const status = await checkMcpApp(
      { pluginId: 'stratus', tap: 'example-org/tap', githubRepo: 'example-org/stratus' },
      {
        homeDir,
        configDir,
        brewBin,
        exec,
        fetchImpl,
        probe: async () => ({
          healthy: true,
          toolCount: 3,
          tools: ['stratus_status', 'stratus_list_vms', 'stratus_overview'],
          serverName: 'stratus-mcp',
          serverVersion: '1.2.0',
        }),
      },
    );

    assert.equal(status.installed, true);
    assert.equal(status.binaryPath, stratusBin);
    assert.equal(status.version, 'stratus 1.2.0');
    assert.equal(status.healthy, true);
    assert.equal(status.toolCount, 3);
    assert.equal(status.configuredTap, 'example-org/tap');
    assert.equal(status.configuredRepo, 'example-org/stratus');
    assert.equal(status.latestRelease?.tagName, 'v1.4.0');
    assert.equal(status.updateAvailable, true);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('installOrUpdateMcpApp bundled mode writes standalone script, executable wrapper, and avoids duplicate connectors', async () => {
  const root = mkdtempSync(join(tmpdir(), 'mcp-installer-bundled-'));
  try {
    const homeDir = join(root, 'home');
    const configDir = join(root, 'config');
    const desktopDir = join(root, 'desktop');
    const nodeBin = join(root, 'node');
    mkdirSync(desktopDir, { recursive: true });
    writeFileSync(nodeBin, '#!/bin/sh\n', 'utf8');
    writeFileSync(join(desktopDir, 'quark-mcp.mjs'), 'export function startQuarkMcpServer() { return { closed: Promise.resolve() }; }\n', 'utf8');

    const added: Array<{ name: string; kind: string; target: string }> = [];
    const connectors: McpConnectorStoreLike = {
      state: () => added,
      add: item => {
        added.push(item);
      },
    };

    const probe = async () => ({
      healthy: true,
      toolCount: 9,
      tools: ['quark_status', 'quark_list_books'],
    });

    const first = await installOrUpdateMcpApp(
      { pluginId: 'quark', mode: 'install', source: 'bundled', autoConnect: true },
      { homeDir, configDir, desktopDir, nodeBin, brewBin: '', probe, connectors },
    );

    assert.equal(first.ok, true);
    assert.equal(first.method, 'bundled');
    assert.equal(first.connected, true);
    assert.equal(added.length, 1);
    assert.equal(added[0].name, 'quark');
    assert.ok(existsSync(join(homeDir, '.local', 'lib', 'baryon-mcp', 'quark-mcp.mjs')));
    assert.ok(existsSync(join(homeDir, '.local', 'lib', 'baryon-mcp', 'run-quark-mcp.mjs')));
    const wrapper = readFileSync(join(homeDir, '.local', 'bin', 'quark-mcp'), 'utf8');
    assert.match(wrapper, /run-quark-mcp\.mjs/);

    const second = await installOrUpdateMcpApp(
      { pluginId: 'quark', mode: 'update', source: 'bundled', autoConnect: true },
      { homeDir, configDir, desktopDir, nodeBin, brewBin: '', probe, connectors },
    );
    assert.equal(second.ok, true);
    assert.equal(added.length, 1);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('installOrUpdateMcpApp runs brew tap + install and brew upgrade on update', async () => {
  const root = mkdtempSync(join(tmpdir(), 'mcp-installer-brew-'));
  try {
    const homeDir = join(root, 'home');
    const configDir = join(root, 'config');
    const brewBin = join(root, 'bin', 'brew');
    mkdirSync(join(root, 'bin'), { recursive: true });
    writeFileSync(brewBin, '#!/bin/sh\n', 'utf8');

    const brewCalls: string[][] = [];
    let tapped = false;
    const exec: ExecFn = async (bin, args) => {
      if (bin === brewBin) {
        brewCalls.push(args);
        if (args[0] === 'tap' && args.length === 1) {
          return { stdout: tapped ? 'example-org/tap\n' : 'homebrew/core\n', stderr: '' };
        }
        if (args[0] === 'tap' && args[1] === 'example-org/tap') {
          tapped = true;
          return { stdout: 'Tapped example-org/tap\n', stderr: '' };
        }
        if (args[0] === 'install') {
          mkdirSync(join(homeDir, '.local', 'bin'), { recursive: true });
          writeFileSync(join(homeDir, '.local', 'bin', 'nexus-mcp'), '#!/bin/sh\n', 'utf8');
          return { stdout: 'Installed nexus-mcp\n', stderr: '' };
        }
        if (args[0] === 'upgrade') {
          return { stdout: 'Upgraded nexus-mcp\n', stderr: '' };
        }
      }
      return { stdout: 'nexus-mcp 0.2.0\n', stderr: '' };
    };

    const probe = async () => ({ healthy: true, toolCount: 4, tools: ['nexus_status'] });

    const installRes = await installOrUpdateMcpApp(
      { pluginId: 'nexus', mode: 'install', source: 'brew', tap: 'example-org/tap', autoConnect: false },
      { homeDir, configDir, brewBin, exec, probe },
    );
    assert.equal(installRes.method, 'brew');
    assert.deepEqual(brewCalls, [
      ['tap'],
      ['tap', 'example-org/tap'],
      ['install', 'example-org/tap/nexus-mcp'],
    ]);

    brewCalls.length = 0;
    const updateRes = await installOrUpdateMcpApp(
      { pluginId: 'nexus', mode: 'update', source: 'brew', autoConnect: false },
      { homeDir, configDir, brewBin, exec, probe },
    );
    assert.equal(updateRes.method, 'brew');
    assert.deepEqual(brewCalls, [
      ['tap'],
      ['upgrade', 'example-org/tap/nexus-mcp'],
    ]);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('installOrUpdateMcpApp downloads and installs matching GitHub Release asset', async () => {
  const root = mkdtempSync(join(tmpdir(), 'mcp-installer-gh-'));
  try {
    const homeDir = join(root, 'home');
    const configDir = join(root, 'config');
    const tarCalls: string[][] = [];

    const fetchImpl = (async (url: string | URL | Request) => {
      const s = String(url);
      if (s.includes('api.github.com')) {
        return new Response(
          JSON.stringify({
            tag_name: 'v2.0.1',
            assets: [
              { name: 'nexus-mcp-linux-x86_64.tar.gz', browser_download_url: 'https://example.invalid/linux.tar.gz' },
              { name: 'nexus-mcp-darwin-arm64.tar.gz', browser_download_url: 'https://example.invalid/darwin-arm64.tar.gz' },
            ],
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      }
      assert.equal(s, 'https://example.invalid/darwin-arm64.tar.gz');
      return new Response(new Uint8Array([1, 2, 3, 4]), { status: 200 });
    }) as typeof fetch;

    const exec: ExecFn = async (bin, args) => {
      if (bin.endsWith('tar')) {
        tarCalls.push(args);
        const destIdx = args.indexOf('-C');
        const destDir = destIdx >= 0 ? args[destIdx + 1] : '';
        writeFileSync(join(destDir, 'nexus-mcp'), '#!/bin/sh\necho nexus\n', 'utf8');
        return { stdout: '', stderr: '' };
      }
      return { stdout: 'nexus-mcp 2.0.1\n', stderr: '' };
    };

    const res = await installOrUpdateMcpApp(
      { pluginId: 'nexus', mode: 'install', source: 'github-release', githubRepo: 'example-org/nexus', autoConnect: false },
      {
        homeDir,
        configDir,
        platform: 'darwin',
        arch: 'arm64',
        brewBin: '',
        tarBin: '/usr/bin/tar',
        exec,
        fetchImpl,
        probe: async () => ({ healthy: true, toolCount: 2, tools: ['nexus_fleet', 'nexus_jobs'] }),
      },
    );

    assert.equal(res.method, 'github-release');
    assert.equal(tarCalls.length, 1);
    assert.ok(existsSync(join(homeDir, '.local', 'bin', 'nexus-mcp')));
    assert.equal(res.status.installedRelease, 'v2.0.1');
    assert.equal(res.status.updateAvailable, false);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('mcp-installer rejects invalid tap/repo strings and unknown plugin ids', async () => {
  await assert.rejects(() => checkMcpApp({ pluginId: 'nonexistent-plugin' }), /Unsupported MCP app plugin/);
  await assert.rejects(() => checkMcpApp({ pluginId: 'stratus', tap: 'bad tap with spaces' }), /Invalid Homebrew tap format/);
  await assert.rejects(() => checkMcpApp({ pluginId: 'stratus', githubRepo: 'not-a-repo' }), /Invalid GitHub repository format/);
});

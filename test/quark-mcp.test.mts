import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  MCP_PROTOCOL_VERSION,
  QUARK_MCP_TOOLS,
  createQuarkMcpHandler,
  type QuarkExecFn,
} from '../desktop/quark-mcp.mjs';

test('quark-mcp handles initialize, tools/list, library, pdf tools, projects, open/print, and errors', async () => {
  const root = mkdtempSync(join(tmpdir(), 'quark-mcp-test-'));
  try {
    const dataDir = join(root, 'data');
    const docsDir = join(root, 'writing');
    const pdfA = join(root, 'systems.pdf');
    const pdfB = join(root, 'algorithms.pdf');
    mkdirSync(dataDir, { recursive: true });
    mkdirSync(docsDir, { recursive: true });
    writeFileSync(pdfA, '%PDF-1.4\n', 'utf8');
    writeFileSync(pdfB, '%PDF-1.4\n', 'utf8');
    writeFileSync(join(docsDir, 'notes.md'), '# Notes\n', 'utf8');
    writeFileSync(join(docsDir, 'paper.tex'), '\\documentclass{article}\n', 'utf8');

    writeFileSync(
      join(dataDir, 'library.json'),
      JSON.stringify({
        books: [
          {
            path: pdfA,
            root: root,
            shelf: 'Systems',
            size: 1024,
            mtime: 1700000000,
            in_cloud: false,
            title: 'Distributed Systems',
            author: 'A. Author',
            pages: 320,
          },
          {
            path: pdfB,
            root: root,
            shelf: 'Theory',
            size: 2048,
            mtime: 1700000100,
            in_cloud: false,
            title: 'Graph Algorithms',
            author: 'B. Author',
            pages: 210,
          },
        ],
        names: [],
        read: [pdfA],
      }),
      'utf8',
    );

    writeFileSync(
      join(dataDir, 'settings.toml'),
      [
        'library_folders = ["~/Books"]',
        'tex_projects = [',
        '  "/tmp/tex-alpha",',
        '  "/tmp/tex-beta",',
        ']',
        'tex_parent = "/tmp"',
        `docs_folder = "${docsDir.replace(/\\/g, '\\\\')}"`,
        'docs_recent = ["notes.md"]',
      ].join('\n'),
      'utf8',
    );

    const calls: Array<{ bin: string; args: string[] }> = [];
    const exec: QuarkExecFn = async (bin, args) => {
      calls.push({ bin, args });
      if (bin.endsWith('quark') && args.includes('--version')) {
        return { stdout: 'quark 0.1.0\n', stderr: '' };
      }
      if (bin.endsWith('quark') && args[0] === '--print') {
        return { stdout: 'printed ok\n', stderr: '' };
      }
      if (bin.endsWith('pdfinfo')) {
        if (args[0] === '-v') return { stdout: '', stderr: 'pdfinfo version 24.08.0\n' };
        return {
          stdout: 'Title:          Distributed Systems\nPages:          320\nPage size:      612 x 792 pts\n',
          stderr: '',
        };
      }
      if (bin.endsWith('pdftotext')) {
        if (args[0] === '-v') return { stdout: '', stderr: 'pdftotext version 24.08.0\n' };
        if (args.includes('-f')) {
          return { stdout: 'Page 1 content\fPage 2 Raft consensus protocol\n', stderr: '' };
        }
        return {
          stdout: 'Intro page\fConsensus algorithms and Paxos\fRaft consensus leader election\n',
          stderr: '',
        };
      }
      if (bin === '/usr/bin/open') {
        return { stdout: '', stderr: '' };
      }
      return { stdout: '', stderr: '' };
    };

    const handler = createQuarkMcpHandler({
      quarkBin: '/usr/local/bin/quark',
      quarkApp: '/Applications/Quark.app',
      dataDir,
      pdfinfoBin: '/opt/homebrew/bin/pdfinfo',
      pdftotextBin: '/opt/homebrew/bin/pdftotext',
      openBin: '/usr/bin/open',
      exec,
    });

    const invalid = await handler.handleMessage({ id: 9, method: 'ping' });
    assert.equal(invalid?.error?.code, -32600);

    const init = await handler.handleMessage({ jsonrpc: '2.0', id: 1, method: 'initialize' });
    const initResult = init?.result as { protocolVersion?: string; serverInfo?: { name?: string } };
    assert.equal(initResult?.protocolVersion, MCP_PROTOCOL_VERSION);
    assert.equal(initResult?.serverInfo?.name, 'quark-mcp');

    const notify = await handler.handleMessage({ jsonrpc: '2.0', method: 'notifications/initialized' });
    assert.equal(notify, null);

    const ping = await handler.handleMessage({ jsonrpc: '2.0', id: 10, method: 'ping' });
    assert.equal((ping?.result as { initialized?: boolean })?.initialized, true);

    const list = await handler.handleMessage({ jsonrpc: '2.0', id: 2, method: 'tools/list' });
    assert.equal((list?.result as { tools?: unknown[] })?.tools?.length, QUARK_MCP_TOOLS.length);

    const status = await handler.callTool('quark_status') as {
      counts: { books: number; read: number; shelves: number; texProjects: number };
      pdfTools: { pdfinfo: { available: boolean }; pdftotext: { available: boolean } };
    };
    assert.equal(status.counts.books, 2);
    assert.equal(status.counts.read, 1);
    assert.equal(status.counts.shelves, 2);
    assert.equal(status.counts.texProjects, 2);
    assert.equal(status.pdfTools.pdfinfo.available, true);
    assert.equal(status.pdfTools.pdftotext.available, true);

    const allBooks = await handler.callTool('quark_list_books') as { totalMatched: number };
    assert.equal(allBooks.totalMatched, 2);

    const byShelf = await handler.callTool('quark_list_books', { shelf: 'theory' }) as {
      totalMatched: number;
      books: Array<{ title: string }>;
    };
    assert.equal(byShelf.totalMatched, 1);
    assert.equal(byShelf.books[0].title, 'Graph Algorithms');

    const byQuery = await handler.callTool('quark_list_books', { query: 'distributed' }) as { totalMatched: number };
    assert.equal(byQuery.totalMatched, 1);

    const unread = await handler.callTool('quark_list_books', { unreadOnly: true }) as {
      totalMatched: number;
      books: Array<{ path: string }>;
    };
    assert.equal(unread.totalMatched, 1);
    assert.equal(unread.books[0].path, pdfB);

    const shelves = await handler.callTool('quark_list_shelves') as {
      totalBooks: number;
      shelves: Array<{ shelf: string; count: number; totalPages: number }>;
    };
    assert.equal(shelves.totalBooks, 2);
    assert.equal(shelves.shelves.length, 2);

    const bookInfo = await handler.callTool('quark_get_book', { title: 'Distributed Systems' }) as {
      exists: boolean;
      pdfinfo: Record<string, string>;
    };
    assert.equal(bookInfo.exists, true);
    assert.equal(bookInfo.pdfinfo.Pages, '320');

    const pages = await handler.callTool('quark_read_pdf_pages', {
      title: 'Distributed Systems',
      firstPage: 1,
      lastPage: 2,
    }) as { text: string; truncated: boolean };
    assert.equal(pages.truncated, false);
    assert.match(pages.text, /Raft consensus/);

    const search = await handler.callTool('quark_search_pdf', {
      path: pdfA,
      query: 'consensus',
    }) as { matchCount: number; matches: Array<{ page: number }> };
    assert.equal(search.matchCount, 2);
    assert.deepEqual(search.matches.map(m => m.page), [2, 3]);

    const projects = await handler.callTool('quark_list_projects') as {
      tex_projects: string[];
      docs_files: string[];
    };
    assert.deepEqual(projects.tex_projects, ['/tmp/tex-alpha', '/tmp/tex-beta']);
    assert.equal(projects.docs_files.length, 2);

    const opened = await handler.callTool('quark_open', { title: 'Graph Algorithms' }) as { opened: boolean };
    assert.equal(opened.opened, true);
    assert.deepEqual(calls.at(-1), { bin: '/usr/bin/open', args: ['-a', '/Applications/Quark.app', pdfB] });

    const printed = await handler.callTool('quark_print', { path: pdfA }) as { printed: boolean };
    assert.equal(printed.printed, true);
    assert.deepEqual(calls.at(-1), { bin: '/usr/local/bin/quark', args: ['--print', pdfA] });

    const missingErr = await handler.handleMessage({
      jsonrpc: '2.0',
      id: 11,
      method: 'tools/call',
      params: { name: 'quark_read_pdf_pages', arguments: { path: join(root, 'missing.pdf') } },
    });
    assert.equal((missingErr?.result as { isError?: boolean })?.isError, true);

    const rangeErr = await handler.handleMessage({
      jsonrpc: '2.0',
      id: 12,
      method: 'tools/call',
      params: { name: 'quark_read_pdf_pages', arguments: { path: pdfA, firstPage: 1, lastPage: 30 } },
    });
    assert.equal((rangeErr?.result as { isError?: boolean })?.isError, true);

    const unknownErr = await handler.handleMessage({
      jsonrpc: '2.0',
      id: 13,
      method: 'tools/call',
      params: { name: 'quark_unknown', arguments: {} },
    });
    assert.equal((unknownErr?.result as { isError?: boolean })?.isError, true);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

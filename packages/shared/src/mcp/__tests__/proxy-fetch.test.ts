import { afterEach, describe, expect, it } from 'bun:test';
import { createServer } from 'node:http';
import { createMcpTransportFetch, resolveMcpProxyForUrl } from '../proxy-fetch.ts';

describe('resolveMcpProxyForUrl', () => {
  it('uses the scheme proxy first and falls back to ALL_PROXY', () => {
    const env = {
      HTTP_PROXY: 'http://http-proxy:8080',
      HTTPS_PROXY: 'http://https-proxy:8443',
      ALL_PROXY: 'http://all-proxy:1080',
    };
    expect(resolveMcpProxyForUrl('https://mcp.example.com/mcp', env)).toBe('http://https-proxy:8443');
    expect(resolveMcpProxyForUrl('http://mcp.example.com/mcp', env)).toBe('http://http-proxy:8080');
    expect(resolveMcpProxyForUrl('https://mcp.example.com/mcp', {
      ALL_PROXY: 'all-proxy:1080',
    })).toBe('http://all-proxy:1080');
  });

  it('respects NO_PROXY', () => {
    const env = {
      HTTPS_PROXY: 'http://proxy:8443',
      NO_PROXY: 'localhost, .internal.example',
    };
    expect(resolveMcpProxyForUrl('https://localhost:3000/mcp', env)).toBeUndefined();
    expect(resolveMcpProxyForUrl('https://api.internal.example/mcp', env)).toBeUndefined();
    expect(resolveMcpProxyForUrl('https://mcp.example.com/mcp', env)).toBe('http://proxy:8443');
  });
});

describe('createMcpTransportFetch', () => {
  const servers: ReturnType<typeof createServer>[] = [];

  afterEach(() => {
    for (const server of servers.splice(0)) server.close();
  });

  it('routes requests through the proxy from the env on Bun', async () => {
    let seenUrl = '';
    const server = createServer((req, res) => {
      seenUrl = req.url ?? '';
      res.writeHead(200, { 'content-type': 'text/plain' });
      res.end('via proxy');
    });
    servers.push(server);
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    const address = server.address();
    if (!address || typeof address === 'string') throw new Error('unexpected address');
    const proxyUrl = `http://127.0.0.1:${address.port}`;

    const fetchFn = createMcpTransportFetch(() => ({ HTTP_PROXY: proxyUrl }));
    const response = await fetchFn(new URL('http://mcp.example.invalid/mcp'));
    expect(await response.text()).toBe('via proxy');
    expect(seenUrl).toBe('http://mcp.example.invalid/mcp');
  });
});

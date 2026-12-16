/**
 * Proxy-aware fetch for HTTP/SSE MCP transports.
 *
 * The MCP SDK defaults to global fetch. On desktop, Electron main already installs an
 * undici dispatcher from the network settings, so global fetch routes correctly. Hubs
 * run on Bun and have no such dispatcher, and neither runtime's fetch reads proxy
 * environment variables on its own — so on Bun we pass the proxy per request, resolved
 * from the env snapshot (which stdio MCP servers already receive).
 */

import { getChildEnv } from '../config/env-snapshot.ts';
import { parseNoProxyRules, shouldBypassProxy } from '../utils/network-proxy-utils.ts';

type ProxyEnv = Record<string, string | undefined>;

function readValue(env: ProxyEnv, keys: readonly string[]): string | undefined {
  for (const key of keys) {
    const value = env[key]?.trim();
    if (value) return value;
  }
  return undefined;
}

function normalizeProxyUrl(value: string): string {
  return /^[a-z][a-z0-9+.-]*:\/\//i.test(value) ? value : `http://${value}`;
}

/** Proxy URL to use for `url`, or undefined to connect directly. */
export function resolveMcpProxyForUrl(
  url: string | URL,
  env: ProxyEnv = getChildEnv(),
): string | undefined {
  const parsed = typeof url === 'string' ? new URL(url) : url;
  const noProxy = readValue(env, ['NO_PROXY', 'no_proxy']);
  if (shouldBypassProxy(parsed, parseNoProxyRules(noProxy))) return undefined;

  const schemeProxy = parsed.protocol === 'https:'
    ? readValue(env, ['HTTPS_PROXY', 'https_proxy'])
    : readValue(env, ['HTTP_PROXY', 'http_proxy']);
  const proxy = schemeProxy ?? readValue(env, ['ALL_PROXY', 'all_proxy']);
  return proxy ? normalizeProxyUrl(proxy) : undefined;
}

function isBunRuntime(): boolean {
  return typeof (process.versions as { bun?: string }).bun === 'string';
}

export type McpTransportFetch = (url: string | URL, init?: RequestInit) => Promise<Response>;

/** fetch for SDK HTTP/SSE transports that honors the current proxy settings. */
export function createMcpTransportFetch(
  envProvider: () => ProxyEnv = getChildEnv,
): McpTransportFetch {
  const baseFetch = globalThis.fetch.bind(globalThis) as McpTransportFetch;
  return (input, init) => {
    const proxy = resolveMcpProxyForUrl(input, envProvider());
    // Desktop (Node/Electron) already routes global fetch through its undici dispatcher.
    if (!proxy || !isBunRuntime()) return baseFetch(input, init);
    const proxyInit = { ...(init ?? {}), proxy } as RequestInit & { proxy: string };
    return baseFetch(input, proxyInit);
  };
}

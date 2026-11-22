import { afterEach, describe, expect, it } from 'bun:test';
import { DeepSeekSearchProvider } from './deepseek.ts';

const originalFetch = globalThis.fetch;

afterEach(() => {
  globalThis.fetch = originalFetch;
});

describe('DeepSeekSearchProvider', () => {
  it('calls Chat Completions with the native web search tool and parses sources', async () => {
    let calledUrl = '';
    let calledBody: any = null;
    let calledHeaders: Record<string, string> = {};

    globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
      calledUrl = typeof input === 'string' ? input : input.toString();
      calledBody = init?.body ? JSON.parse(String(init.body)) : null;
      calledHeaders = (init?.headers as Record<string, string> | undefined) ?? {};

      return new Response(
        JSON.stringify({
          choices: [
            {
              message: {
                content: 'Here is the answer.',
                server_tool_calls: [
                  {
                    calls: [
                      {
                        type: 'deepseek_web_search',
                        kind: 'search',
                        status: 'completed',
                        sources: [
                          {
                            url: 'https://a.com',
                            title: 'A',
                            snippet: 'A snippet',
                          },
                          { url: 'https://a.com', title: 'A duplicate' },
                          { url: 'https://b.com', title: 'B', site_name: 'B site' },
                        ],
                      },
                    ],
                  },
                ],
              },
            },
          ],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      );
    }) as typeof fetch;

    const provider = new DeepSeekSearchProvider('sk-test');
    const results = await provider.search('craft agent', 5);

    expect(calledUrl).toBe('https://api.deepseek.com/chat/completions');
    expect(calledBody.model).toBe('deepseek-flash');
    expect(calledBody.stream).toBe(false);
    expect(calledBody.thinking).toEqual({ type: 'disabled' });
    expect(calledBody.tools).toEqual([{ type: 'deepseek_web_search' }]);
    expect(calledHeaders['Authorization']).toBe('Bearer sk-test');

    expect(results).toHaveLength(2);
    expect(results[0]).toEqual({
      title: 'A',
      url: 'https://a.com',
      description: 'A snippet',
    });
    expect(results[1]).toEqual({
      title: 'B',
      url: 'https://b.com',
      description: 'B site',
    });
  });

  it('falls back to url_citation annotations when no sources are returned', async () => {
    globalThis.fetch = (async () =>
      new Response(
        JSON.stringify({
          choices: [
            {
              message: {
                content: 'Answer with citations.',
                annotations: [
                  {
                    type: 'url_citation',
                    url_citation: { url: 'https://cited.com', title: 'Cited' },
                  },
                ],
              },
            },
          ],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      )) as typeof fetch;

    const provider = new DeepSeekSearchProvider('sk-test');
    const results = await provider.search('anything', 5);

    expect(results).toEqual([
      { title: 'Cited', url: 'https://cited.com', description: '' },
    ]);
  });

  it('throws when the model returns no search results so callers can fall back', async () => {
    globalThis.fetch = (async () =>
      new Response(JSON.stringify({ choices: [{ message: { content: 'No search needed.' } }] }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      })) as typeof fetch;

    const provider = new DeepSeekSearchProvider('sk-test');
    await expect(provider.search('anything', 5)).rejects.toThrow('no results');
  });

  it('surfaces HTTP errors', async () => {
    globalThis.fetch = (async () =>
      new Response('invalid key', { status: 401 })) as typeof fetch;

    const provider = new DeepSeekSearchProvider('sk-test');
    await expect(provider.search('anything', 5)).rejects.toThrow('HTTP 401');
  });
});

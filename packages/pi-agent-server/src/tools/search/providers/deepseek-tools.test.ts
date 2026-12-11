import { afterEach, describe, expect, it } from 'bun:test';
import { DeepSeekToolsSearchProvider } from './deepseek-tools.ts';

const originalFetch = globalThis.fetch;

afterEach(() => {
  globalThis.fetch = originalFetch;
});

describe('DeepSeekToolsSearchProvider', () => {
  it('posts to the retrieval endpoint and maps results', async () => {
    let calledUrl = '';
    let calledBody: any = null;
    let calledAuth = '';

    globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
      calledUrl = typeof input === 'string' ? input : input.toString();
      calledBody = init?.body ? JSON.parse(String(init.body)) : null;
      calledAuth = (init?.headers as Record<string, string> | undefined)?.Authorization ?? '';

      return new Response(
        JSON.stringify({
          results: [
            {
              rerank_score: 2.6,
              title: 'DeepSeek V4.1',
              url: 'https://a.com/1',
              snippet: 'a snippet',
              summary: 'a longer summary',
              content: '',
            },
            // No snippet — falls back to the longer summary.
            { title: 'Second', url: 'https://b.com/2', summary: 'summary only' },
            // No url — dropped.
            { title: 'No url', snippet: 'x' },
          ],
        }),
        { status: 200 },
      );
    }) as typeof fetch;

    const provider = new DeepSeekToolsSearchProvider('sk-test');
    const results = await provider.search('deepseek v4', 5);

    expect(calledUrl).toBe('https://api.deepseek.com/v1/tools/search');
    expect(calledBody).toEqual({ query: 'deepseek v4', count: 5, need_content: false });
    expect(calledAuth).toBe('Bearer sk-test');
    expect(results).toEqual([
      { title: 'DeepSeek V4.1', url: 'https://a.com/1', description: 'a snippet' },
      { title: 'Second', url: 'https://b.com/2', description: 'summary only' },
    ]);
  });

  it('clamps count into the documented range', async () => {
    let calledBody: any = null;
    globalThis.fetch = (async (_input: RequestInfo | URL, init?: RequestInit) => {
      calledBody = init?.body ? JSON.parse(String(init.body)) : null;
      return new Response(JSON.stringify({ results: [{ title: 't', url: 'https://x.com' }] }), {
        status: 200,
      });
    }) as typeof fetch;

    const provider = new DeepSeekToolsSearchProvider('sk-test');
    await provider.search('q', 99);
    expect(calledBody.count).toBe(50);
  });

  it('surfaces HTTP errors', async () => {
    globalThis.fetch = (async () =>
      new Response('{"error":{"message":"bad key"}}', { status: 401 })) as typeof fetch;

    const provider = new DeepSeekToolsSearchProvider('sk-test');
    await expect(provider.search('q', 3)).rejects.toThrow(/HTTP 401/);
  });

  it('throws when the response carries an error body', async () => {
    globalThis.fetch = (async () =>
      new Response(JSON.stringify({ error: { message: 'invalid unicode code point' } }), {
        status: 200,
      })) as typeof fetch;

    const provider = new DeepSeekToolsSearchProvider('sk-test');
    await expect(provider.search('q', 3)).rejects.toThrow(/invalid unicode code point/);
  });

  it('throws when nothing usable comes back so callers can fall back', async () => {
    globalThis.fetch = (async () =>
      new Response(JSON.stringify({ results: [] }), { status: 200 })) as typeof fetch;

    const provider = new DeepSeekToolsSearchProvider('sk-test');
    await expect(provider.search('nothing', 3)).rejects.toThrow(/no results/);
  });
});

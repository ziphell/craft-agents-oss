/**
 * DeepSeek retrieval search provider — uses the standalone Search API.
 *
 * Docs: https://api-docs.deepseek.com/api/search/
 *
 * `POST /v1/tools/search` is a pure retrieval endpoint: no model round-trip,
 * so it answers in ~0.4 s instead of the several seconds a chat + server-tool
 * search takes. It is billed per request, which is why it is only used when
 * the user names DeepSeek explicitly in Settings → AI; the `auto` preference
 * keeps the free `deepseek_web_search` server tool (providers/deepseek.ts).
 */

import type { WebSearchProvider, WebSearchResult } from '../types.ts';

const SEARCH_URL = 'https://api.deepseek.com/v1/tools/search';

interface DeepSeekToolsResult {
  title?: string;
  url?: string;
  snippet?: string;
  summary?: string;
  rerank_score?: number;
}

interface DeepSeekToolsResponse {
  results?: DeepSeekToolsResult[];
  error?: { message?: string };
}

export class DeepSeekToolsSearchProvider implements WebSearchProvider {
  name = 'DeepSeek';

  constructor(private apiKey: string) {}

  async search(query: string, count: number): Promise<WebSearchResult[]> {
    const response = await fetch(SEARCH_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${this.apiKey}`,
      },
      body: JSON.stringify({
        query,
        count: Math.max(1, Math.min(50, count)),
        need_content: false,
      }),
      signal: AbortSignal.timeout(20_000),
    });

    if (!response.ok) {
      const errorText = await response.text();
      throw new Error(`DeepSeek Search failed (HTTP ${response.status}): ${errorText}`);
    }

    const data = (await response.json()) as DeepSeekToolsResponse;
    if (data.error) {
      throw new Error(`DeepSeek Search failed: ${data.error.message ?? 'unknown error'}`);
    }

    const results: WebSearchResult[] = [];
    for (const item of data.results ?? []) {
      if (!item.url) continue;
      results.push({
        title: item.title || item.url,
        url: item.url,
        // `snippet` is the display one-liner; `summary` is the longer
        // model-readable text and only used when there is no snippet.
        description: item.snippet || item.summary || '',
      });
    }

    if (results.length === 0) {
      throw new Error(`DeepSeek Search returned no results for "${query}"`);
    }
    return results.slice(0, count);
  }
}

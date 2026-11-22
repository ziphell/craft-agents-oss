/**
 * DeepSeek search provider — uses DeepSeek's native `deepseek_web_search`
 * server tool on the Chat Completions API.
 *
 * Docs: https://api-docs.deepseek.com/zh-cn/guides/web_tools
 *
 * The search runs on DeepSeek's side and is free: only model token usage is
 * billed. This replaces the standalone `/v1/tools/search` endpoint, which is
 * billed per request.
 *
 * Like the Google provider, this is a side-call: the agent's `web_search` tool
 * asks DeepSeek to run one search and we read the returned `sources`. The
 * search itself cannot be forced (`tool_choice` rejects `deepseek_web_search`),
 * so the prompt tells the model to search.
 */

import type { WebSearchProvider, WebSearchResult } from '../types.ts';

const CHAT_URL = 'https://api.deepseek.com/chat/completions';
const SEARCH_MODEL = 'deepseek-flash';

interface DeepSeekSource {
  url?: string;
  title?: string;
  snippet?: string;
  site_name?: string;
}

interface DeepSeekServerCall {
  type?: string;
  kind?: string;
  status?: string;
  sources?: DeepSeekSource[];
  page?: { url?: string; title?: string };
}

interface DeepSeekChatResponse {
  error?: { message?: string };
  choices?: Array<{
    message?: {
      content?: string | null;
      annotations?: Array<{
        type?: string;
        url_citation?: { url?: string; title?: string };
      }>;
      server_tool_calls?: Array<{ calls?: DeepSeekServerCall[] }>;
    };
  }>;
}

export class DeepSeekSearchProvider implements WebSearchProvider {
  name = 'DeepSeek';

  constructor(private apiKey: string) {}

  async search(query: string, count: number): Promise<WebSearchResult[]> {
    const response = await fetch(CHAT_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${this.apiKey}`,
      },
      body: JSON.stringify({
        model: SEARCH_MODEL,
        // Simple web search: with thinking enabled the same tool switches to
        // multi-step deep search, which is slower and costs far more tokens.
        thinking: { type: 'disabled' },
        tools: [{ type: 'deepseek_web_search' }],
        messages: [
          {
            role: 'user',
            content: `Search the web for: ${query}\n\nUse deepseek_web_search to find the top ${count} results.`,
          },
        ],
        stream: false,
      }),
      signal: AbortSignal.timeout(60_000),
    });

    if (!response.ok) {
      const errorText = await response.text();
      throw new Error(`DeepSeek Search failed (HTTP ${response.status}): ${errorText}`);
    }

    const data = (await response.json()) as DeepSeekChatResponse;
    if (data.error) {
      throw new Error(`DeepSeek Search failed: ${data.error.message ?? 'unknown error'}`);
    }

    const results = extractResults(data);
    if (results.length === 0) {
      throw new Error(`DeepSeek Search returned no results for "${query}"`);
    }
    return results.slice(0, count);
  }
}

function extractResults(data: DeepSeekChatResponse): WebSearchResult[] {
  const message = data.choices?.[0]?.message;
  if (!message) return [];

  const results: WebSearchResult[] = [];
  const seen = new Set<string>();

  const push = (url: string | undefined, title: string | undefined, description: string) => {
    if (!url || seen.has(url)) return;
    seen.add(url);
    results.push({ title: title || url, url, description });
  };

  for (const step of message.server_tool_calls ?? []) {
    for (const call of step.calls ?? []) {
      if (call.status === 'failed') continue;

      for (const source of call.sources ?? []) {
        push(source.url, source.title, source.snippet || source.site_name || '');
      }

      // read_link calls carry the page instead of sources.
      if (call.page?.url) {
        push(call.page.url, call.page.title, '');
      }
    }
  }

  // Fallback for responses that only expose citations.
  for (const annotation of message.annotations ?? []) {
    if (annotation.type !== 'url_citation') continue;
    push(annotation.url_citation?.url, annotation.url_citation?.title, '');
  }

  return results;
}

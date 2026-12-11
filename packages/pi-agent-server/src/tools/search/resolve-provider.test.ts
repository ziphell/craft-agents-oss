import { describe, expect, it } from 'bun:test';
import { resolveSearchProvider } from './resolve-provider.ts';
import { ResponsesApiSearchProvider } from './providers/openai.ts';
import { ChatGPTBackendSearchProvider } from './providers/chatgpt.ts';
import { GoogleSearchProvider } from './providers/google.ts';
import { DeepSeekSearchProvider } from './providers/deepseek.ts';
import { DeepSeekToolsSearchProvider } from './providers/deepseek-tools.ts';
import { DDGSearchProvider } from './providers/ddg.ts';

/** Build a minimal JWT with a chatgpt_account_id claim. */
function makeJwt(accountId: string): string {
  const header = btoa(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
  const payload = btoa(
    JSON.stringify({
      'https://api.openai.com/auth': { chatgpt_account_id: accountId },
    }),
  );
  return `${header}.${payload}.fakesig`;
}

describe('resolveSearchProvider', () => {
  // --- OpenAI (API key) ---

  it('selects ResponsesApiSearchProvider for openai + api_key', () => {
    const provider = resolveSearchProvider({
      provider: 'openai',
      credential: { type: 'api_key', key: 'sk-test' },
    });

    expect(provider).toBeInstanceOf(ResponsesApiSearchProvider);
    expect(provider.name).toBe('OpenAI');
  });

  // --- ChatGPT Plus (OAuth) ---

  it('selects ChatGPTBackendSearchProvider for openai-codex + oauth with valid JWT', () => {
    const provider = resolveSearchProvider({
      provider: 'openai-codex',
      credential: {
        type: 'oauth',
        access: makeJwt('acc_123'),
        refresh: 'r',
        expires: Date.now() + 60_000,
      },
    });

    expect(provider).toBeInstanceOf(ChatGPTBackendSearchProvider);
    expect(provider.name).toBe('ChatGPT');
  });

  it('selects ChatGPTBackendSearchProvider for openai-codex + api_key with valid JWT token', () => {
    const provider = resolveSearchProvider({
      provider: 'openai-codex',
      credential: { type: 'api_key', key: makeJwt('acc_999') },
    });

    expect(provider).toBeInstanceOf(ChatGPTBackendSearchProvider);
    expect(provider.name).toBe('ChatGPT');
  });

  it('falls back to DDG for openai-codex + oauth with malformed JWT', () => {
    const provider = resolveSearchProvider({
      provider: 'openai-codex',
      credential: {
        type: 'oauth',
        access: 'not-a-jwt',
        refresh: 'r',
        expires: Date.now() + 60_000,
      },
    });

    expect(provider).toBeInstanceOf(DDGSearchProvider);
  });

  it('falls back to DDG for openai-codex + api_key with malformed non-JWT token', () => {
    const provider = resolveSearchProvider({
      provider: 'openai-codex',
      credential: { type: 'api_key', key: 'not-a-jwt' },
    });

    expect(provider).toBeInstanceOf(DDGSearchProvider);
  });

  // --- OpenRouter ---

  it('selects ResponsesApiSearchProvider for openrouter + api_key', () => {
    const provider = resolveSearchProvider({
      provider: 'openrouter',
      credential: { type: 'api_key', key: 'sk-or-test' },
    });

    expect(provider).toBeInstanceOf(ResponsesApiSearchProvider);
    expect(provider.name).toBe('OpenRouter');
  });

  // --- Google ---

  it('selects Google provider for google + api_key', () => {
    const provider = resolveSearchProvider({
      provider: 'google',
      credential: { type: 'api_key', key: 'g-test' },
    });

    expect(provider).toBeInstanceOf(GoogleSearchProvider);
  });

  // --- Fallback cases ---

  it('falls back to DDG for openai + oauth (no ChatGPT backend for plain openai)', () => {
    const provider = resolveSearchProvider({
      provider: 'openai',
      credential: {
        type: 'oauth',
        access: 'a',
        refresh: 'r',
        expires: Date.now() + 60_000,
      },
    });

    expect(provider).toBeInstanceOf(DDGSearchProvider);
  });

  it('falls back to DDG when provider is unknown', () => {
    const provider = resolveSearchProvider({
      provider: 'unknown',
      credential: { type: 'api_key', key: 'x' },
    });

    expect(provider).toBeInstanceOf(DDGSearchProvider);
  });

  it('falls back to DDG when key is empty', () => {
    const provider = resolveSearchProvider({
      provider: 'openai',
      credential: { type: 'api_key', key: '' },
    });

    expect(provider).toBeInstanceOf(DDGSearchProvider);
  });

  it('falls back to DDG when no piAuth is provided', () => {
    expect(resolveSearchProvider()).toBeInstanceOf(DDGSearchProvider);
    expect(resolveSearchProvider(undefined)).toBeInstanceOf(DDGSearchProvider);
  });

  it('falls back to DDG for github-copilot (no search API available)', () => {
    const provider = resolveSearchProvider({
      provider: 'github-copilot',
      credential: {
        type: 'oauth',
        access: 'ghu_token',
        refresh: 'r',
        expires: Date.now() + 60_000,
      },
    });

    expect(provider).toBeInstanceOf(DDGSearchProvider);
  });

  it('falls back to DDG for vercel-ai-gateway (not yet wired for provider-native search)', () => {
    const provider = resolveSearchProvider({
      provider: 'vercel-ai-gateway',
      credential: { type: 'api_key', key: 'vercel-test-key' },
    });

    expect(provider).toBeInstanceOf(DDGSearchProvider);
  });

  // --- DeepSeek: explicit choice vs `auto` ---

  it('uses the retrieval endpoint when DeepSeek is chosen explicitly', () => {
    const provider = resolveSearchProvider(
      { provider: 'openai', credential: { type: 'api_key', key: 'sk-ds' } },
      'deepseek-flash',
      'deepseek',
      'sk-ds-stored',
    );

    expect(provider).toBeInstanceOf(DeepSeekToolsSearchProvider);
    expect(provider.name).toBe('DeepSeek');
  });

  it('falls back to DDG when DeepSeek is chosen explicitly without a stored key', () => {
    const provider = resolveSearchProvider(
      { provider: 'openai', credential: { type: 'api_key', key: 'sk-ds' } },
      'deepseek-flash',
      'deepseek',
      undefined,
    );

    expect(provider).toBeInstanceOf(DDGSearchProvider);
  });

  it('uses the free server tool for auto on a deepseek-labelled connection', () => {
    const provider = resolveSearchProvider(
      { provider: 'deepseek', credential: { type: 'api_key', key: 'sk-ds' } },
      'deepseek-flash',
      'auto',
    );

    expect(provider).toBeInstanceOf(DeepSeekSearchProvider);
  });

  it('recognizes a DeepSeek connection declared as OpenAI-compatible by its baseUrl', () => {
    // The shape a `pi_compat` + `openai` connection takes on this machine.
    const provider = resolveSearchProvider(
      { provider: 'openai', credential: { type: 'api_key', key: 'sk-ds' } },
      'deepseek-flash',
      'auto',
      undefined,
      'https://api.deepseek.com',
    );

    expect(provider).toBeInstanceOf(DeepSeekSearchProvider);
  });

  it('does not treat another OpenAI-compatible endpoint as DeepSeek', () => {
    const provider = resolveSearchProvider(
      { provider: 'openai', credential: { type: 'api_key', key: 'sk-test' } },
      'gpt-4o',
      'auto',
      undefined,
      'https://api.example.com/v1',
    );

    expect(provider).toBeInstanceOf(ResponsesApiSearchProvider);
  });
});

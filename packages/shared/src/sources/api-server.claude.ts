/**
 * API Tool Factory — Claude SDK adapter
 *
 * The SDK `tool()` wrapper and `createSdkMcpServer` calls live here because they
 * are the only part of `api-tools.ts` that depend on
 * `@anthropic-ai/claude-agent-sdk`. Everything backend-independent (auth header
 * assembly, `executeApiRequest`, description building) stays in `api-tools.ts`,
 * which no longer imports the SDK.
 *
 * This file may import from `api-tools.ts`, never the other way around: a reverse
 * import would put the SDK back on the import graph of anything using api-tools.
 */

import { createSdkMcpServer, tool } from '@anthropic-ai/claude-agent-sdk';
import { z } from 'zod';
import type { ApiConfig } from './types.ts';
import { debug } from '../utils/debug.ts';
import { guardLargeResult } from '../utils/large-response.ts';
import {
  buildToolDescription,
  executeApiRequest,
  ApiResponseTooLargeError,
  type ApiCredentialSource,
  type SummarizeCallback,
  type MaskTextCallback,
} from './api-tools.ts';

/**
 * Create a single flexible MCP tool for an API configuration.
 * The tool accepts { path, method, params } and handles auth automatically.
 *
 * @param config - API configuration with documentation
 * @param credential - API credential source (string for API key/token, BasicAuthCredential for basic auth,
 *                     empty string for public APIs, or async function for OAuth token refresh)
 * @param sessionPath - Optional path to session folder for saving large responses
 * @returns SDK tool that can be included in an MCP server
 */
export function createApiTool(
  config: ApiConfig,
  credential: ApiCredentialSource,
  sessionPath?: string,
  summarize?: SummarizeCallback,
  maskText?: MaskTextCallback
) {
  const toolName = `api_${config.name}`;
  debug(`[api-tools] Creating flexible tool: ${toolName}`);

  const description = buildToolDescription(config);

  return tool(
    toolName,
    description,
    {
      path: z.string().describe('API endpoint path, e.g., "/search" or "/v1/completions"'),
      method: z.enum(['GET', 'POST', 'PUT', 'DELETE', 'PATCH']).describe('HTTP method - check documentation for correct method per endpoint'),
      params: z.record(z.string(), z.unknown()).optional().describe('Request body (POST/PUT/PATCH) or query parameters (GET). For non-JSON bodies, pass { _rawBody: "raw string content", _contentType: "text/plain" } — _rawBody is sent as-is without JSON encoding, _contentType defaults to text/plain if omitted'),
      _intent: z.string().optional().describe('REQUIRED: Describe what you are trying to accomplish with this API call (1-2 sentences)'),
    },
    async (args) => {
      const { path, method, params, _intent } = args;

      try {
        const outcome = await executeApiRequest(config, credential, { path, method, params });

        // Check for error responses first (errors are always text)
        if (!outcome.ok) {
          const text = outcome.buffer.toString('utf-8');
          debug(`[api-tools] ${config.name} error ${outcome.status}: ${text.substring(0, 200)}`);
          return {
            content: [{
              type: 'text' as const,
              text: `API Error ${outcome.status}: ${text}`,
            }],
            isError: true,
          };
        }

        // Centralized binary detection + large response handling
        if (sessionPath) {
          const guarded = await guardLargeResult(outcome.buffer, {
            sessionPath,
            toolName: `api_${config.name}`,
            input: params,
            intent: _intent,
            summarize,
            maskText,
          });
          if (guarded) {
            return { content: [{ type: 'text' as const, text: guarded }] };
          }
        }

        return { content: [{ type: 'text' as const, text: outcome.buffer.toString('utf-8') }] };
      } catch (error) {
        if (error instanceof ApiResponseTooLargeError) {
          return {
            content: [{ type: 'text' as const, text: error.message }],
            isError: true,
          };
        }
        const message = error instanceof Error ? error.message : 'Unknown error';
        debug(`[api-tools] ${config.name} request failed: ${message}`);
        return {
          content: [{ type: 'text' as const, text: `Request failed: ${message}` }],
          isError: true,
        };
      }
    }
  );
}

/**
 * Create an in-process MCP server with a single flexible API tool.
 *
 * @param config - API configuration
 * @param credential - API credential source (string for API key/token, BasicAuthCredential for basic auth,
 *                     empty string for public APIs, or async function for OAuth token refresh)
 * @param sessionPath - Optional path to session folder for saving large responses
 * @returns SDK MCP server that can be passed to query()
 */
export function createApiServer(
  config: ApiConfig,
  credential: ApiCredentialSource,
  sessionPath?: string,
  summarize?: SummarizeCallback,
  maskText?: MaskTextCallback
): ReturnType<typeof createSdkMcpServer> {
  debug(`[api-tools] Creating server for ${config.name}${sessionPath ? ` (session: ${sessionPath})` : ''}`);

  const apiTool = createApiTool(config, credential, sessionPath, summarize, maskText);

  return createSdkMcpServer({
    name: `api_${config.name}`,
    version: '1.0.0',
    tools: [apiTool],
  });
}

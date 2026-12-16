/**
 * Network proxy utility functions (pure — no Electron deps).
 *
 * The implementation lives in `@craft-agent/shared` so the MCP HTTP transport can
 * use the same NO_PROXY rules on hubs; this file keeps existing Electron imports working.
 */
export * from '@craft-agent/shared/utils/network-proxy-utils';

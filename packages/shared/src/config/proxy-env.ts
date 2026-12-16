/**
 * Proxy env helpers now live in the environment snapshot (`env-snapshot.ts`), which
 * owns both PATH and proxy variables. Kept as a compatibility module for existing
 * imports.
 */
export { getProxyEnvVars, setSystemProxyEnv } from './env-snapshot.ts';

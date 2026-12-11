/**
 * Preloaded with `node --require` by bundle-smoke.test.ts so the auth-path assertion can never
 * make a real provider request. The fake OAuth token should fail at accountId extraction before
 * fetch; reaching either guard is therefore a test failure.
 *
 * CommonJS on purpose: `--require` is the preload mechanism Node has, and it runs before the
 * ESM bundle's first statement.
 */
function blockedNetworkTarget(input) {
  const target = typeof input === 'string' || input instanceof URL
    ? String(input)
    : input.url;
  throw new Error(`OFFLINE_FETCH_BLOCKED: unexpected network request to ${target}`);
}

const blockedFetch = Object.assign(
  async (input) => blockedNetworkTarget(input),
  {
    preconnect: (url) => blockedNetworkTarget(url),
  },
);

globalThis.fetch = blockedFetch;

/**
 * Base URL helpers shared by the speech/audio endpoint resolvers.
 *
 * People type a gateway address in many shapes — with or without a scheme, with trailing slashes,
 * with part of the route or the whole endpoint. This normalises the common shape (scheme + no
 * trailing slash) so each provider only has to decide which route suffix to append.
 */

/** Trimmed URL with a scheme (`http://` for loopback, `https://` otherwise) and no trailing `/`. */
export function cleanBaseUrl(value: string | undefined): string | undefined {
  const trimmed = value?.trim()
  if (!trimmed) return undefined
  let withScheme = trimmed
  if (!/^https?:\/\//i.test(withScheme)) {
    withScheme = /^(localhost|127\.0\.0\.1|\[::1\])(?::|\/|$)/i.test(withScheme)
      ? `http://${withScheme}`
      : `https://${withScheme}`
  }
  return withScheme.replace(/\/+$/, '')
}

/** Strip a trailing slash only; used when the value is already known to be a full URL. */
export function withoutTrailingSlash(value: string): string {
  return value.replace(/\/+$/, '')
}

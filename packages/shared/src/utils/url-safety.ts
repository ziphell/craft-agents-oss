/**
 * Classification of external URLs for `shell.openExternal`-style handlers.
 *
 * We use a blocklist instead of an allowlist: the OS only dispatches URL
 * schemes that have a registered handler, so passing through
 * `obsidian://`, `vscode://`, etc. is safe in practice. Known-dangerous
 * schemes (XSS primitives and `file:` as an RCE vector on Windows) stay
 * explicitly blocked, with a per-scheme reason so blocked attempts produce a
 * useful error message instead of a generic "Invalid URL".
 */

export type UrlClassification =
  | { kind: 'dangerous'; scheme?: string; reason: string }
  | { kind: 'internal-deeplink' }
  | { kind: 'safe-external' }

/**
 * Blocked URL schemes (including trailing `:`) mapped to a human-readable
 * reason. The reason flows through to the toast users see when a blocked
 * URL gets clicked, so it should explain *why* not just *what*.
 */
const DANGEROUS_SCHEMES: ReadonlyMap<string, string> = new Map([
  ['javascript:', 'JavaScript URLs can execute arbitrary code in the renderer (XSS vector).'],
  ['data:', 'data: URLs can embed executable content and bypass scheme restrictions.'],
  ['vbscript:', 'VBScript URLs are a legacy script-execution vector.'],
  ['blob:', 'blob: URLs are renderer-scoped and do not resolve outside this window.'],
  [
    'file:',
    'file: URLs are blocked because shell.openExternal can launch local executables on Windows (Electron RCE class). Use an in-app preview block (html-preview, pdf-preview, image-preview, markdown-preview) or open the file from your OS file manager.',
  ],
])

const INTERNAL_DEEPLINK_SCHEME = 'craftagents:'

export function classifyExternalUrl(rawUrl: string): UrlClassification {
  if (typeof rawUrl !== 'string' || rawUrl.trim() === '') {
    return { kind: 'dangerous', reason: 'URL is empty or whitespace-only.' }
  }

  let parsed: URL
  try {
    parsed = new URL(rawUrl.trim())
  } catch {
    return { kind: 'dangerous', reason: 'URL is malformed and cannot be parsed.' }
  }

  const protocol = parsed.protocol.toLowerCase()

  const blockedReason = DANGEROUS_SCHEMES.get(protocol)
  if (blockedReason) {
    return { kind: 'dangerous', scheme: protocol, reason: blockedReason }
  }

  if (protocol === INTERNAL_DEEPLINK_SCHEME) {
    return { kind: 'internal-deeplink' }
  }

  return { kind: 'safe-external' }
}

export function isSafeExternalUrl(rawUrl: string): boolean {
  return classifyExternalUrl(rawUrl).kind === 'safe-external'
}

/**
 * Whether an address is one a browser window can hold: `http:` or `https:`, and nothing else.
 *
 * A tab shows a page; what it is *given* is an address, and only these two are addresses it can
 * load. Not the same question as `isSafeExternalUrl`: `mailto:`, `tel:` and someone else's app
 * scheme (`obsidian:`, `vscode:`) are all safe to hand to the operating system, and none of them
 * is something to open in a window. Where a link goes is decided with both: a browser address may
 * go either way, anything else only to the OS.
 */
export function isBrowserUrl(rawUrl: string): boolean {
  try {
    const protocol = new URL(rawUrl.trim()).protocol
    // `craft-local` is the app's own origin — the diagram editor — served by a host in this
    // process. It is allowed here so an app surface can be opened as a tab and read or driven
    // with the browser tools; the host itself decides what a page on that origin may fetch.
    return protocol === 'http:' || protocol === 'https:' || protocol === 'craft-local:'
  } catch {
    return false
  }
}

/**
 * Whether an address is one a page may load **on its own** — a public `http(s)` address.
 *
 * A picture in a message, or a video's first frame, is requested before anybody can decide about
 * it. An address that names this machine or the network it sits on must not be one of those: a
 * message (or a model quoting one) could otherwise probe the person's intranet from their own
 * browser, carrying whatever cookies that intranet holds. `false` is the answer for anything that
 * is not a public `http(s)` address.
 *
 * **Only literals are judged.** A name that resolves to a private address cannot be told apart
 * without a DNS lookup, and this module is pure; the browser still resolves names. What this
 * catches is the direct form, which is the one a message can spell.
 */
export function isPublicHttpUrl(rawUrl: string): boolean {
  let url: URL
  try {
    url = new URL(rawUrl.trim())
  } catch {
    return false
  }

  const protocol = url.protocol.toLowerCase()
  if (protocol !== 'http:' && protocol !== 'https:') return false

  const host = url.hostname
    .toLowerCase()
    .replace(/^\[|\]$/g, '')
    .replace(/%.*$/, '')
  if (!host) return false

  if (
    host === 'localhost' ||
    host.endsWith('.localhost') ||
    host.endsWith('.local') ||
    host.endsWith('.internal') ||
    host.endsWith('.home.arpa')
  ) {
    return false
  }

  // A bare number or a hex integer is an IPv4 address in another spelling (`2130706433`,
  // `0x7f000001`); a short form (`127.1`) is one too. None of them is a public name.
  if (/^\d+$/.test(host) || /^0x[0-9a-f]+$/i.test(host)) return false
  if (/^[\d.]+$/.test(host)) return isPublicIPv4(host)
  if (host.includes(':')) return isPublicIPv6(host)
  return true
}

/**
 * Whether a page may fetch this address **and** the fetch is secure.
 *
 * This is the rule for a remote picture or clip a message names: `http:` is refused because the
 * desktop's own CSP refuses it for pictures and a page served over https refuses it as mixed
 * content — what "works" would otherwise depend on which host is showing the message.
 */
export function isPublicHttpsUrl(rawUrl: string): boolean {
  try {
    if (new URL(rawUrl.trim()).protocol !== 'https:') return false
  } catch {
    return false
  }
  return isPublicHttpUrl(rawUrl)
}

/** Dotted-quad, with the ranges that mean "this machine or the network it is on" refused. */
function isPublicIPv4(host: string): boolean {
  const parts = host.split('.')
  if (parts.length !== 4) return false
  const octets = parts.map((part) => {
    // An octet written with a leading zero is octal to the resolver, not decimal to us (`0177`).
    if (part.length > 1 && part.startsWith('0')) return Number.NaN
    return /^\d{1,3}$/.test(part) ? Number(part) : Number.NaN
  })
  if (octets.some((value) => !Number.isInteger(value) || value < 0 || value > 255)) return false

  const [a, b] = octets as [number, number]
  if (a === 0 || a === 10 || a === 127) return false
  if (a === 100 && b >= 64 && b <= 127) return false // carrier-grade NAT
  if (a === 169 && b === 254) return false // link-local; cloud metadata lives here
  if (a === 172 && b >= 16 && b <= 31) return false
  if (a === 192 && b === 168) return false
  if (a >= 224) return false // multicast and reserved
  return true
}

/** IPv6, with loopback, unspecified, unique-local and link-local refused. */
function isPublicIPv6(host: string): boolean {
  if (host === '::' || host === '::1') return false
  if (/^f[cd][0-9a-f]{2}:/.test(host)) return false // fc00::/7 unique local
  if (/^fe[89ab][0-9a-f]:/.test(host)) return false // fe80::/10 link-local
  const mapped = /^::ffff:(\d{1,3}(?:\.\d{1,3}){3})$/.exec(host)
  if (mapped?.[1]) return isPublicIPv4(mapped[1])
  // The URL parser rewrites a mapped IPv4 tail in hex (`::ffff:127.0.0.1` → `::ffff:7f00:1`).
  const mappedHex = /^::ffff:([0-9a-f]{1,4}):([0-9a-f]{1,4})$/.exec(host)
  if (mappedHex?.[1] && mappedHex[2]) {
    const high = parseInt(mappedHex[1], 16)
    const low = parseInt(mappedHex[2], 16)
    return isPublicIPv4(`${high >> 8}.${high & 255}.${low >> 8}.${low & 255}`)
  }
  return true
}

/**
 * Format a `dangerous` classification into a user-facing error message.
 * Returns an empty string for non-dangerous classifications.
 */
export function formatBlockedUrlError(classification: UrlClassification): string {
  if (classification.kind !== 'dangerous') return ''
  const suffix = classification.scheme ? ` (${classification.scheme})` : ''
  return `URL blocked${suffix}. ${classification.reason}`
}

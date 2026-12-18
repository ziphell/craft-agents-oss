/**
 * Short-lived access token for a timeline bundle's sandboxed preview page.
 *
 * A `timeline-preview` card plays its bundle in a frame with an opaque origin (`sandbox="allow-scripts"`
 * only), so its subresource requests carry no session cookie and are cross-origin to the hub. The
 * page is opened with `?preview=<token>`, and the runtime appends the same token to every request it
 * makes to the hub's folder and media routes (never to another origin).
 *
 * The token is HMAC-signed with the Web UI session key, scoped to the bundle's folder segment and
 * expires quickly. It cannot reach any route other than `/api/html/<that folder>/…` and `/api/media`,
 * and it carries no credentials for the rest of the hub.
 */

import { createHmac, timingSafeEqual } from 'node:crypto'

/** How long a minted preview token stays valid. Long enough for a cut to play through, short-lived. */
export const TIMELINE_PREVIEW_TOKEN_TTL_SECONDS = 12 * 60 * 60

const PURPOSE = 'timeline-preview'

export interface TimelinePreviewTokenScope {
  /** The base64url folder segment the bundle is served at (`encodePreviewFolder(bundleDir)`). */
  folder: string
}

function signatureFor(sessionKey: string, payload: string): string {
  return createHmac('sha256', sessionKey).update(`${PURPOSE}\0${payload}`).digest('base64url')
}

/** Mint a token for one bundle folder segment. */
export function mintTimelinePreviewToken(
  sessionKey: string,
  folder: string,
  nowMs: number = Date.now(),
  ttlSeconds: number = TIMELINE_PREVIEW_TOKEN_TTL_SECONDS,
): string {
  const expiresAt = Math.floor(nowMs / 1000) + ttlSeconds
  const payload = Buffer.from(JSON.stringify({ f: folder, e: expiresAt }), 'utf8').toString('base64url')
  return `${payload}.${signatureFor(sessionKey, payload)}`
}

/**
 * Verify a token. `expectedFolder` (a bundle's folder segment on `/api/html/<folder>/…`) must match
 * the scope the token was minted for; media requests pass null and only need a valid signature.
 */
export function verifyTimelinePreviewToken(
  sessionKey: string,
  token: string | null | undefined,
  expectedFolder: string | null,
  nowMs: number = Date.now(),
): TimelinePreviewTokenScope | null {
  if (!token) return null
  const dot = token.indexOf('.')
  if (dot <= 0 || dot !== token.lastIndexOf('.')) return null
  const payload = token.slice(0, dot)
  const given = token.slice(dot + 1)

  const expected = Buffer.from(signatureFor(sessionKey, payload), 'utf8')
  const actual = Buffer.from(given, 'utf8')
  if (expected.length !== actual.length || !timingSafeEqual(expected, actual)) return null

  try {
    const parsed = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as {
      f?: unknown
      e?: unknown
    }
    if (typeof parsed.f !== 'string' || typeof parsed.e !== 'number') return null
    if (parsed.e * 1000 <= nowMs) return null
    if (expectedFolder !== null && parsed.f !== expectedFolder) return null
    return { folder: parsed.f }
  } catch {
    return null
  }
}

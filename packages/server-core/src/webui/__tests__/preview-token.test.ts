import { describe, expect, it } from 'bun:test'
import {
  mintTimelinePreviewToken,
  TIMELINE_PREVIEW_TOKEN_TTL_SECONDS,
  verifyTimelinePreviewToken,
} from '../preview-token'

const KEY = 'test-session-key'
const OTHER_KEY = 'another-session-key'
const FOLDER = 'encoded-bundle-folder'

describe('timeline preview token', () => {
  it('verifies a freshly minted token for its own folder and for media', () => {
    const token = mintTimelinePreviewToken(KEY, FOLDER)
    expect(verifyTimelinePreviewToken(KEY, token, FOLDER)).toEqual({ folder: FOLDER })
    expect(verifyTimelinePreviewToken(KEY, token, null)).toEqual({ folder: FOLDER })
  })

  it('refuses a token scoped to a different folder', () => {
    const token = mintTimelinePreviewToken(KEY, FOLDER)
    expect(verifyTimelinePreviewToken(KEY, token, 'another-folder')).toBeNull()
  })

  it('refuses a token signed with another key or a tampered signature', () => {
    const token = mintTimelinePreviewToken(KEY, FOLDER)
    expect(verifyTimelinePreviewToken(OTHER_KEY, token, FOLDER)).toBeNull()
    const [payload] = token.split('.')
    expect(verifyTimelinePreviewToken(KEY, `${payload}.forged`, FOLDER)).toBeNull()
    expect(verifyTimelinePreviewToken(KEY, `${payload}.`, FOLDER)).toBeNull()
  })

  it('refuses malformed tokens', () => {
    expect(verifyTimelinePreviewToken(KEY, null, FOLDER)).toBeNull()
    expect(verifyTimelinePreviewToken(KEY, '', FOLDER)).toBeNull()
    expect(verifyTimelinePreviewToken(KEY, 'no-dot', FOLDER)).toBeNull()
    expect(verifyTimelinePreviewToken(KEY, 'a.b.c', FOLDER)).toBeNull()
  })

  it('expires after its ttl', () => {
    const issuedAt = 1_700_000_000_000
    const token = mintTimelinePreviewToken(KEY, FOLDER, issuedAt)
    const beforeExpiry = issuedAt + (TIMELINE_PREVIEW_TOKEN_TTL_SECONDS - 1) * 1000
    expect(verifyTimelinePreviewToken(KEY, token, FOLDER, beforeExpiry)).not.toBeNull()
    const afterExpiry = issuedAt + (TIMELINE_PREVIEW_TOKEN_TTL_SECONDS + 1) * 1000
    expect(verifyTimelinePreviewToken(KEY, token, FOLDER, afterExpiry)).toBeNull()
  })
})

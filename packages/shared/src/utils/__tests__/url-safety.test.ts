import { describe, it, expect } from 'bun:test'
import { classifyExternalUrl, isSafeExternalUrl, isBrowserUrl, formatBlockedUrlError, isPublicHttpUrl, isPublicHttpsUrl } from '../url-safety.ts'

describe('isPublicHttpUrl — addresses a page may fetch on its own', () => {
  it.each([
    ['https://example.com/photo.png'],
    ['http://example.com/clip.mp4'],
    ['https://8.8.8.8/x'],
    ['https://[2001:4860:4860::8888]/x'],
  ])('accepts %s', (url) => {
    expect(isPublicHttpUrl(url)).toBe(true)
  })

  it.each([
    ['http://localhost:3000/x'],
    ['http://app.localhost/x'],
    ['http://printer.local/x'],
    ['http://db.internal/x'],
    ['http://127.0.0.1/x'],
    ['http://127.1/x'],
    ['http://0177.0.0.1/x'],
    ['http://2130706433/x'],
    ['http://0x7f000001/x'],
    ['http://10.0.0.1/x'],
    ['http://100.64.0.1/x'],
    ['http://172.16.0.1/x'],
    ['http://192.168.1.1/x'],
    ['http://169.254.169.254/latest/meta-data'],
    ['http://0.0.0.0/x'],
    ['http://224.0.0.1/x'],
    ['http://[::1]/x'],
    ['http://[fe80::1]/x'],
    ['http://[fd00::1]/x'],
    ['http://[::ffff:127.0.0.1]/x'],
  ])('refuses %s', (url) => {
    expect(isPublicHttpUrl(url)).toBe(false)
  })

  it('refuses a scheme a page must not fetch', () => {
    expect(isPublicHttpUrl('ftp://example.com/x')).toBe(false)
    expect(isPublicHttpUrl('file:///etc/passwd')).toBe(false)
    expect(isPublicHttpUrl('javascript:alert(1)')).toBe(false)
    expect(isPublicHttpUrl('not a url')).toBe(false)
  })
})

describe('isPublicHttpsUrl — the same rule, secure scheme only', () => {
  it('accepts a public https address', () => {
    expect(isPublicHttpsUrl('https://example.com/photo.png')).toBe(true)
  })

  it.each([
    ['http://example.com/photo.png'],
    ['https://localhost/photo.png'],
    ['https://169.254.169.254/latest/meta-data'],
    ['ftp://example.com/photo.png'],
  ])('refuses %s', (url) => {
    expect(isPublicHttpsUrl(url)).toBe(false)
  })
})

describe('classifyExternalUrl — safe external (standard web schemes)', () => {
  it('classifies http:// as safe-external', () => {
    expect(classifyExternalUrl('http://example.com').kind).toBe('safe-external')
  })

  it('classifies https:// as safe-external', () => {
    expect(classifyExternalUrl('https://example.com/path?q=1').kind).toBe('safe-external')
  })

  it('classifies mailto: as safe-external', () => {
    expect(classifyExternalUrl('mailto:user@example.com').kind).toBe('safe-external')
  })

  it('classifies tel: as safe-external', () => {
    expect(classifyExternalUrl('tel:+15551234567').kind).toBe('safe-external')
  })

  it('classifies sms: as safe-external', () => {
    expect(classifyExternalUrl('sms:+15551234567').kind).toBe('safe-external')
  })
})

describe('classifyExternalUrl — safe external (custom app schemes)', () => {
  it.each([
    ['obsidian://open?vault=mine&file=note'],
    ['vscode://file/Users/me/repo/src/index.ts'],
    ['zed://file/Users/me/repo/src/index.ts'],
    ['notion://open?id=abc123'],
    ['slack://channel?team=T1&id=C2'],
    ['things:///show?id=abc'],
    ['jetbrains://idea/navigate/reference?project=foo'],
    ['cursor://open?path=/tmp/x'],
    ['craftdocs://open?docId=123'],
  ])('classifies %s as safe-external', (url) => {
    expect(classifyExternalUrl(url).kind).toBe('safe-external')
  })
})

describe('classifyExternalUrl — internal deep links', () => {
  it('classifies craftagents:// as internal-deeplink', () => {
    expect(classifyExternalUrl('craftagents://settings').kind).toBe('internal-deeplink')
  })

  it('is case-insensitive for the scheme', () => {
    expect(classifyExternalUrl('CRAFTAGENTS://settings').kind).toBe('internal-deeplink')
  })
})

describe('classifyExternalUrl — dangerous schemes', () => {
  it.each([
    ['javascript:alert(1)', 'javascript:'],
    ['JavaScript:alert(1)', 'javascript:'],
    ['JAVASCRIPT:alert(1)', 'javascript:'],
    ['data:text/html,<script>alert(1)</script>', 'data:'],
    ['vbscript:msgbox("hi")', 'vbscript:'],
    ['blob:https://example.com/abc', 'blob:'],
    ['file:///etc/passwd', 'file:'],
    ['FILE:///etc/passwd', 'file:'],
  ])('classifies %s as dangerous with scheme %s', (url, expectedScheme) => {
    const result = classifyExternalUrl(url)
    expect(result.kind).toBe('dangerous')
    if (result.kind === 'dangerous') {
      expect(result.scheme).toBe(expectedScheme)
      expect(result.reason).toBeTruthy()
    }
  })

  it('attaches a file-specific reason that mentions preview blocks for file: URLs', () => {
    const result = classifyExternalUrl('file:///tmp/test.md')
    expect(result.kind).toBe('dangerous')
    if (result.kind === 'dangerous') {
      expect(result.reason).toMatch(/markdown-preview/)
    }
  })

  it('attaches a JS-specific reason for javascript: URLs', () => {
    const result = classifyExternalUrl('javascript:alert(1)')
    expect(result.kind).toBe('dangerous')
    if (result.kind === 'dangerous') {
      expect(result.reason).toMatch(/JavaScript/)
    }
  })
})

describe('classifyExternalUrl — malformed input', () => {
  it('rejects empty string with a scheme-less reason', () => {
    const result = classifyExternalUrl('')
    expect(result.kind).toBe('dangerous')
    if (result.kind === 'dangerous') {
      expect(result.scheme).toBeUndefined()
      expect(result.reason).toMatch(/empty/i)
    }
  })

  it('rejects whitespace-only string', () => {
    const result = classifyExternalUrl('   ')
    expect(result.kind).toBe('dangerous')
  })

  it('rejects plain text that is not a URL with a malformed reason', () => {
    const result = classifyExternalUrl('not a url')
    expect(result.kind).toBe('dangerous')
    if (result.kind === 'dangerous') {
      expect(result.scheme).toBeUndefined()
      expect(result.reason).toMatch(/malformed/i)
    }
  })

  it('trims leading/trailing whitespace before classifying', () => {
    expect(classifyExternalUrl('  https://example.com  ').kind).toBe('safe-external')
  })
})

describe('formatBlockedUrlError', () => {
  it('formats a scheme-bearing dangerous classification with parenthesized scheme', () => {
    const message = formatBlockedUrlError(classifyExternalUrl('file:///tmp/x'))
    expect(message).toMatch(/^URL blocked \(file:\)\. /)
  })

  it('omits the parenthesized scheme when no scheme is present', () => {
    const message = formatBlockedUrlError(classifyExternalUrl(''))
    expect(message).toMatch(/^URL blocked\. /)
    expect(message).not.toMatch(/\(/)
  })

  it('returns an empty string for non-dangerous classifications', () => {
    expect(formatBlockedUrlError(classifyExternalUrl('https://example.com'))).toBe('')
    expect(formatBlockedUrlError(classifyExternalUrl('craftagents://settings'))).toBe('')
  })
})

describe('isSafeExternalUrl', () => {
  it('returns true for http/https', () => {
    expect(isSafeExternalUrl('https://example.com')).toBe(true)
    expect(isSafeExternalUrl('http://example.com')).toBe(true)
  })

  it('returns true for custom app schemes', () => {
    expect(isSafeExternalUrl('obsidian://open?vault=mine')).toBe(true)
    expect(isSafeExternalUrl('vscode://file/x')).toBe(true)
  })

  it('returns false for internal deep links', () => {
    expect(isSafeExternalUrl('craftagents://settings')).toBe(false)
  })

  it('returns false for dangerous schemes', () => {
    expect(isSafeExternalUrl('javascript:alert(1)')).toBe(false)
    expect(isSafeExternalUrl('file:///etc/passwd')).toBe(false)
  })

  it('returns false for malformed input', () => {
    expect(isSafeExternalUrl('')).toBe(false)
    expect(isSafeExternalUrl('not a url')).toBe(false)
  })
})

describe('isBrowserUrl — an address a browser window can hold', () => {
  it('is true for http and https, whatever the case', () => {
    expect(isBrowserUrl('https://example.com')).toBe(true)
    expect(isBrowserUrl('http://example.com/a?b=1#c')).toBe(true)
    expect(isBrowserUrl('  HTTPS://example.com  ')).toBe(true)
  })

  it('is true for the app\'s own origin, so a design can be opened as a tab', () => {
    // Served by a host in this process (designs, the diagram editor). A design is opened
    // here to be read or driven with the browser tools; what that page may fetch is the
    // host's decision, not this one’s.
    expect(isBrowserUrl('craft-local://build-health-1a2b3c4d/index.html')).toBe(true)
  })

  it('is false for everything the OS should have instead', () => {
    // Safe to hand out, and none of it is a browser address: mail and phone go to their own
    // apps, and someone else's scheme goes to whoever registered it.
    expect(isBrowserUrl('mailto:user@example.com')).toBe(false)
    expect(isBrowserUrl('tel:+15551234567')).toBe(false)
    expect(isBrowserUrl('obsidian://open?vault=mine')).toBe(false)
    expect(isBrowserUrl('craftagents://settings')).toBe(false)
  })

  it('is false for what cannot go anywhere, and for junk', () => {
    expect(isBrowserUrl('javascript:alert(1)')).toBe(false)
    expect(isBrowserUrl('data:text/html,<b>x</b>')).toBe(false)
    expect(isBrowserUrl('file:///tmp/x.html')).toBe(false)
    expect(isBrowserUrl('')).toBe(false)
    expect(isBrowserUrl('not a url')).toBe(false)
  })
})

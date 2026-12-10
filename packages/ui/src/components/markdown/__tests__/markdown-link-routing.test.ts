import { describe, it, expect } from 'bun:test'
import * as React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import ReactMarkdown, { defaultUrlTransform } from 'react-markdown'
import { classifyMarkdownLinkTarget, resolveMarkdownLinkTarget } from '../link-target'
import { markdownUrlTransform } from '../url-transform'

describe('resolveMarkdownLinkTarget', () => {
  it('resolves absolute unix file paths as file targets', () => {
    expect(resolveMarkdownLinkTarget('/Users/balintorosz/.craft-agent/sessions/abc/image.jpg')).toEqual({
      kind: 'file',
      path: '/Users/balintorosz/.craft-agent/sessions/abc/image.jpg',
    })
  })

  it('resolves parent-relative file paths as file targets', () => {
    expect(resolveMarkdownLinkTarget('../downloads/assets/screenshot.png')).toEqual({
      kind: 'file',
      path: '../downloads/assets/screenshot.png',
    })
  })

  it('resolves repo-relative file paths as file targets', () => {
    expect(resolveMarkdownLinkTarget('apps/electron/resources/docs/browser-tools.md')).toEqual({
      kind: 'file',
      path: 'apps/electron/resources/docs/browser-tools.md',
    })
  })

  // The drive letter looks like a scheme, so this used to resolve as a URL: the opener was
  // given a path and answered "the system cannot find the file specified". See
  // `isFilePathTarget`.
  it('resolves a Windows path as a file target, not a URL', () => {
    expect(resolveMarkdownLinkTarget('C:\\Users\\tester\\projects\\a\\flow.drawio')).toEqual({
      kind: 'file',
      path: 'C:\\Users\\tester\\projects\\a\\flow.drawio',
    })
  })

  it('decodes a percent-encoded Windows path', () => {
    expect(
      resolveMarkdownLinkTarget('C:%5CUsers%5Ctester%5Cprojects%5Ca%5Cflow.drawio'),
    ).toEqual({
      kind: 'file',
      path: 'C:\\Users\\tester\\projects\\a\\flow.drawio',
    })
  })

  it('resolves unix file URLs as file targets', () => {
    expect(resolveMarkdownLinkTarget('file:///Users/tester/report.xlsx')).toEqual({
      kind: 'file',
      path: '/Users/tester/report.xlsx',
    })
  })

  it('decodes percent-encoded unix file URLs', () => {
    expect(resolveMarkdownLinkTarget('file:///Users/tester/report%20final.pdf')).toEqual({
      kind: 'file',
      path: '/Users/tester/report final.pdf',
    })
  })

  it('decodes a percent-encoded space in a BARE local file path (#944)', () => {
    expect(resolveMarkdownLinkTarget('/Users/tester/My%20Docs/report%20final.pptx')).toEqual({
      kind: 'file',
      path: '/Users/tester/My Docs/report final.pptx',
    })
  })

  it('leaves a bare path with an invalid percent-sequence untouched (#944)', () => {
    expect(resolveMarkdownLinkTarget('/Users/tester/100%done/notes.md')).toEqual({
      kind: 'file',
      path: '/Users/tester/100%done/notes.md',
    })
  })

  it('normalizes windows drive-letter file URLs to local paths', () => {
    expect(resolveMarkdownLinkTarget('file:///C:/Users/Tester/Deck.pptx')).toEqual({
      kind: 'file',
      path: 'C:/Users/Tester/Deck.pptx',
    })
  })

  it('resolves a rooted directory path as a file target, extension or not', () => {
    expect(resolveMarkdownLinkTarget('/Users/tester/projects/craft')).toEqual({
      kind: 'file',
      path: '/Users/tester/projects/craft',
    })
    expect(resolveMarkdownLinkTarget('/Users/tester/projects/craft/')).toEqual({
      kind: 'file',
      path: '/Users/tester/projects/craft/',
    })
  })

  it('resolves home and document-relative paths as file targets', () => {
    expect(resolveMarkdownLinkTarget('~/projects/craft')).toEqual({
      kind: 'file',
      path: '~/projects/craft',
    })
    expect(resolveMarkdownLinkTarget('../assets')).toEqual({
      kind: 'file',
      path: '../assets',
    })
    expect(resolveMarkdownLinkTarget('./docs')).toEqual({
      kind: 'file',
      path: './docs',
    })
  })

  it('resolves https links as url targets', () => {
    expect(resolveMarkdownLinkTarget('https://example.com/image.jpg')).toEqual({
      kind: 'url',
      url: 'https://example.com/image.jpg',
    })
  })

  it('resolves mailto links as url targets', () => {
    expect(resolveMarkdownLinkTarget('mailto:test@example.com')).toEqual({
      kind: 'url',
      url: 'mailto:test@example.com',
    })
  })
})

describe('markdownUrlTransform', () => {
  it('preserves dangerous anchor hrefs for custom click routing', () => {
    const anchorNode = { tagName: 'a' }
    expect(markdownUrlTransform('file:///tmp/test.md', 'href', anchorNode as never)).toBe('file:///tmp/test.md')
    expect(markdownUrlTransform('javascript:alert(1)', 'href', anchorNode as never)).toBe('javascript:alert(1)')
  })

  it('still sanitizes dangerous non-anchor URL attributes', () => {
    const imageNode = { tagName: 'img' }
    expect(markdownUrlTransform('javascript:alert(1)', 'src', imageNode as never)).toBe('')
  })

  // A drive letter reads as a scheme to the default transform, which would hand the component an
  // empty source. A source that names a file is the component's business, not the sanitizer's.
  it('keeps a file path as an image source so the picture can be read', () => {
    const imageNode = { tagName: 'img' }
    expect(markdownUrlTransform('C:\\Users\\Ryan\\a.png', 'src', imageNode as never)).toBe('C:\\Users\\Ryan\\a.png')
    expect(markdownUrlTransform('C:/Users/Ryan/a.png', 'src', imageNode as never)).toBe('C:/Users/Ryan/a.png')
    expect(markdownUrlTransform('shots/cart.png', 'src', imageNode as never)).toBe('shots/cart.png')
  })

  it('keeps stripping an image source that is neither a path nor a safe address', () => {
    const imageNode = { tagName: 'img' }
    expect(markdownUrlTransform('data:image/png;base64,AAAA', 'src', imageNode as never)).toBe('')
    expect(markdownUrlTransform('javascript:alert(1)', 'src', imageNode as never)).toBe('')
  })

  it('keeps safe anchor hrefs unchanged', () => {
    const anchorNode = { tagName: 'a' }
    expect(markdownUrlTransform('https://example.com', 'href', anchorNode as never)).toBe('https://example.com')
  })
})

describe('ReactMarkdown anchor rendering with markdownUrlTransform', () => {
  function render(markdown: string): string {
    return renderToStaticMarkup(React.createElement(ReactMarkdown, {
      urlTransform: markdownUrlTransform,
      components: {
        a: ({ href, children }) => React.createElement('a', {
          href: href ? defaultUrlTransform(href) || undefined : undefined,
          'data-raw-href': href,
        }, children),
      },
      children: markdown,
    }))
  }

  it('lets file links reach the custom anchor while keeping the DOM href sanitized', () => {
    const html = render('[report](file:///Users/tester/report.pdf)')
    expect(html).toContain('data-raw-href="file:///Users/tester/report.pdf"')
    expect(html).not.toContain('<a href="file:///Users/tester/report.pdf"')
  })

  it('lets javascript links reach the custom anchor while keeping the DOM href sanitized', () => {
    const html = render('[boom](javascript:alert(1))')
    expect(html).toContain('data-raw-href="javascript:alert(1)"')
    expect(html).not.toContain('<a href="javascript:alert')
  })

  it('keeps safe web links in the DOM href for normal browser affordances', () => {
    const html = render('[site](https://example.com/path)')
    expect(html).toContain('href="https://example.com/path"')
  })
})

describe('ReactMarkdown image rendering with markdownUrlTransform', () => {
  function render(markdown: string): string {
    return renderToStaticMarkup(React.createElement(ReactMarkdown, {
      urlTransform: markdownUrlTransform,
      components: {
        // The real component reads the file through the platform; this only checks what it is
        // handed, which is the part the transform decides.
        img: ({ node: _node, ...props }) => React.createElement('img', props),
      },
      children: markdown,
    }))
  }

  it('hands an absolute Windows image path to the image component', () => {
    // Markdown percent-encodes a destination, so the component sees the URI-spelled path; it
    // decodes it before reading the file (`imageFilePath`).
    expect(render('![x](C:\\Users\\Ryan\\a.png)')).toContain('src="C:%5CUsers%5CRyan%5Ca.png"')
  })

  it('never hands a dangerous image source to the browser', () => {
    expect(render('![x](javascript:alert(1))')).not.toContain('src="javascript:')
  })
})

describe('classifyMarkdownLinkTarget', () => {
  it('classifies absolute unix file paths as file', () => {
    expect(classifyMarkdownLinkTarget('/Users/balintorosz/.craft-agent/sessions/abc/image.jpg')).toBe('file')
  })

  it('classifies file URLs as file', () => {
    expect(classifyMarkdownLinkTarget('file:///Users/tester/report.xlsx')).toBe('file')
  })

  it('classifies https links as url', () => {
    expect(classifyMarkdownLinkTarget('https://example.com/image.jpg')).toBe('url')
  })

  it('classifies mailto links as url', () => {
    expect(classifyMarkdownLinkTarget('mailto:test@example.com')).toBe('url')
  })
})

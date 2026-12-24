import { describe, expect, it } from 'bun:test'
import { encodePreviewFolder, previewFileNameOf, previewFolderOf } from '../html-preview'

/**
 * How a previewed file is addressed on a host that serves its folder.
 *
 * Three callers agree through these: the reading face and the `html-preview` base (a URL), the
 * creation poster (a URL for a hidden window), and the hub's route (which decodes the folder and
 * fences it). A separator neither side agrees on is a page with no styles, so both are pinned here.
 */
describe('previewFolderOf / previewFileNameOf', () => {
  it('splits a path the way the platform that wrote it did', () => {
    expect(previewFolderOf('/w/s/data/report.html')).toBe('/w/s/data')
    expect(previewFileNameOf('/w/s/data/report.html')).toBe('report.html')
    expect(previewFolderOf('C:\\w\\s\\data\\report.html')).toBe('C:\\w\\s\\data')
    expect(previewFileNameOf('C:\\w\\s\\data\\report.html')).toBe('report.html')
  })

  it('keeps a name with spaces and a non-ASCII name whole', () => {
    expect(previewFileNameOf('/w/产物 页面.html')).toBe('产物 页面.html')
    expect(previewFolderOf('/w/产物 页面.html')).toBe('/w')
  })

  it('answers null when there is no folder to name', () => {
    expect(previewFolderOf('report.html')).toBeNull()
    expect(previewFileNameOf('/w/s/data/')).toBeNull()
  })
})

describe('encodePreviewFolder', () => {
  it('is one base64url segment, whatever the folder contains', () => {
    for (const folder of ['/w/s/data', 'C:\\Program Files\\产物', '/a/b c#d?e']) {
      const segment = encodePreviewFolder(folder)
      expect(segment).toMatch(/^[A-Za-z0-9_-]+$/)
      expect(Buffer.from(segment, 'base64url').toString('utf8')).toBe(folder)
    }
  })
})

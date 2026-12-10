import { defaultUrlTransform, type UrlTransform } from 'react-markdown'
import { isFilePathTarget } from './linkify'

export const markdownUrlTransform: UrlTransform = (value, key, node) => {
  const tagName = typeof node === 'object' && node && 'tagName' in node
    ? String((node as { tagName?: unknown }).tagName)
    : ''

  // ReactMarkdown's default transform strips file:/javascript:/data: before
  // custom components receive props. For anchors, preserve the original target
  // so our custom <a> can route normal clicks through onFileClick/onUrlClick
  // while still writing a separately sanitized DOM href.
  if (key === 'href' && tagName === 'a') return value

  // A picture's source that names a file — beside the document, or an absolute path — is read
  // through the platform (`MarkdownImage`). The default transform would take `C:` for an unknown
  // scheme and strip the path to nothing, so a drive-letter source never reached the component.
  // Only a destination that really is a path is kept; every address and dangerous scheme still
  // goes through the default transform.
  if (key === 'src' && tagName === 'img' && isFilePathTarget(value)) return value

  return defaultUrlTransform(value)
}

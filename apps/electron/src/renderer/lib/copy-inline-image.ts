/**
 * Put a picture the page already holds on the clipboard.
 *
 * A `data:`/`blob:` picture has no address to download and no file on disk: the bytes exist only
 * in this document. Drawing it is also what makes any format Chromium can show — WebP, a GIF's
 * first frame, an SVG — come out as the PNG a clipboard expects; sending the bytes as they are
 * would leave the common formats unreadable to `nativeImage` in main.
 */
export async function copyInlineImage(src: string): Promise<void> {
  const image = new Image()
  image.src = src
  await image.decode()
  if (!image.naturalWidth || !image.naturalHeight) {
    throw new Error('The image has no pixels to copy')
  }

  const canvas = document.createElement('canvas')
  canvas.width = image.naturalWidth
  canvas.height = image.naturalHeight
  const context = canvas.getContext('2d')
  if (!context) throw new Error('The canvas is unavailable')
  context.drawImage(image, 0, 0)

  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'))
  if (!blob) throw new Error('The image could not be encoded')
  await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })])
}

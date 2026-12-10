# TODO

Measured, deliberately deferred. Each item names the code it belongs to, so it can be picked up
without this conversation.

## Pictures

- [ ] **Cap the size an image is inlined at.** `file.READ_DATA_URL` reads the whole file and
      base64s it with no limit (`packages/server-core/src/handlers/rpc/files.ts`). A large picture
      costs its own size several times over across the main and renderer processes. `stat` first;
      above a threshold, do not inline it.
- [ ] **Read pictures when they reach the viewport, and cache them.** `MarkdownImage` reads on
      mount (`packages/ui/src/components/markdown/MarkdownImage.tsx`), so every picture in a long
      message is read whether it is on screen or not. The data URL lives only in component state,
      so the same file is read again in another message, after a remount, or when a document is
      reopened (`DocumentImage` dedupes per editor only). Add an `IntersectionObserver` and one
      bounded cache keyed by path, shared by both faces.

## Markdown rendering

- [ ] **One `TooltipProvider` per message, not per link.** Every anchor wraps itself in one
      (`packages/ui/src/components/markdown/Markdown.tsx`); a message with 200 links creates 200
      providers. Hoist a single provider around the markdown container.
- [ ] **Split streaming content incrementally.** `StreamingMarkdown` re-scans the whole content
      with `splitIntoBlocks` on every chunk
      (`apps/electron/src/renderer/components/markdown/StreamingMarkdown.tsx`). Rendering is
      memoized per block; the scan is not. Measure a ~20k-character output before changing it.
- [ ] **Throttle the picture scan in the editor.** `TiptapMarkdownEditor` runs
      `resolveDocumentPictures` on every content change, walking every node
      (`packages/ui/src/components/markdown/TiptapMarkdownEditor.tsx`). Large documents written to
      frequently pay for a full walk per write.

## Not the plan

Loading pictures through `file://`. The window's origin is not `file:`, Chromium blocks that
subresource, it would bypass `validateFilePath`, and in a remote window it would read the wrong
machine. If base64 is to go, the shape is a `craft-local://` picture host with its own allowlist,
like `media-host.ts`.

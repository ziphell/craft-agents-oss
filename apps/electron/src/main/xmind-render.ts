/**
 * A `.xmind` workbook → its cover, photographed in the editor that draws it.
 *
 * Two callers want this picture: a creations card wants a poster, and `xmind_tool render` wants the
 * map in the reply so a model can look at what it built. Both go through the same window and the
 * same editor, so the two answers cannot disagree.
 *
 * The editor (`simple-mind-map`) is already the thing that knows how a workbook looks; a second
 * renderer would be a second answer to the same question. This opens the editor in a hidden
 * window, hands it the file through the same `craft-xmind/v1` bridge a conversation uses, waits
 * for the canvas to render, and photographs the container. It is the poster route; `apply` is
 * still the route that preserves the fields the editor does not model.
 */

import { session } from 'electron'
import { XMIND_EDITOR_PATH } from '@craft-agent/shared/xmind/editor-shell'
import { xmindOriginUrl } from './xmind-host'
import { registerLocalOriginHandler } from './local-origin-router'
import { captureSurface } from './capture-surface'

/** A map too large to hand the hidden window is not worth a cover. */
const MAX_POSTER_SOURCE_BYTES = 16 * 1024 * 1024
const LOAD_TIMEOUT_MS = 15_000

export async function renderXmindPoster(
  bytes: Uint8Array,
  sheet?: string,
): Promise<Buffer | null> {
  if (bytes.byteLength > MAX_POSTER_SOURCE_BYTES) return null
  const origin = xmindOriginUrl()
  if (!origin) return null
  // A capture can be the first thing that asks for the scheme in this session.
  registerLocalOriginHandler(session.defaultSession)

  const base64 = Buffer.from(bytes).toString('base64')
  const sheetJson = JSON.stringify(sheet ?? '')

  const captured = await captureSurface({
    url: `${origin}${XMIND_EDITOR_PATH}?readonly=1`,
    size: { width: 1600, height: 900 },
    javascript: true,
    timeoutMs: 25_000,
    prepare: async (surface) => {
      // `loaded` is posted as soon as `setData` is called. The render follows it, and the editor
      // also emits `rendered` for its blank first canvas — so a fixed settle after `loaded` is
      // what distinguishes the workbook's picture from that placeholder.
      await surface.run(`new Promise(function (resolve, reject) {
        var binary = atob(${JSON.stringify(base64)});
        var array = new Uint8Array(binary.length);
        for (var i = 0; i < binary.length; i++) array[i] = binary.charCodeAt(i);
        var timer = setTimeout(function () {
          cleanup();
          reject(new Error('The mind-map editor did not finish drawing in time.'));
        }, ${LOAD_TIMEOUT_MS});
        var loadedTimer = null;
        function cleanup() {
          clearTimeout(timer);
          if (loadedTimer) clearTimeout(loadedTimer);
          window.removeEventListener('message', onMessage);
        }
        function onMessage(event) {
          var message = event.data;
          if (!message || message.protocol !== 'craft-xmind/v1') return;
          if (message.type === 'loaded' && !loadedTimer) {
            loadedTimer = setTimeout(function () {
              cleanup();
              resolve(true);
            }, 1200);
          }
          if (message.type === 'error') {
            cleanup();
            reject(new Error(message.message || 'The mind-map editor could not open the workbook.'));
          }
        }
        window.addEventListener('message', onMessage);
        window.postMessage({
          protocol: 'craft-xmind/v1',
          type: 'load',
          bytes: array.buffer,
          fileName: 'poster.xmind',
          sheet: ${sheetJson}
        }, '*', [array.buffer]);
      })`)

      // Scale the map up to the canvas; `fit` only shrinks, so a small map would otherwise be a
      // stamp in the middle of a white card.
      await surface.run(`window.postMessage({ protocol: 'craft-xmind/v1', type: 'cover' }, '*')`)
      await surface.settle(400)
      return surface.run(`(function () {
        var el = document.getElementById('mindMapContainer');
        if (!el) return null;
        var r = el.getBoundingClientRect();
        return { x: Math.round(r.x), y: Math.round(r.y), width: Math.round(r.width), height: Math.round(r.height) };
      })()`)
    },
    // A small map is mostly white but is still the map its file holds; the default 0.8% floor is
    // for documents, not diagrams.
    minInk: 0.001,
    settleMs: 300,
  })

  return captured ? captured.png : null
}

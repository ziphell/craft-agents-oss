/**
 * Type declarations for the Motion component worker API (`CraftMotion.define`).
 *
 * Copy or reference this file from a component's `src/*.ts` when authoring with TypeScript
 * (`bun run motion:build-component <timeline>/templates/<id>` bundles it to `component.js`).
 *
 * The component runs inside a dedicated Web Worker with an OffscreenCanvas — no DOM, no preload,
 * no IPC and no Node. `renderFrame(time)` is the only clock; the host drives it and transfers each
 * frame back as an ImageBitmap.
 */

export type CraftMotionParamValue = string | number | boolean | null | string[]

export interface CraftMotionHost {
  /** The canvas the component draws into. 2D or WebGL (Three.js) — transparent background. */
  canvas: OffscreenCanvas
  /** Pixel size of the component picture (typically the composition's own size). */
  width: number
  height: number
  /** Stable per-overlay seed; derive deterministic randomness from it in mount(). */
  seed: number
  /**
   * Resolve a component-relative asset path (e.g. `assets/glow.png`) to a fetchable URL.
   * Returns null when the path escapes the component folder or no base is available.
   */
  resolveAsset: (src: string) => string | null
  /**
   * CSS family of the project font loaded from component.json's `fontFamily` (default noto-sans-sc).
   * Use it in `ctx.font`; it is the only family guaranteed to have the checked glyph set.
   */
  fontFamily: string | null
  /** Three.js namespace, present only when component.json declares `three: true`. */
  THREE?: unknown
}

export interface CraftMotionDefinition {
  /**
   * Called once before the first frame. Async work (textures, fonts) must finish before resolving.
   * `params` is the schema defaults merged with the TLML `<param>` overrides.
   */
  mount?(host: CraftMotionHost, params: Record<string, CraftMotionParamValue>): void | Promise<void>
  /**
   * Draw the frame at `time` seconds of component-local time.
   * The picture must depend only on `time`, `params` and data prepared in `mount()`.
   */
  renderFrame?(time: number): void | Promise<void>
  /** Release bitmaps, geometries, materials and renderers. */
  dispose?(): void
}

export interface CraftMotionGlobal {
  define(definition: CraftMotionDefinition): void
}

declare global {
  const CraftMotion: CraftMotionGlobal
  interface Window {
    CraftMotion: CraftMotionGlobal
  }
}

export {}

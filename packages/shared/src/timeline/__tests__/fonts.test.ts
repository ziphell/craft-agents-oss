import { describe, expect, test } from 'bun:test'
import type { EditOverlay } from '../overlay.ts'
import {
  DEFAULT_FONT_FAMILY,
  DEFAULT_FONT_ID,
  isRestrictedFontFamily,
  projectFontAlias,
  projectFontError,
  projectFontIdOf,
  requireProjectFont,
  restrictedFontError,
  safeFontOf,
  timelineFontCss,
} from '../fonts.ts'
import { ensureTimelineFonts, loadedFontFamilyCss } from '../font-loader.ts'

describe('font policy', () => {
  test('refuses proprietary system and foundry families, including CSS stacks', () => {
    for (const family of [
      'Microsoft YaHei',
      '微软雅黑',
      '"Microsoft YaHei", sans-serif',
      'PingFang SC',
      '苹方-简',
      'Hiragino Sans GB',
      '华文黑体',
      'STHeiti',
      '宋体',
      'SimSun',
      '方正兰亭黑',
      'FZLanTingHeiS-R-GB',
      '汉仪旗黑',
      'HYQiHei',
      '造字工房尚黑',
    ]) {
      expect(isRestrictedFontFamily(family)).toBe(true)
    }
  })

  test('allows commercial-safe catalog fonts and generic families', () => {
    for (const family of [
      'Noto Sans SC',
      '思源黑体',
      'Source Han Sans SC',
      'Smiley Sans',
      '得意黑',
      '阿里巴巴普惠体',
      'Alibaba PuHuiTi 3.0',
      DEFAULT_FONT_FAMILY,
      'LXGW WenKai',
      '霞鹜文楷',
      'ZCOOL KuaiLe',
      'serif',
      'sans-serif',
      'system-ui',
      'Georgia, serif',
      '',
      undefined,
    ]) {
      expect(isRestrictedFontFamily(family)).toBe(false)
    }
  })

  test('resolves catalog aliases and produces an actionable refusal', () => {
    expect(safeFontOf('得意黑')?.family).toBe('Smiley Sans')
    expect(safeFontOf('思源黑体')?.family).toBe('Noto Sans SC')
    expect(safeFontOf('阿里巴巴普惠体')?.id).toBe('alibaba-puhuiti')
    expect(safeFontOf('JetBrains Mono')?.category).toBe('mono')
    expect(safeFontOf('Noto Sans Mono')?.category).toBe('mono')
    expect(DEFAULT_FONT_FAMILY).toBe('noto-sans-sc')
    expect(DEFAULT_FONT_ID).toBe('noto-sans-sc')
    expect(restrictedFontError('微软雅黑')).toContain('微软雅黑')
    expect(restrictedFontError('微软雅黑')).toContain('restricted')
    expect(restrictedFontError('微软雅黑')).toContain('Noto Sans SC')
  })

  test('project font ids: defaults, canonical ids, single-family CSS and no system fallback', () => {
    expect(projectFontIdOf('noto-sans-sc')).toBe('noto-sans-sc')
    expect(projectFontIdOf('Noto Sans SC')).toBe('noto-sans-sc')
    expect(projectFontIdOf('思源黑体')).toBe('noto-sans-sc')
    expect(projectFontIdOf('smiley-sans')).toBe('smiley-sans')
    expect(projectFontIdOf('sans-serif')).toBeUndefined()
    expect(projectFontIdOf('Inter')).toBeUndefined()
    expect(projectFontIdOf('Microsoft YaHei')).toBeUndefined()
    expect(projectFontIdOf('Noto Sans SC, sans-serif')?.valueOf()).toBe('noto-sans-sc')

    expect(() => requireProjectFont('Inter')).toThrow('project font id')
    expect(projectFontError('Inter')).toContain('noto-sans-sc')
    expect(timelineFontCss()).toBe('"Noto Sans SC"')
    expect(timelineFontCss('noto-sans-sc')).toBe('"Noto Sans SC"')
    expect(timelineFontCss()).not.toContain('sans-serif')
    expect(projectFontAlias('smiley-sans')).toBe('CraftTimelineFont-smiley-sans')
    expect(projectFontAlias('noto-sans-sc')).toBe('CraftTimelineFont-noto-sans-sc')
  })
})

describe('system-installed catalog fonts', () => {
  const withFakeCanvas = async (installed: string, run: () => Promise<void>) => {
    const original = (globalThis as { document?: unknown }).document
    const context = {
      _font: '',
      get font() {
        return this._font
      },
      set font(value: string) {
        this._font = value
      },
      measureText() {
        // Only the installed family changes the measured width; a missing one falls back.
        return { width: this._font.includes(installed) ? 120 : 100 }
      },
    }
    ;(globalThis as { document?: unknown }).document = {
      createElement: () => ({ getContext: () => context }),
    }
    try {
      await run()
    } finally {
      if (original === undefined) delete (globalThis as { document?: unknown }).document
      else (globalThis as { document?: unknown }).document = original
    }
  }
  const reader = {
    fontDirectory: '/workspace/timelines/fonts',
    readFile: async (): Promise<Uint8Array> => {
      throw new Error('no project font file')
    },
  }
  const textOverlay = (id: string, fontFamily: string): EditOverlay =>
    ({
      id,
      kind: 'text',
      text: '你好',
      start: 0,
      duration: 1,
      style: { fontFamily },
    }) as unknown as EditOverlay

  test('resolves a catalog font from the installed copy when the project file is missing', async () => {
    await withFakeCanvas('"Noto Sans SC"', async () => {
      await ensureTimelineFonts([textOverlay('o1', 'noto-sans-sc')], reader)
      expect(loadedFontFamilyCss('noto-sans-sc')).toBe('"Noto Sans SC"')
    })
  })

  test('still refuses when neither the file nor an installed copy exists, and names how to fix it', async () => {
    await withFakeCanvas('"Never Installed"', async () => {
      await expect(ensureTimelineFonts([textOverlay('o2', 'smiley-sans')], reader)).rejects.toThrow(
        'install "Smiley Sans"',
      )
    })
  })

  test('resolves an installed copy when the renderer was given no font directory', async () => {
    await withFakeCanvas('"LXGW WenKai"', async () => {
      await ensureTimelineFonts([textOverlay('o4', 'lxgw-wenkai')], {
        fontDirectory: '',
        readFile: async (): Promise<Uint8Array> => {
          throw new Error('no project font file')
        },
      })
      expect(loadedFontFamilyCss('lxgw-wenkai')).toBe('"LXGW WenKai"')
    })
  })

  test('names the missing directory when neither a file nor an installed copy exists', async () => {
    await withFakeCanvas('"Never Installed"', async () => {
      await expect(
        ensureTimelineFonts([textOverlay('o5', 'alibaba-puhuiti')], {
          fontDirectory: '',
          readFile: async (): Promise<Uint8Array> => {
            throw new Error('no project font file')
          },
        }),
      ).rejects.toThrow('no font directory was given')
    })
  })

  test('never resolves restricted families through the installed-font path', async () => {
    await withFakeCanvas('"Microsoft YaHei"', async () => {
      await expect(
        ensureTimelineFonts([textOverlay('o3', 'Microsoft YaHei')], reader),
      ).rejects.toThrow('project font id')
    })
  })
})

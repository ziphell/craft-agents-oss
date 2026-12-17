import { describe, expect, test } from 'bun:test'
import {
  DEFAULT_FONT_FAMILY,
  isRestrictedFontFamily,
  restrictedFontError,
  safeFontOf,
} from '../fonts.ts'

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
    expect(DEFAULT_FONT_FAMILY).toContain('Noto Sans SC')
    expect(restrictedFontError('微软雅黑')).toContain('微软雅黑')
    expect(restrictedFontError('微软雅黑')).toContain('restricted')
    expect(restrictedFontError('微软雅黑')).toContain('Noto Sans SC')
  })
})

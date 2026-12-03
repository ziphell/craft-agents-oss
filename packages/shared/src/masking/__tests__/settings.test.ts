import { describe, expect, it } from 'bun:test';

import {
  DEFAULT_MASKING_SETTINGS,
  LIMITS,
  normalizeMaskingSettings,
  PDF_PAGE_WIDTH,
  resolveMaskingSettings,
} from '../settings.ts';

describe('masking settings', () => {
  it('is off, empty and block-styled when nothing is configured', () => {
    const { settings, issues } = normalizeMaskingSettings(undefined);
    expect(settings).toEqual(DEFAULT_MASKING_SETTINGS);
    expect(issues).toEqual([]);
  });

  it('never turns masking on by accident', () => {
    const { settings, issues } = normalizeMaskingSettings({ enabled: 'yes' as never });
    expect(settings.enabled).toBe(false);
    expect(issues).toEqual([{ field: 'enabled', reason: 'wrong-type' }]);
  });

  it('keeps good terms, drops duplicates, reports what it refused', () => {
    const { settings, issues } = normalizeMaskingSettings({
      terms: [' 星云科技 ', '星云科技', '李', 42, 'x'.repeat(LIMITS.termLength + 1)],
    });
    expect(settings.terms).toEqual(['星云科技', '李']);
    expect(issues.map((i) => i.reason).sort()).toEqual(['too-long', 'too-short', 'wrong-type']);
  });

  it('refuses a pattern that does not compile, and keeps the rest', () => {
    const { settings, issues } = normalizeMaskingSettings({
      patterns: [
        { pattern: '(unclosed' },
        { pattern: 'PRJ-[0-9]+', type: 'ORG', label: '项目代号' },
        { pattern: 'X', flags: 'g' },
        { pattern: 'Y', type: 'NOPE' },
      ],
    });
    expect(settings.patterns).toEqual([{ pattern: 'PRJ-[0-9]+', type: 'ORG', label: '项目代号' }]);
    expect(issues.map((i) => i.reason)).toEqual(['invalid-regex', 'unknown-flag', 'unknown-type']);
  });

  it('caps the lists instead of accepting an unbounded file', () => {
    const many = Array.from({ length: LIMITS.terms + 10 }, (_, i) => `词${i}号`);
    const { settings, issues } = normalizeMaskingSettings({ terms: many });
    expect(settings.terms).toHaveLength(LIMITS.terms);
    expect(issues.some((i) => i.reason === 'too-many')).toBe(true);
  });

  it('accepts only the two image styles', () => {
    expect(normalizeMaskingSettings({ imageStyle: 'placeholder' }).settings.imageStyle).toBe('placeholder');
    const bad = normalizeMaskingSettings({ imageStyle: 'blur' as never });
    expect(bad.settings.imageStyle).toBe('fill');
    expect(bad.issues[0]?.field).toBe('imageStyle');
  });

  it('resolves per field: a session that flips the switch inherits the workspace terms', () => {
    const { settings, from } = resolveMaskingSettings({
      session: { enabled: true },
      workspace: { terms: ['星云科技'], patterns: [{ pattern: 'PRJ-[0-9]+' }] },
      global: { enabled: false, imageStyle: 'placeholder' },
    });
    expect(settings.enabled).toBe(true);
    expect(settings.terms).toEqual(['星云科技']);
    expect(settings.patterns).toHaveLength(1);
    expect(settings.imageStyle).toBe('placeholder');
    expect(from).toEqual({ enabled: 'session', terms: 'workspace', patterns: 'workspace', imageStyle: 'global' });
  });

  it('lets the nearest layer win a field, and does not let an empty layer reset it', () => {
    const { settings } = resolveMaskingSettings({
      session: {},
      project: { terms: [] },
      workspace: { terms: ['甲', '乙'] },
    });
    expect(settings.terms).toEqual([]);
  });

  it('reports issues from the resolved input, not just the first layer', () => {
    const { issues } = resolveMaskingSettings({ workspace: { patterns: [{ pattern: '([a' }] } });
    expect(issues.map((i) => i.reason)).toContain('invalid-regex');
  });

  it('carries the PDF decision in the same block, defaulting to text', () => {
    expect(normalizeMaskingSettings(undefined).settings.pdf).toBe('text');
    expect(normalizeMaskingSettings({ pdf: 'image' }).settings.pdf).toBe('image');
    const bad = normalizeMaskingSettings({ pdf: 'both' as never });
    expect(bad.settings.pdf).toBe('text');
    expect(bad.issues[0]).toMatchObject({ field: 'pdf', reason: 'wrong-type' });
  });

  it('clamps the page width instead of refusing a typo', () => {
    expect(normalizeMaskingSettings({ pdfPageWidth: 3000 }).settings.pdfPageWidth).toBe(PDF_PAGE_WIDTH.max);
    expect(normalizeMaskingSettings({ pdfPageWidth: 100 }).settings.pdfPageWidth).toBe(PDF_PAGE_WIDTH.min);
    const typo = normalizeMaskingSettings({ pdfPageWidth: 3000 });
    expect(typo.issues[0]).toMatchObject({ field: 'pdfPageWidth', reason: 'out-of-range' });
    expect(normalizeMaskingSettings({ pdfPageWidth: Number.NaN }).settings.pdfPageWidth).toBe(PDF_PAGE_WIDTH.default);
  });

  it('inherits the PDF choice from the nearest layer that mentions it', () => {
    const { settings, from } = resolveMaskingSettings({
      session: { enabled: true },
      project: { pdf: 'image' },
      workspace: { pdf: 'text', pdfPageWidth: 1600 },
    });
    expect(settings.pdf).toBe('image');
    expect(settings.pdfPageWidth).toBe(1600);
    expect(from).toMatchObject({ pdf: 'project', pdfPageWidth: 'workspace' });
  });
});

import { describe, expect, it } from 'bun:test';

import {
  DEFAULT_MASKING_SETTINGS,
  LIMITS,
  normalizeMaskingOverride,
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

  it('caps the lists instead of accepting an unbounded file', () => {
    const many = Array.from({ length: LIMITS.terms + 10 }, (_, i) => `词${i}号`);
    const { settings, issues } = normalizeMaskingSettings({ terms: many });
    expect(settings.terms).toHaveLength(LIMITS.terms);
    expect(issues.some((i) => i.reason === 'too-many')).toBe(true);
  });

  it('captures a layer without filling fields the caller did not send', () => {
    const { settings, issues } = normalizeMaskingOverride({
      terms: { '星云科技': true, 'Project Falcon': false },
    });
    expect(settings).toEqual({ terms: { '星云科技': true, 'Project Falcon': false } });
    expect(issues).toEqual([]);
  });

  it('merges terms per entry, so one override does not drop the inherited list', () => {
    const { settings, termFrom } = resolveMaskingSettings({
      project: { terms: { '星云科技': false, 'Project Falcon': true } },
      workspace: { terms: { '星云科技': true, '王敏': true } },
    });
    expect([...settings.terms].sort()).toEqual(['Project Falcon', '王敏']);
    expect(termFrom).toEqual({
      '星云科技': 'project',
      'Project Falcon': 'project',
      '王敏': 'workspace',
    });
  });

  it('treats a legacy list as all enabled and folds case across layers', () => {
    const { settings } = resolveMaskingSettings({
      project: { terms: { 'PROJECT FALCON': false } },
      workspace: { terms: ['Project Falcon', '星云科技'] },
    });
    expect(settings.terms).toEqual(['星云科技']);
  });

  it('captures only the type switches a layer sends', () => {
    const { settings } = normalizeMaskingOverride({ types: { PHN: false } });
    expect(settings).toEqual({ types: { PHN: false } });
  });

  it('defaults the seal switch on and rejects a non-boolean', () => {
    expect(normalizeMaskingSettings({}).settings.seal).toBe(true);
    const bad = normalizeMaskingSettings({ seal: 'yes' as never });
    expect(bad.settings.seal).toBe(true);
    expect(bad.issues).toEqual([{ field: 'seal', reason: 'wrong-type' }]);
  });

  it('captures and resolves the seal switch per layer', () => {
    expect(normalizeMaskingOverride({ seal: false }).settings).toEqual({ seal: false });
    const { settings, from } = resolveMaskingSettings({
      session: { seal: false },
      workspace: { seal: true },
    });
    expect(settings.seal).toBe(false);
    expect(from).toMatchObject({ seal: 'session' });
  });

  it('defaults audio filtering on and rejects a non-boolean', () => {
    expect(normalizeMaskingSettings({}).settings.audioFiltering).toBe(true);
    const bad = normalizeMaskingSettings({ audioFiltering: 'no' as never });
    expect(bad.settings.audioFiltering).toBe(true);
    expect(bad.issues).toEqual([{ field: 'audioFiltering', reason: 'wrong-type' }]);
  });

  it('captures and resolves audio filtering per layer', () => {
    expect(normalizeMaskingOverride({ audioFiltering: false }).settings).toEqual({ audioFiltering: false });
    const { settings, from } = resolveMaskingSettings({
      session: { audioFiltering: false },
      workspace: { audioFiltering: true },
    });
    expect(settings.audioFiltering).toBe(false);
    expect(from).toMatchObject({ audioFiltering: 'session' });
  });

  it('resolves type switches per type and fills missing ones as enabled', () => {
    const { settings, from } = resolveMaskingSettings({
      project: { types: { PHN: false } },
      workspace: { types: { BNK: false } },
    });
    expect(settings.types).toEqual({
      PER: true,
      ORG: true,
      ADR: true,
      PHN: false,
      EML: true,
      IDN: true,
      BNK: false,
      PWD: true,
    });
    expect(from.types).toBe('project');
  });

  it('resolves per field: a session that flips the switch inherits the workspace terms', () => {
    const { settings, from } = resolveMaskingSettings({
      session: { enabled: true },
      workspace: { terms: ['星云科技'] },
      global: { enabled: false },
    });
    expect(settings.enabled).toBe(true);
    expect(settings.terms).toEqual(['星云科技']);
    expect(from).toEqual({ enabled: 'session', terms: 'workspace' });
  });

  it('lets a project disable one term without dropping the rest of the list', () => {
    const { settings } = resolveMaskingSettings({
      project: { terms: { '甲': false } },
      workspace: { terms: ['甲', '乙'] },
    });
    expect(settings.terms).toEqual(['乙']);
  });

  it('reports issues from the resolved input, not just the first layer', () => {
    const { issues } = resolveMaskingSettings({ workspace: { types: { PER: 'yes' as never } } });
    expect(issues.map((i) => i.reason)).toContain('wrong-type');
  });

  it('clamps the page width instead of refusing a typo', () => {
    expect(normalizeMaskingSettings({ pdfPageWidth: 3000 }).settings.pdfPageWidth).toBe(PDF_PAGE_WIDTH.max);
    expect(normalizeMaskingSettings({ pdfPageWidth: 100 }).settings.pdfPageWidth).toBe(PDF_PAGE_WIDTH.min);
    const typo = normalizeMaskingSettings({ pdfPageWidth: 3000 });
    expect(typo.issues[0]).toMatchObject({ field: 'pdfPageWidth', reason: 'out-of-range' });
    expect(normalizeMaskingSettings({ pdfPageWidth: Number.NaN }).settings.pdfPageWidth).toBe(PDF_PAGE_WIDTH.default);
  });

  it('inherits the page width from the nearest layer that mentions it', () => {
    const { settings, from } = resolveMaskingSettings({
      session: { enabled: true },
      project: { pdfPageWidth: 1600 },
      workspace: { pdfPageWidth: 900 },
    });
    expect(settings.pdfPageWidth).toBe(1600);
    expect(from).toMatchObject({ pdfPageWidth: 'project' });
  });
});

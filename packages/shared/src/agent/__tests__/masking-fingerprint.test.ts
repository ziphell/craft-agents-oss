import { describe, expect, it } from 'bun:test';

import {
  maskingSettingsFingerprint,
  maskingTextSettingsFingerprint,
} from '../masking-hook.ts';

const base = {
  enabled: true,
  terms: ['星云科技'],
  types: { PHN: true, PER: false },
  seal: true,
  pdfPageWidth: 1240,
};

describe('masking settings fingerprints', () => {
  it('keeps picture-only settings out of the text fingerprint', () => {
    const sealOff = { ...base, seal: false };
    const narrowPage = { ...base, pdfPageWidth: 900 };

    // The runtime/restart side must notice a picture setting change.
    expect(maskingSettingsFingerprint(sealOff)).not.toBe(maskingSettingsFingerprint(base));
    expect(maskingSettingsFingerprint(narrowPage)).not.toBe(maskingSettingsFingerprint(base));

    // Text history must not be re-masked because a picture setting changed.
    expect(maskingTextSettingsFingerprint(sealOff)).toBe(maskingTextSettingsFingerprint(base));
    expect(maskingTextSettingsFingerprint(narrowPage)).toBe(maskingTextSettingsFingerprint(base));
  });

  it('still notices a text setting change', () => {
    expect(maskingTextSettingsFingerprint({ ...base, terms: ['Project Falcon'] }))
      .not.toBe(maskingTextSettingsFingerprint(base));
    expect(maskingTextSettingsFingerprint({ ...base, types: { ...base.types, PER: true } }))
      .not.toBe(maskingTextSettingsFingerprint(base));
    expect(maskingTextSettingsFingerprint({ ...base, enabled: false }))
      .not.toBe(maskingTextSettingsFingerprint(base));
  });
});

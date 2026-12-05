import { describe, it, expect } from 'bun:test';
import {
  cleanupModeState,
  formatSessionState,
  getPermissionModeDiagnostics,
  hydratePreviousPermissionMode,
  initializeModeState,
  setPermissionMode,
} from '../mode-manager.ts';
import {
  clearAndroidPhonePromptState,
  setAndroidPhonePromptState,
} from '../android-phone-prompt-state.ts';

describe('mode transition session_state context', () => {
  it('includes explicit transition metadata after a mode change', () => {
    const sessionId = `mode-transition-${Date.now()}`;

    initializeModeState(sessionId, 'safe');
    setPermissionMode(sessionId, 'allow-all', {
      changedBy: 'user',
      changedAt: '2026-03-02T08:00:00.000Z',
    });

    const diagnostics = getPermissionModeDiagnostics(sessionId);
    expect(diagnostics.permissionMode).toBe('allow-all');
    expect(diagnostics.previousPermissionMode).toBe('safe');
    expect(diagnostics.transitionDisplay).toBe('Explore -> Execute');

    const stateBlock = formatSessionState(sessionId, {
      plansFolderPath: '/tmp/plans',
      dataFolderPath: '/tmp/data',
    });

    expect(stateBlock).toContain('permissionMode: execute');
    expect(stateBlock).toContain('modeTransition: Explore -> Execute');
    expect(stateBlock).toContain('modeChangedBy: user');
    expect(stateBlock).toContain('modeChangedAt: 2026-03-02T08:00:00.000Z');
    expect(stateBlock).toContain('modeVersion: 2');
    expect(stateBlock).toContain('modeChangeSummary: Last mode change by user at 2026-03-02T08:00:00.000Z (Explore -> Execute, modeVersion=2)');
    expect(stateBlock).toContain('modeChangeUserSignal: The user changed mode manually. Apply this mode immediately for this turn.');

    cleanupModeState(sessionId);
  });

  it('omits modeTransition when no previous mode exists', () => {
    const sessionId = `mode-no-transition-${Date.now()}`;

    const stateBlock = formatSessionState(sessionId, {
      plansFolderPath: '/tmp/plans',
    });

    expect(stateBlock).toContain('permissionMode: ask');
    expect(stateBlock).not.toContain('modeTransition:');
    expect(stateBlock).toContain('modeVersion: 0');
    expect(stateBlock).toContain('modeChangeSummary: Last mode change by');
    expect(stateBlock).not.toContain('modeChangeUserSignal:');

    cleanupModeState(sessionId);
  });

  it('renders the conversation folder with the plans, data, and project paths', () => {
    const sessionId = `mode-paths-${Date.now()}`;

    const stateBlock = formatSessionState(sessionId, {
      sessionFolderPath: '/tmp/sessions/s1',
      plansFolderPath: '/tmp/sessions/s1/plans',
      dataFolderPath: '/tmp/sessions/s1/data',
      projectFolderPath: '/tmp/projects/checkout',
    });

    expect(stateBlock).toContain('sessionFolderPath: /tmp/sessions/s1');
    expect(stateBlock).toContain('plansFolderPath: /tmp/sessions/s1/plans');
    expect(stateBlock).toContain('dataFolderPath: /tmp/sessions/s1/data');
    expect(stateBlock).toContain('projectFolderPath: /tmp/projects/checkout');

    cleanupModeState(sessionId);
  });

  it('does not emit a synthetic modeTransition on initial restore', () => {
    const sessionId = `mode-restore-${Date.now()}`;

    initializeModeState(sessionId, 'safe');

    const diagnostics = getPermissionModeDiagnostics(sessionId);
    expect(diagnostics.permissionMode).toBe('safe');
    expect(diagnostics.transitionDisplay).toBeUndefined();

    const stateBlock = formatSessionState(sessionId);
    expect(stateBlock).toContain('permissionMode: explore');
    expect(stateBlock).not.toContain('modeTransition:');
    expect(stateBlock).toContain('modeChangedBy: restore');
    expect(stateBlock).toContain('modeChangeSummary: Last mode change by restore');
    expect(stateBlock).not.toContain('modeChangeUserSignal:');

    cleanupModeState(sessionId);
  });

  it('restores modeTransition after rehydrating persisted previous mode', () => {
    const sessionId = `mode-rehydrate-${Date.now()}`;

    // Simulate restored current mode after app restart.
    setPermissionMode(sessionId, 'allow-all', { changedBy: 'restore' });
    hydratePreviousPermissionMode(sessionId, 'safe');

    const diagnostics = getPermissionModeDiagnostics(sessionId);
    expect(diagnostics.permissionMode).toBe('allow-all');
    expect(diagnostics.previousPermissionMode).toBe('safe');
    expect(diagnostics.transitionDisplay).toBe('Explore -> Execute');

    const stateBlock = formatSessionState(sessionId);
    expect(stateBlock).toContain('permissionMode: execute');
    expect(stateBlock).toContain('modeTransition: Explore -> Execute');
    expect(stateBlock).toContain('modeChangeSummary: Last mode change by restore');
    expect(stateBlock).not.toContain('modeChangeUserSignal:');

    cleanupModeState(sessionId);
  });

  it('emits modeChangeUserSignal once when consume option is enabled', () => {
    const sessionId = `mode-consume-once-${Date.now()}`;

    initializeModeState(sessionId, 'safe');
    setPermissionMode(sessionId, 'allow-all', {
      changedBy: 'user',
      changedAt: '2026-03-02T09:00:00.000Z',
    });

    const first = formatSessionState(sessionId, {
      consumeModeChangeUserSignal: true,
    });
    expect(first).toContain('modeChangeUserSignal: The user changed mode manually. Apply this mode immediately for this turn.');

    const second = formatSessionState(sessionId, {
      consumeModeChangeUserSignal: true,
    });
    expect(second).not.toContain('modeChangeUserSignal:');

    cleanupModeState(sessionId);
  });
});

describe('android phone session_state context', () => {
  it('names the bound phone and how to move it', () => {
    const sessionId = `android-bound-${Date.now()}`;
    setAndroidPhonePromptState(sessionId, { serial: 'R58M123', model: 'LYA-AL00' });

    const stateBlock = formatSessionState(sessionId);
    expect(stateBlock).toContain('androidPhone: R58M123 (LYA-AL00)');
    expect(stateBlock).toContain('androidPhoneNote:');
    expect(stateBlock).not.toContain('androidPhoneChanged:');
    expect(stateBlock).not.toContain('androidPhoneMissing:');

    clearAndroidPhonePromptState(sessionId);
  });

  it('lists the attached phones when the bound one is gone', () => {
    const sessionId = `android-missing-${Date.now()}`;
    setAndroidPhonePromptState(sessionId, {
      serial: 'OLD',
      missing: 'OLD',
      attached: [
        { serial: 'B1', model: 'Pixel' },
        { serial: 'B2', model: null },
      ],
    });

    const stateBlock = formatSessionState(sessionId);
    expect(stateBlock).toContain('androidPhone: none — the bound phone (OLD) is not attached.');
    expect(stateBlock).toContain('androidPhoneMissing: Attached now: B1 (Pixel), B2.');
    expect(stateBlock).toContain('"use <serial>"');
    expect(stateBlock).not.toContain('androidPhoneNote:');

    clearAndroidPhonePromptState(sessionId);
  });

  it('announces a turn-start switch once, then only names the new phone', () => {
    const sessionId = `android-changed-${Date.now()}`;
    setAndroidPhonePromptState(sessionId, { serial: 'NEW', changedFrom: 'OLD' });

    const first = formatSessionState(sessionId);
    expect(first).toContain(
      'androidPhoneChanged: the phone this conversation was bound to (OLD) is no longer attached, so this turn drives NEW.',
    );

    const second = formatSessionState(sessionId);
    expect(second).not.toContain('androidPhoneChanged:');
    expect(second).toContain('androidPhone: NEW');

    clearAndroidPhonePromptState(sessionId);
  });

  it('explains a phone that is attached but not authorized', () => {
    const sessionId = `android-problem-${Date.now()}`;
    setAndroidPhonePromptState(sessionId, { serial: 'PHONE', problem: 'unauthorized' });

    const stateBlock = formatSessionState(sessionId);
    expect(stateBlock).toContain('androidPhoneProblem: this phone is attached but unauthorized');
    expect(stateBlock).toContain('authorize USB debugging');
    expect(stateBlock).not.toContain('androidPhoneNote:');

    clearAndroidPhonePromptState(sessionId);
  });
});

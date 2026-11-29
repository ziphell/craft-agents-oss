/**
 * The gateway's bubble text follows the app's language.
 *
 * The words a person reads in Telegram/WeChat used to be written into the source, so a Chinese user
 * of an English build got Chinese bubbles and vice versa. They come from `uiLanguage` now — the same
 * setting the renderer restores on startup — which this pins in both directions.
 */

import { afterAll, describe, expect, it } from 'bun:test'
import { i18n } from '@craft-agent/shared/i18n'
import { t } from '../i18n'

afterAll(async () => {
  await i18n.changeLanguage('en')
})

describe('gateway i18n', () => {
  it('says the progress label in the app language', async () => {
    await i18n.changeLanguage('zh-Hans')
    expect(t('messaging.progress.thinking', '💭 Thinking…')).toBe('💭 正在处理…')

    await i18n.changeLanguage('en')
    expect(t('messaging.progress.thinking', '💭 Thinking…')).toBe('💭 Thinking…')
  })

  it('interpolates the step number in both languages', async () => {
    await i18n.changeLanguage('zh-Hans')
    expect(t('messaging.progress.toolStep', '🔧 Step {{step}}…', { step: 3 })).toBe(
      '🔧 正在执行第 3 步…',
    )

    await i18n.changeLanguage('en')
    expect(t('messaging.progress.toolStep', '🔧 Step {{step}}…', { step: 3 })).toBe('🔧 Step 3…')
  })

  it('falls back to the English text rather than a key when nothing is translated', () => {
    // A host that never loaded resources (or a key someone removed) must still say something a
    // person can read — never `messaging.progress.…` in a chat bubble.
    expect(t('messaging.progress.notAKey', 'plain text')).toBe('plain text')
  })
})

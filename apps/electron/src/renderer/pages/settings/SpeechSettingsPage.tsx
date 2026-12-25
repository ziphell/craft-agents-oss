/**
 * Speech settings: recognition and synthesis in one place.
 *
 * These two used to live at the bottom of the AI page, but they are workspace-wide media
 * settings rather than model connections. Keeping them together makes the two directions easy to
 * find: what turns a recording into words, and what turns a script into a voice.
 */

import { useTranslation } from 'react-i18next'
import { PanelHeader } from '@/components/app-shell/PanelHeader'
import { ScrollArea } from '@/components/ui/scroll-area'
import { HeaderMenu } from '@/components/ui/HeaderMenu'
import { routes } from '@/lib/navigate'
import type { DetailsPageMeta } from '@/lib/navigation-registry'
import { AsrSection } from '@/components/settings/AsrSection'
import { TtsSection } from '@/components/settings/TtsSection'
import { AudioSection } from '@/components/settings/AudioSection'

export const meta: DetailsPageMeta = {
  navigator: 'settings',
  slug: 'speech',
}

export default function SpeechSettingsPage() {
  const { t } = useTranslation()

  return (
    <div className="h-full flex flex-col">
      <PanelHeader
        title={t('settings.speech.title')}
        actions={<HeaderMenu route={routes.view.settings('speech')} />}
      />
      <div className="flex-1 min-h-0 mask-fade-y">
        <ScrollArea className="h-full">
          <div className="px-5 py-7 max-w-3xl mx-auto">
            <div className="space-y-8">
              <AsrSection />
              <TtsSection />
              <AudioSection />
            </div>
          </div>
        </ScrollArea>
      </div>
    </div>
  )
}

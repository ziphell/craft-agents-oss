/**
 * DesktopControlSettingsPage
 *
 * Whether this machine lets the agent read and operate its windows. Split out of the old
 * App → Tools → Device access section so the desktop switch has a menu of its own next to the
 * phone switch.
 */

import { useCallback, useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { PanelHeader } from '@/components/app-shell/PanelHeader'
import { ScrollArea } from '@/components/ui/scroll-area'
import { HeaderMenu } from '@/components/ui/HeaderMenu'
import { routes } from '@/lib/navigate'
import type { DetailsPageMeta } from '@/lib/navigation-registry'
import { SettingsSection, SettingsCard, SettingsToggle } from '@/components/settings'

export const meta: DetailsPageMeta = {
  navigator: 'settings',
  slug: 'desktop',
}

export default function DesktopControlSettingsPage() {
  const { t } = useTranslation()
  const [enabled, setEnabled] = useState(false)

  useEffect(() => {
    let cancelled = false
    void (async () => {
      try {
        const value = await window.electronAPI.getComputerUseEnabled()
        if (!cancelled) setEnabled(value)
      } catch (cause) {
        console.error('Failed to load desktop control setting:', cause)
      }
    })()
    return () => {
      cancelled = true
    }
  }, [])

  const handleChange = useCallback(async (next: boolean) => {
    // Main is told as part of this call: turning it off releases a held desktop now, and turning
    // it on makes the driver probe while still withholding every OS permission prompt until the
    // first real command.
    setEnabled(next)
    await window.electronAPI.setComputerUseEnabled(next)
  }, [])

  return (
    <div className="h-full flex flex-col">
      <PanelHeader
        title={t('settings.desktop.title', 'Desktop control')}
        actions={<HeaderMenu route={routes.view.settings('desktop')} />}
      />
      <div className="flex-1 min-h-0 mask-fade-y">
        <ScrollArea className="h-full">
          <div className="px-5 py-7 max-w-3xl mx-auto">
            <div className="space-y-8">
              <SettingsSection
                title={t('settings.desktop.title', 'Desktop control')}
                description={t('settings.desktop.description')}
              >
                <SettingsCard>
                  <SettingsToggle
                    label={t('settings.tools.desktopControl')}
                    description={t('settings.tools.desktopControlDesc')}
                    checked={enabled}
                    onCheckedChange={handleChange}
                  />
                </SettingsCard>
              </SettingsSection>
            </div>
          </div>
        </ScrollArea>
      </div>
    </div>
  )
}

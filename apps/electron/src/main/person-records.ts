/**
 * Where a person's recordings go: **one fixed folder**, not configurable.
 *
 * It is the app's own (`~/.craft-agent/records/`, or wherever `CRAFT_CONFIG_DIR` points), which is
 * what keeps a recording — and the clicks and typed values beside it — out of a folder people
 * pass files around in. The browser's toolbar says where its file went; a phone pane says the
 * same. One folder also keeps the film and its record together, so neither can be left behind by
 * the other.
 */

import { join } from 'node:path'
import { CONFIG_DIR } from '@craft-agent/shared/config'

export function getPersonRecordsDir(): string {
  return join(CONFIG_DIR, 'records')
}

/**
 * Identity of an attached-phone list, for change detection.
 *
 * adb's tracker re-sends the whole list on every change, and USB enumeration produces several in
 * a row (unauthorized → device). Comparing this signature is what turns those bursts into one
 * meaningful change; the pane then re-reads `status` once.
 */
export function deviceListSignature(
  devices: ReadonlyArray<{ serial: string; state: string }>,
): string {
  return devices
    .map((device) => `${device.serial}:${device.state}`)
    .sort()
    .join('|')
}

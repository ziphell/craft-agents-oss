/**
 * List font families installed on the machine running the renderer.
 *
 * Each OS has its own cheap listing: the Windows font registry, `fc-list` on Linux, and AppKit via
 * `osascript` on macOS. Failures come back as `available: false` with the reason, never as an empty
 * list that looks like "no fonts installed".
 */

import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import type { TimelineFontProbeResult } from './font-host.ts'

const run = promisify(execFile)

const parseWindowsRegistry = (output: string): string[] => {
  const names: string[] = []
  for (const line of output.split(/\r?\n/)) {
    if (!/\bREG_SZ\b/i.test(line)) continue
    const left = line.split(/\s{2,}REG_SZ/i)[0] ?? line
    const name = left
      .replace(/\s*\((TrueType|OpenType|All res|TrueType Collection|)\s*\)\s*$/i, '')
      .trim()
    if (!name) continue
    for (const part of name.split('&')) {
      const trimmed = part.trim()
      if (trimmed) names.push(trimmed)
    }
  }
  return names
}

const parseFcList = (output: string): string[] => {
  const names: string[] = []
  for (const line of output.split(/\r?\n/)) {
    for (const part of line.split(',')) {
      const trimmed = part.trim()
      if (trimmed && !names.includes(trimmed)) names.push(trimmed)
    }
  }
  return names
}

const parseMacFonts = (output: string): string[] => {
  const names = new Set<string>()
  for (const line of output.split(/\r?\n/)) {
    const trimmed = line.trim()
    if (trimmed) names.add(trimmed)
  }
  return [...names]
}

export async function listInstalledFontFamilies(): Promise<TimelineFontProbeResult> {
  try {
    if (process.platform === 'win32') {
      const families: string[] = []
      for (const root of [
        'HKLM\\SOFTWARE\\Microsoft\\Windows NT\\CurrentVersion\\Fonts',
        'HKCU\\Software\\Microsoft\\Windows NT\\CurrentVersion\\Fonts',
      ]) {
        try {
          const { stdout } = await run('reg', ['query', root], { windowsHide: true, maxBuffer: 8 * 1024 * 1024 })
          families.push(...parseWindowsRegistry(stdout))
        } catch {
          // The per-user hive may not exist; the machine hive is the important one.
        }
      }
      const unique = [...new Set(families)].sort((left, right) => left.localeCompare(right))
      if (unique.length === 0) {
        return { available: false, families: [], message: 'Windows 字体注册表没有返回任何字体。' }
      }
      return { available: true, families: unique }
    }
    if (process.platform === 'darwin') {
      const script =
        'ObjC.import("AppKit"); ObjC.unwrap($.NSFontManager.sharedFontManager.availableFontFamilies).map(function (name) { return ObjC.unwrap(name); }).join("\\n")'
      const { stdout } = await run('osascript', ['-l', 'JavaScript', '-e', script], { maxBuffer: 8 * 1024 * 1024 })
      return { available: true, families: parseMacFonts(stdout).sort((left, right) => left.localeCompare(right)) }
    }
    const { stdout } = await run('fc-list', [':', 'family'], { maxBuffer: 8 * 1024 * 1024 })
    const families = parseFcList(stdout).sort((left, right) => left.localeCompare(right))
    if (families.length === 0) {
      return { available: false, families: [], message: 'fc-list 没有返回任何已安装字体。' }
    }
    return { available: true, families }
  } catch (error) {
    return {
      available: false,
      families: [],
      message: `无法枚举本机字体：${error instanceof Error ? error.message : String(error)}`,
    }
  }
}

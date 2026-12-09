/**
 * Local paths the person chose to read or open after being told they sit outside the read
 * boundary or name a sensitive file.
 *
 * Kept in one module because more than one surface needs the answer: the preview hook, the
 * platform's read callbacks used by editors (a markdown pane loads its own document), the
 * overlay loaders, and the link menu's open actions. A set per surface would mean asking the
 * same question once per way of opening the same file.
 */
const confirmed = new Set<string>()

export function markPathConfirmed(path: string): void {
  confirmed.add(path)
}

export function isPathConfirmed(path: string): boolean {
  return confirmed.has(path)
}

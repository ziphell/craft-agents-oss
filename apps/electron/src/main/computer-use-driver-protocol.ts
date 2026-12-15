/**
 * Wire format between the main process and the desktop-driver utility process.
 *
 * The driver is kept out of the main process on Windows: its native calls can block while an RDP
 * session is disconnected, and a blocked call on the main thread freezes the whole app. The two
 * sides speak the same small request/response protocol the driver itself exposes.
 *
 * `BigInt` is not guaranteed to survive every Electron message port, and the driver's own records
 * carry it (`windowId`, `elementCount`), so the encoder tags it explicitly.
 */

const BIGINT_TAG = '$cuaBigInt'

export interface DriverRequest {
  id: number
  method: string
  args: unknown[]
}

export type DriverResponse =
  | { id: number; ok: true; value: unknown }
  | { id: number; ok: false; error: string }

export function encodeValue(value: unknown): unknown {
  if (typeof value === 'bigint') return { [BIGINT_TAG]: value.toString() }
  if (Array.isArray(value)) return value.map(encodeValue)
  if (value && typeof value === 'object') {
    const proto = Object.getPrototypeOf(value)
    // Plain records only: leave anything with its own prototype (Buffer, Date, …) for the
    // structured clone to carry as-is.
    if (proto !== Object.prototype && proto !== null) return value
    const out: Record<string, unknown> = {}
    for (const [key, entry] of Object.entries(value as Record<string, unknown>)) {
      out[key] = encodeValue(entry)
    }
    return out
  }
  return value
}

export function decodeValue(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(decodeValue)
  if (value && typeof value === 'object') {
    const proto = Object.getPrototypeOf(value)
    if (proto !== Object.prototype && proto !== null) return value
    const record = value as Record<string, unknown>
    const keys = Object.keys(record)
    if (keys.length === 1 && keys[0] === BIGINT_TAG && typeof record[BIGINT_TAG] === 'string') {
      return BigInt(record[BIGINT_TAG] as string)
    }
    const out: Record<string, unknown> = {}
    for (const key of keys) out[key] = decodeValue(record[key])
    return out
  }
  return value
}

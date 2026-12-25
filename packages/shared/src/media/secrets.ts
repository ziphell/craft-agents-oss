/**
 * Speech recognition's cloud key lives in the credential store, under its provider id.
 */

import { getCredentialManager } from '../credentials/index.ts'
import type { CredentialId } from '../credentials/types.ts'
import type { AsrCloudProvider } from './asr-config.ts'
import type { OmniProvider } from './omni-config.ts'

function asrSecretId(provider: string): CredentialId {
  return { type: 'asr_api_key', name: provider }
}

export async function readAsrCloudSecret(provider: AsrCloudProvider): Promise<string | null> {
  try {
    const stored = await getCredentialManager().get(asrSecretId(provider))
    const value = stored?.value?.trim()
    return value ? value : null
  } catch {
    // An unreadable store is the same as no key: the request says what is missing.
    return null
  }
}

export async function writeAsrCloudSecret(provider: AsrCloudProvider, apiKey: string): Promise<void> {
  await getCredentialManager().set(asrSecretId(provider), { value: apiKey.trim() })
}

export async function clearAsrCloudSecret(provider: AsrCloudProvider): Promise<boolean> {
  try {
    return await getCredentialManager().delete(asrSecretId(provider))
  } catch {
    return false
  }
}

function omniSecretId(provider: string): CredentialId {
  return { type: 'omni_api_key', name: provider }
}

export async function readOmniSecret(provider: OmniProvider): Promise<string | null> {
  try {
    const stored = await getCredentialManager().get(omniSecretId(provider))
    const value = stored?.value?.trim()
    return value ? value : null
  } catch {
    // An unreadable store is the same as no key: the request says what is missing.
    return null
  }
}

export async function writeOmniSecret(provider: OmniProvider, apiKey: string): Promise<void> {
  await getCredentialManager().set(omniSecretId(provider), { value: apiKey.trim() })
}

export async function clearOmniSecret(provider: OmniProvider): Promise<boolean> {
  try {
    return await getCredentialManager().delete(omniSecretId(provider))
  } catch {
    return false
  }
}

function ttsSecretId(provider: string): CredentialId {
  return { type: 'tts_api_key', name: provider }
}

export async function readTtsSecret(provider: string): Promise<string | null> {
  try {
    const stored = await getCredentialManager().get(ttsSecretId(provider))
    const value = stored?.value?.trim()
    return value ? value : null
  } catch {
    // An unreadable store is the same as no key: the request says what is missing.
    return null
  }
}

export async function writeTtsSecret(provider: string, apiKey: string): Promise<void> {
  await getCredentialManager().set(ttsSecretId(provider), { value: apiKey.trim() })
}

export async function clearTtsSecret(provider: string): Promise<boolean> {
  try {
    return await getCredentialManager().delete(ttsSecretId(provider))
  } catch {
    return false
  }
}

function audioSecretId(provider: string): CredentialId {
  return { type: 'audio_api_key', name: provider }
}

export async function readAudioSecret(provider: string): Promise<string | null> {
  try {
    const stored = await getCredentialManager().get(audioSecretId(provider))
    const value = stored?.value?.trim()
    return value ? value : null
  } catch {
    // An unreadable store is the same as no key: the request says what is missing.
    return null
  }
}

export async function writeAudioSecret(provider: string, apiKey: string): Promise<void> {
  await getCredentialManager().set(audioSecretId(provider), { value: apiKey.trim() })
}

export async function clearAudioSecret(provider: string): Promise<boolean> {
  try {
    return await getCredentialManager().delete(audioSecretId(provider))
  } catch {
    return false
  }
}



import * as Linking from 'expo-linking'
import { createUrlDeduplicator } from '@/features/auth/deep-link'

function normalizeRoute(host: string, path: string): string {
  const cleanHost = host.replace(/^\/+|\/+$/g, '')
  const cleanPath = path.replace(/^\/+|\/+$/g, '')
  if (cleanHost && cleanPath) return `${cleanHost}/${cleanPath}`
  return cleanPath || cleanHost
}

function collectVnpayEntries(entries: Iterable<[string, string]>): Record<string, string> {
  const result: Record<string, string> = {}
  for (const [key, value] of entries) {
    if (key.startsWith('vnp_') && typeof value === 'string' && value.length > 0) {
      result[key] = value
    }
  }
  return result
}

/**
 * Extracts `vnp_*` callback parameters from `memora://billing/return?...`
 * or `https://.../billing/return?...`. Never logs the URL or signature.
 */
export function parseBillingReturnParams(
  url: string | null | undefined,
): Record<string, string> | null {
  if (!url || typeof url !== 'string') return null

  try {
    const parsed = new URL(url)
    const route = normalizeRoute(parsed.hostname, parsed.pathname)
    if (route !== 'billing/return' && !route.endsWith('/billing/return')) {
      return null
    }
    return collectVnpayEntries(parsed.searchParams.entries())
  } catch {
    try {
      const parsed = Linking.parse(url)
      const route = normalizeRoute(parsed.hostname ?? '', parsed.path ?? '')
      if (route !== 'billing/return' && !route.endsWith('/billing/return')) {
        return null
      }
      const entries: [string, string][] = []
      if (parsed.queryParams) {
        for (const [key, rawVal] of Object.entries(parsed.queryParams)) {
          const val = Array.isArray(rawVal) ? rawVal[0] : rawVal
          if (typeof val === 'string') {
            entries.push([key, val])
          }
        }
      }
      return collectVnpayEntries(entries)
    } catch {
      return null
    }
  }
}

export function extractVnpayParamsFromSearchParams(
  searchParams: Record<string, string | string[] | undefined>,
): Record<string, string> {
  const entries: [string, string][] = []
  for (const [key, rawVal] of Object.entries(searchParams)) {
    const val = Array.isArray(rawVal) ? rawVal[0] : rawVal
    if (typeof val === 'string') {
      entries.push([key, val])
    }
  }
  return collectVnpayEntries(entries)
}

export function hasRequiredVnpayParams(params: Record<string, string>): boolean {
  return (
    typeof params.vnp_TxnRef === 'string' &&
    params.vnp_TxnRef.trim().length > 0 &&
    typeof params.vnp_SecureHash === 'string' &&
    params.vnp_SecureHash.trim().length > 0
  )
}

export function buildBillingCallbackKey(params: Record<string, string>): string {
  return Object.keys(params)
    .sort()
    .map((key) => `${key}=${params[key]}`)
    .join('&')
}

export { createUrlDeduplicator }

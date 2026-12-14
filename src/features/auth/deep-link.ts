import * as Linking from 'expo-linking'

function extractFromUrl(rawUrl: string): { route: string; token: string | null } | null {
  try {
    const parsed = new URL(rawUrl)
    const host = parsed.hostname.replace(/^\/+|\/+$/g, '')
    const path = parsed.pathname.replace(/^\/+|\/+$/g, '')
    const route = path || host
    const token = parsed.searchParams.get('token')?.trim() ?? null
    return { route, token: token && token.length > 0 ? token : null }
  } catch {
    try {
      const parsed = Linking.parse(rawUrl)
      const path = (parsed.path ?? '').replace(/^\/+|\/+$/g, '')
      const host = (parsed.hostname ?? '').replace(/^\/+|\/+$/g, '')
      const route = path || host
      const rawToken = parsed.queryParams?.token
      const tokenStr = Array.isArray(rawToken) ? rawToken[0] : rawToken
      const token = typeof tokenStr === 'string' ? tokenStr.trim() : null
      return { route, token: token && token.length > 0 ? token : null }
    } catch {
      return null
    }
  }
}

export function parseTokenFromDeepLink(
  url: string | null | undefined,
  targetRoute: 'verify-email' | 'reset-password',
): string | null {
  if (!url || typeof url !== 'string') return null

  const extracted = extractFromUrl(url)
  if (!extracted) return null

  const matches =
    extracted.route === targetRoute || extracted.route.endsWith(`/${targetRoute}`)
  if (!matches) return null

  return extracted.token
}

/**
 * Extracts verification token from `memora://verify-email?token=...` or `https://.../verify-email?token=...`.
 * Never logs the URL or token.
 */
export function parseVerifyEmailToken(url: string | null | undefined): string | null {
  return parseTokenFromDeepLink(url, 'verify-email')
}

/**
 * Extracts password reset token from `memora://reset-password?token=...` or `https://.../reset-password?token=...`.
 * Never logs the URL or token.
 */
export function parseResetPasswordToken(url: string | null | undefined): string | null {
  return parseTokenFromDeepLink(url, 'reset-password')
}

/**
 * Prevents processing the same deep link URL or token more than once
 * across Cold Start (`getInitialURL`), Warm Start (`addEventListener`), and React re-renders.
 */
export function createUrlDeduplicator() {
  const seen = new Set<string>()
  return {
    markIfNew(key: string): boolean {
      if (seen.has(key)) return false
      seen.add(key)
      return true
    },
  }
}

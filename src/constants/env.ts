import Constants from 'expo-constants'
import { z } from 'zod'

export type AppEnvironment = 'development' | 'production'

export type AppEnvConfig = {
  appEnv: AppEnvironment
  apiUrl: string
  webAppUrl: string
  googleWebClientId: string
}

export const envSchema = z
  .object({
    appEnv: z.enum(['development', 'production']),
    apiUrl: z.string().trim(),
    webAppUrl: z.string().trim(),
    googleWebClientId: z.string().trim().default(''),
  })
  .superRefine((val, ctx) => {
    if (val.appEnv === 'production' && val.apiUrl.length === 0) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['apiUrl'],
        message: 'EXPO_PUBLIC_API_URL is required in production',
      })
      return
    }

    if (val.apiUrl.length > 0) {
      try {
        const parsed = new URL(val.apiUrl)
        if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ['apiUrl'],
            message: 'EXPO_PUBLIC_API_URL must use http or https protocol',
          })
        }
        if (
          val.appEnv === 'production' &&
          (parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1')
        ) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ['apiUrl'],
            message: 'Production API URL cannot use localhost or 127.0.0.1',
          })
        } else if (val.appEnv === 'production' && parsed.protocol !== 'https:') {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ['apiUrl'],
            message: 'Production API URL must use https protocol',
          })
        }
      } catch {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['apiUrl'],
          message: 'EXPO_PUBLIC_API_URL must be a valid URL',
        })
      }
    }
  })

export function parseEnvConfig(input: {
  appEnv?: string
  apiUrl?: string
  webAppUrl?: string
  googleWebClientId?: string
}): AppEnvConfig {
  const normalized = {
    appEnv: input.appEnv === 'production' ? ('production' as const) : ('development' as const),
    apiUrl: (input.apiUrl ?? '').trim().replace(/\/+$/, ''),
    webAppUrl: (input.webAppUrl ?? '').trim().replace(/\/+$/, ''),
    googleWebClientId: (input.googleWebClientId ?? '').trim(),
  }
  return envSchema.parse(normalized)
}

const extra = (Constants.expoConfig?.extra ?? {}) as Record<string, unknown>

export const ENV: AppEnvConfig = parseEnvConfig({
  appEnv:
    process.env.EXPO_PUBLIC_APP_ENV ??
    (typeof extra.appEnv === 'string' ? extra.appEnv : 'development'),
  apiUrl:
    process.env.EXPO_PUBLIC_API_URL ??
    (typeof extra.apiUrl === 'string' ? extra.apiUrl : ''),
  webAppUrl:
    process.env.EXPO_PUBLIC_WEB_APP_URL ??
    (typeof extra.webAppUrl === 'string' ? extra.webAppUrl : ''),
  googleWebClientId:
    process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID ??
    (typeof extra.googleWebClientId === 'string' ? extra.googleWebClientId : ''),
})

export function requireApiUrl(config: AppEnvConfig = ENV): string {
  if (!config.apiUrl) {
    throw new Error('EXPO_PUBLIC_API_URL is not configured')
  }
  return config.apiUrl
}

export const APP_INFO = {
  name: Constants.expoConfig?.name ?? 'MEMORA',
  version: Constants.expoConfig?.version ?? '1.0.0',
  androidPackage: Constants.expoConfig?.android?.package ?? 'com.memora.app',
  isApiConfigured: ENV.apiUrl.length > 0,
} as const

export const SECURE_STORAGE_KEYS = {
  ACCESS_TOKEN: 'memora_access_token',
  REFRESH_TOKEN: 'memora_refresh_token',
} as const

export type SecureStorageKey = (typeof SECURE_STORAGE_KEYS)[keyof typeof SECURE_STORAGE_KEYS]

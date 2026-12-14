jest.mock('expo-constants', () => ({
  __esModule: true,
  default: { expoConfig: { extra: {} } },
}))

import { parseEnvConfig, requireApiUrl } from '@/constants/env'

describe('Environment Configuration Validation', () => {
  it('accepts valid development config with empty or localhost URL', () => {
    const emptyDev = parseEnvConfig({ appEnv: 'development', apiUrl: '' })
    expect(emptyDev.appEnv).toBe('development')
    expect(emptyDev.apiUrl).toBe('')

    const localDev = parseEnvConfig({
      appEnv: 'development',
      apiUrl: 'http://localhost:8787/',
    })
    expect(localDev.apiUrl).toBe('http://localhost:8787')
  })

  it('rejects invalid URLs', () => {
    expect(() =>
      parseEnvConfig({ appEnv: 'development', apiUrl: 'not-a-valid-url' }),
    ).toThrow()
  })

  it('rejects missing API URL or localhost in production', () => {
    expect(() => parseEnvConfig({ appEnv: 'production', apiUrl: '' })).toThrow(
      'EXPO_PUBLIC_API_URL is required in production',
    )
    expect(() =>
      parseEnvConfig({ appEnv: 'production', apiUrl: 'http://localhost:8787' }),
    ).toThrow('Production API URL cannot use localhost or 127.0.0.1')
    expect(() =>
      parseEnvConfig({ appEnv: 'production', apiUrl: 'http://127.0.0.1:8787' }),
    ).toThrow('Production API URL cannot use localhost or 127.0.0.1')
  })

  it('accepts valid HTTPS URL in production', () => {
    const prod = parseEnvConfig({
      appEnv: 'production',
      apiUrl: 'https://api.example.com/',
    })
    expect(prod.appEnv).toBe('production')
    expect(prod.apiUrl).toBe('https://api.example.com')
    expect(requireApiUrl(prod)).toBe('https://api.example.com')
  })

  it('throws from requireApiUrl when apiUrl is empty', () => {
    const dev = parseEnvConfig({ appEnv: 'development', apiUrl: '' })
    expect(() => requireApiUrl(dev)).toThrow('EXPO_PUBLIC_API_URL is not configured')
  })
})

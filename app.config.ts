import type { ConfigContext, ExpoConfig } from 'expo/config'
import { withAndroidManifest } from 'expo/config-plugins'
import { withMemoraDebugSigning } from './plugins/withMemoraDebugSigning'
import { withMemoraReleaseSigning } from './plugins/withMemoraReleaseSigning'
import { withWindowsCmakePathFix } from './plugins/withWindowsCmakePathFix'

function withDevCleartextTraffic(config: ExpoConfig, isDev: boolean): ExpoConfig {
  return withAndroidManifest(config, (modConfig) => {
    const manifest = modConfig.modResults.manifest
    const application = manifest.application?.[0]

    if (application?.$) {
      if (isDev) {
        application.$['android:usesCleartextTraffic'] = 'true'
      } else {
        delete application.$['android:usesCleartextTraffic']
      }
    }

    if (!isDev && Array.isArray(manifest['uses-permission'])) {
      manifest['uses-permission'] = manifest['uses-permission'].filter(
        (perm) => perm?.$?.['android:name'] !== 'android.permission.SYSTEM_ALERT_WINDOW',
      )
    }

    return modConfig
  })
}

export default ({ config }: ConfigContext): ExpoConfig => {
  const appEnv = process.env.EXPO_PUBLIC_APP_ENV === 'production' ? 'production' : 'development'

  const baseConfig: ExpoConfig = {
    ...config,
    name: 'MEMORA',
    slug: 'memora',
    scheme: 'memora',
    version: '1.0.0',
    orientation: 'portrait',
    userInterfaceStyle: 'automatic',
    icon: './assets/images/icon.png',
    android: {
      package: 'com.memora.app',
      versionCode: 1,
      adaptiveIcon: {
        foregroundImage: './assets/images/adaptive-icon.png',
        backgroundColor: '#FFFFFF',
      },
    },
    plugins: [
      'expo-router',
      'expo-dev-client',
      'expo-secure-store',
      [
        'expo-splash-screen',
        {
          image: './assets/images/splash-icon.png',
          imageWidth: 200,
          resizeMode: 'contain',
          backgroundColor: '#FFFFFF',
          dark: {
            image: './assets/images/splash-icon.png',
            backgroundColor: '#0F172A',
          },
        },
      ],
    ],
    experiments: {
      typedRoutes: true,
    },
    extra: {
      appEnv,
      apiUrl: process.env.EXPO_PUBLIC_API_URL ?? '',
      webAppUrl: process.env.EXPO_PUBLIC_WEB_APP_URL ?? '',
      googleWebClientId: process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID ?? '',
    },
  }

  return withMemoraDebugSigning(
    withMemoraReleaseSigning(
      withWindowsCmakePathFix(withDevCleartextTraffic(baseConfig, appEnv === 'development')),
    ),
  )
}

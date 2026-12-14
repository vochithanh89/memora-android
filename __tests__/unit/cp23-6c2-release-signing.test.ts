// eslint-disable-next-line @typescript-eslint/no-require-imports
const { applyMemoraDebugSigning } = require('../../plugins/withMemoraDebugSigning')
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { applyMemoraReleaseSigning } = require('../../plugins/withMemoraReleaseSigning')

const BASE_BUILD_GRADLE = `android {
    defaultConfig {
        applicationId 'com.memora.app'
        versionCode 1
        versionName "1.0.0"
    }
    signingConfigs {
        debug {
            storeFile file('debug.keystore')
            storePassword 'android'
            keyAlias 'androiddebugkey'
            keyPassword 'android'
        }
    }
    buildTypes {
        debug {
            signingConfig signingConfigs.debug
        }
        release {
            signingConfig signingConfigs.debug
            minifyEnabled enableMinifyInReleaseBuilds
        }
    }
}
`

describe('CP23.6C-2 – Android Release Signing Plugin', () => {
  it('1. keeps debug using memoraDebug and configures release using memoraRelease without debug fallback', () => {
    const withDebug = applyMemoraDebugSigning(BASE_BUILD_GRADLE)
    const withBoth = applyMemoraReleaseSigning(withDebug)

    expect(withBoth).toContain(
      'signingConfig hasMemoraDebugSigning ? signingConfigs.memoraDebug : signingConfigs.debug',
    )
    expect(withBoth).toContain(
      'signingConfig hasMemoraReleaseSigning ? signingConfigs.memoraRelease : null',
    )
    expect(withBoth).not.toMatch(/release\s*\{[\s\S]*signingConfig signingConfigs\.debug/)
  })

  it('2. reads release credentials from Gradle properties or env vars with PKCS12 storeType and no hardcoded passwords', () => {
    const withBoth = applyMemoraReleaseSigning(applyMemoraDebugSigning(BASE_BUILD_GRADLE))

    expect(withBoth).toContain("findProperty('MEMORA_RELEASE_STORE_FILE')")
    expect(withBoth).toContain("System.getenv('MEMORA_RELEASE_STORE_FILE')")
    expect(withBoth).toContain("findProperty('MEMORA_RELEASE_STORE_PASSWORD')")
    expect(withBoth).toContain("System.getenv('MEMORA_RELEASE_STORE_PASSWORD')")
    expect(withBoth).toContain("findProperty('MEMORA_RELEASE_KEY_ALIAS')")
    expect(withBoth).toContain("System.getenv('MEMORA_RELEASE_KEY_ALIAS')")
    expect(withBoth).toContain("findProperty('MEMORA_RELEASE_KEY_PASSWORD')")
    expect(withBoth).toContain("System.getenv('MEMORA_RELEASE_KEY_PASSWORD')")
    expect(withBoth).toContain("storeType 'PKCS12'")
    expect(withBoth).not.toContain('memora-release.keystore')
  })

  it('3. guards release tasks when credentials are missing without breaking debug tasks', () => {
    const withBoth = applyMemoraReleaseSigning(applyMemoraDebugSigning(BASE_BUILD_GRADLE))

    expect(withBoth).toContain('gradle.taskGraph.whenReady')
    expect(withBoth).toContain("task.name.contains('Release')")
    expect(withBoth).toContain('if (needsReleaseSigning && !hasMemoraReleaseSigning)')
    expect(withBoth).toContain('throw new GradleException(')
  })

  it('4. is idempotent when applied multiple times', () => {
    const once = applyMemoraReleaseSigning(applyMemoraDebugSigning(BASE_BUILD_GRADLE))
    const twice = applyMemoraReleaseSigning(once)

    expect(twice).toBe(once)
  })
})

// eslint-disable-next-line @typescript-eslint/no-require-imports
const {
  applyWindowsCmakeGradleFix,
  applyWindowsCmakeRootGradleFix,
} = require('../../plugins/withWindowsCmakePathFix')

const BASE_APP_BUILD_GRADLE = `android {
    defaultConfig {
        buildConfigField "String", "REACT_NATIVE_RELEASE_LEVEL", "\\"\${findProperty('reactNativeReleaseLevel') ?: 'stable'}\\""
    }
    signingConfigs {
        debug {
            storeFile file('debug.keystore')
        }
    }
}
`

const BASE_ROOT_BUILD_GRADLE = `allprojects {
  repositories {
    google()
  }
}

apply plugin: "expo-root-project"
apply plugin: "com.facebook.react.rootproject"
`

describe('CP23.6D-3.1 – Windows CMake Path Fix Plugin', () => {
  it('1. keeps :app buildStagingDirectory and CMAKE_OBJECT_PATH_MAX=230 guarded for Windows only', () => {
    const updatedApp = applyWindowsCmakeGradleFix(BASE_APP_BUILD_GRADLE)

    expect(updatedApp).toContain("System.getProperty('os.name').toLowerCase().contains('windows')")
    expect(updatedApp).toContain('buildStagingDirectory = file("D:/cxx")')
    expect(updatedApp).toContain('arguments "-DCMAKE_OBJECT_PATH_MAX=230"')
    expect(updatedApp).toContain("storeFile file('debug.keystore')")
  })

  it('2. configures per-subproject unique staging directories for CMake Android libraries on Windows', () => {
    const updatedRoot = applyWindowsCmakeRootGradleFix(BASE_ROOT_BUILD_GRADLE)

    expect(updatedRoot).toContain("System.getProperty('os.name').toLowerCase().contains('windows')")
    expect(updatedRoot).toContain('subprojects { subproject ->')
    expect(updatedRoot).toContain("subproject.plugins.hasPlugin('com.android.library')")
    expect(updatedRoot).toContain('if (cmakeExt?.path != null)')
    expect(updatedRoot).toContain(
      "def safeProjectId = subproject.path.replaceFirst(/^:/, '').replaceAll(/[^A-Za-z0-9._-]/, '_')",
    )
    expect(updatedRoot).toContain('new File("D:/cxx/${safeProjectId}")')
  })

  it('3. appends CMAKE_OBJECT_PATH_MAX without overwriting existing CMake arguments', () => {
    const updatedRoot = applyWindowsCmakeRootGradleFix(BASE_ROOT_BUILD_GRADLE)

    expect(updatedRoot).toContain('defaultCmake.arguments("-DCMAKE_OBJECT_PATH_MAX=230")')
    expect(updatedRoot).not.toContain('arguments = [')
  })

  it('4. is idempotent when applied multiple times to app and root build.gradle', () => {
    const appOnce = applyWindowsCmakeGradleFix(BASE_APP_BUILD_GRADLE)
    const appTwice = applyWindowsCmakeGradleFix(appOnce)
    expect(appTwice).toBe(appOnce)

    const rootOnce = applyWindowsCmakeRootGradleFix(BASE_ROOT_BUILD_GRADLE)
    const rootTwice = applyWindowsCmakeRootGradleFix(rootOnce)
    expect(rootTwice).toBe(rootOnce)
  })
})

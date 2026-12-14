const { withAppBuildGradle } = require('expo/config-plugins')

const CMAKE_ARG_MARKER = 'CMAKE_OBJECT_PATH_MAX'
const STAGING_DIR_MARKER = 'buildStagingDirectory'

function applyWindowsCmakeGradleFix(contents) {
  let updated = contents

  if (!updated.includes(CMAKE_ARG_MARKER)) {
    const defaultConfigTarget =
      'buildConfigField "String", "REACT_NATIVE_RELEASE_LEVEL", "\\"${findProperty(\'reactNativeReleaseLevel\') ?: \'stable\'}\\""'
    if (updated.includes(defaultConfigTarget)) {
      updated = updated.replace(
        defaultConfigTarget,
        `${defaultConfigTarget}
        externalNativeBuild {
            cmake {
                arguments "-DCMAKE_OBJECT_PATH_MAX=230"
            }
        }`,
      )
    }
  }

  if (!updated.includes(STAGING_DIR_MARKER)) {
    const signingTarget = '    signingConfigs {'
    if (updated.includes(signingTarget)) {
      updated = updated.replace(
        signingTarget,
        `    if (System.getProperty('os.name').toLowerCase().contains('windows')) {
        externalNativeBuild {
            cmake {
                buildStagingDirectory = file("D:/cxx")
            }
        }
    }
${signingTarget}`,
      )
    }
  }

  return updated
}

/**
 * Keeps CMake/Ninja object paths under Windows 260-char MAX_PATH across `expo prebuild`.
 */
function withWindowsCmakePathFix(config) {
  return withAppBuildGradle(config, (modConfig) => {
    modConfig.modResults.contents = applyWindowsCmakeGradleFix(modConfig.modResults.contents)
    return modConfig
  })
}

module.exports = { withWindowsCmakePathFix, applyWindowsCmakeGradleFix }

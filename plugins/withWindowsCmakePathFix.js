const { withAppBuildGradle, withProjectBuildGradle } = require('expo/config-plugins')

const CMAKE_ARG_MARKER = 'CMAKE_OBJECT_PATH_MAX'
const STAGING_DIR_MARKER = 'buildStagingDirectory'
const SUBPROJECTS_CMAKE_MARKER = 'MEMORA_WINDOWS_CMAKE_SUBPROJECTS_FIX'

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

function applyWindowsCmakeRootGradleFix(contents) {
  if (contents.includes(SUBPROJECTS_CMAKE_MARKER)) {
    return contents
  }

  const eol = contents.includes('\r\n') ? '\r\n' : '\n'
  const block = [
    '',
    `// ${SUBPROJECTS_CMAKE_MARKER}: Keep CMake/Ninja staging paths under Windows 260-char MAX_PATH for native subprojects.`,
    "if (System.getProperty('os.name').toLowerCase().contains('windows')) {",
    '    def configureMemoraSubprojectCmake = { Project subproject ->',
    "        if (subproject.plugins.hasPlugin('com.android.library')) {",
    "            def androidExt = subproject.extensions.findByName('android')",
    '            def cmakeExt = androidExt?.externalNativeBuild?.cmake',
    '            if (cmakeExt?.path != null) {',
    "                def safeProjectId = subproject.path.replaceFirst(/^:/, '').replaceAll(/[^A-Za-z0-9._-]/, '_')",
    '                cmakeExt.buildStagingDirectory = new File("D:/cxx/${safeProjectId}")',
    '                def defaultCmake = androidExt.defaultConfig?.externalNativeBuild?.cmake',
    '                if (defaultCmake != null) {',
    '                    defaultCmake.arguments("-DCMAKE_OBJECT_PATH_MAX=230")',
    '                }',
    '            }',
    '        }',
    '    }',
    '    subprojects { subproject ->',
    '        if (subproject.state.executed) {',
    '            configureMemoraSubprojectCmake(subproject)',
    '        } else {',
    '            subproject.afterEvaluate {',
    '                configureMemoraSubprojectCmake(subproject)',
    '            }',
    '        }',
    '    }',
    '}',
  ].join(eol)

  return `${contents.trimEnd()}${eol}${block}${eol}`
}

/**
 * Keeps CMake/Ninja object paths under Windows 260-char MAX_PATH across `expo prebuild`
 * for both `:app` and native Android library subprojects.
 */
function withWindowsCmakePathFix(config) {
  const withAppFix = withAppBuildGradle(config, (modConfig) => {
    modConfig.modResults.contents = applyWindowsCmakeGradleFix(modConfig.modResults.contents)
    return modConfig
  })

  return withProjectBuildGradle(withAppFix, (modConfig) => {
    modConfig.modResults.contents = applyWindowsCmakeRootGradleFix(modConfig.modResults.contents)
    return modConfig
  })
}

module.exports = {
  withWindowsCmakePathFix,
  applyWindowsCmakeGradleFix,
  applyWindowsCmakeRootGradleFix,
}

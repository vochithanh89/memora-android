const { withAppBuildGradle } = require('expo/config-plugins')

const MEMORA_DEBUG_MARKER = 'MEMORA_DEBUG_STORE_FILE'

function applyMemoraDebugSigning(contents) {
  if (contents.includes(MEMORA_DEBUG_MARKER)) {
    return contents
  }

  const eol = contents.includes('\r\n') ? '\r\n' : '\n'
  let updated = contents

  const signingConfigsPattern =
    /    signingConfigs \{\r?\n        debug \{\r?\n            storeFile file\('debug\.keystore'\)\r?\n            storePassword 'android'\r?\n            keyAlias 'androiddebugkey'\r?\n            keyPassword 'android'\r?\n        \}\r?\n    \}/

  if (!signingConfigsPattern.test(updated)) {
    throw new Error('Could not find default signingConfigs.debug block in android/app/build.gradle')
  }

  const signingConfigsReplacement = [
    "    def memoraDebugStoreFile = findProperty('MEMORA_DEBUG_STORE_FILE')?.toString()?.trim()",
    "    def memoraDebugStorePassword = findProperty('MEMORA_DEBUG_STORE_PASSWORD')?.toString()",
    "    def memoraDebugKeyAlias = findProperty('MEMORA_DEBUG_KEY_ALIAS')?.toString()?.trim()",
    "    def memoraDebugKeyPassword = findProperty('MEMORA_DEBUG_KEY_PASSWORD')?.toString()",
    '    def hasMemoraDebugSigning = (',
    '        memoraDebugStoreFile &&',
    '        memoraDebugStorePassword &&',
    '        memoraDebugKeyAlias &&',
    '        memoraDebugKeyPassword',
    '    ) as boolean',
    '',
    '    signingConfigs {',
    '        debug {',
    "            storeFile file('debug.keystore')",
    "            storePassword 'android'",
    "            keyAlias 'androiddebugkey'",
    "            keyPassword 'android'",
    '        }',
    '        if (hasMemoraDebugSigning) {',
    '            memoraDebug {',
    '                storeFile file(memoraDebugStoreFile)',
    '                storePassword memoraDebugStorePassword',
    '                keyAlias memoraDebugKeyAlias',
    '                keyPassword memoraDebugKeyPassword',
    '            }',
    '        }',
    '    }',
  ].join(eol)

  updated = updated.replace(signingConfigsPattern, signingConfigsReplacement)

  const debugBuildTypePattern =
    /        debug \{\r?\n            signingConfig signingConfigs\.debug\r?\n        \}/

  if (!debugBuildTypePattern.test(updated)) {
    throw new Error('Could not find default buildTypes.debug block in android/app/build.gradle')
  }

  const debugBuildTypeReplacement = [
    '        debug {',
    '            signingConfig hasMemoraDebugSigning ? signingConfigs.memoraDebug : signingConfigs.debug',
    '        }',
  ].join(eol)

  updated = updated.replace(debugBuildTypePattern, debugBuildTypeReplacement)

  return updated
}

/**
 * Configures an optional local debug keystore via user-level Gradle properties
 * without modifying release signing or storing secrets in the repository.
 */
function withMemoraDebugSigning(config) {
  return withAppBuildGradle(config, (modConfig) => {
    modConfig.modResults.contents = applyMemoraDebugSigning(modConfig.modResults.contents)
    return modConfig
  })
}

module.exports = { withMemoraDebugSigning, applyMemoraDebugSigning }

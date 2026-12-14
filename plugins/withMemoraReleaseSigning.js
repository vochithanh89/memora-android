const { withAppBuildGradle } = require('expo/config-plugins')

const MEMORA_RELEASE_MARKER = 'MEMORA_RELEASE_STORE_FILE'

function applyMemoraReleaseSigning(contents) {
  if (contents.includes(MEMORA_RELEASE_MARKER)) {
    return contents
  }

  const eol = contents.includes('\r\n') ? '\r\n' : '\n'
  let updated = contents

  const signingConfigsHeaderPattern = /    signingConfigs \{/
  if (!signingConfigsHeaderPattern.test(updated)) {
    throw new Error('Could not find signingConfigs block in android/app/build.gradle')
  }

  const releaseVarsBlock = [
    "    def memoraReleaseStoreFile = (findProperty('MEMORA_RELEASE_STORE_FILE')?.toString() ?: System.getenv('MEMORA_RELEASE_STORE_FILE') ?: '').trim()",
    "    def memoraReleaseStorePassword = findProperty('MEMORA_RELEASE_STORE_PASSWORD')?.toString() ?: System.getenv('MEMORA_RELEASE_STORE_PASSWORD') ?: ''",
    "    def memoraReleaseKeyAlias = (findProperty('MEMORA_RELEASE_KEY_ALIAS')?.toString() ?: System.getenv('MEMORA_RELEASE_KEY_ALIAS') ?: '').trim()",
    "    def memoraReleaseKeyPassword = findProperty('MEMORA_RELEASE_KEY_PASSWORD')?.toString() ?: System.getenv('MEMORA_RELEASE_KEY_PASSWORD') ?: ''",
    '    def hasMemoraReleaseSigning = (',
    '        memoraReleaseStoreFile &&',
    '        memoraReleaseStorePassword &&',
    '        memoraReleaseKeyAlias &&',
    '        memoraReleaseKeyPassword',
    '    ) as boolean',
    '',
    '    signingConfigs {',
  ].join(eol)

  updated = updated.replace(signingConfigsHeaderPattern, releaseVarsBlock)

  const signingConfigsEndPattern =
    /(    signingConfigs \{[\s\S]*?)(\r?\n    \}\r?\n    buildTypes \{)/
  if (!signingConfigsEndPattern.test(updated)) {
    throw new Error('Could not find end of signingConfigs block in android/app/build.gradle')
  }

  const releaseSigningConfigBlock = [
    '        if (hasMemoraReleaseSigning) {',
    '            memoraRelease {',
    '                storeFile file(memoraReleaseStoreFile)',
    '                storePassword memoraReleaseStorePassword',
    '                keyAlias memoraReleaseKeyAlias',
    '                keyPassword memoraReleaseKeyPassword',
    "                storeType 'PKCS12'",
    '            }',
    '        }',
  ].join(eol)

  updated = updated.replace(signingConfigsEndPattern, `$1${eol}${releaseSigningConfigBlock}$2`)

  const releaseSigningAssignPattern =
    /(        release \{[\s\S]*?)(            signingConfig signingConfigs\.debug)/
  if (!releaseSigningAssignPattern.test(updated)) {
    throw new Error(
      'Could not find default signingConfig signingConfigs.debug in buildTypes.release',
    )
  }

  updated = updated.replace(
    releaseSigningAssignPattern,
    '$1            signingConfig hasMemoraReleaseSigning ? signingConfigs.memoraRelease : null',
  )

  const buildTypesEndPattern =
    /(    buildTypes \{[\s\S]*?\r?\n        release \{[\s\S]*?\r?\n        \}\r?\n    \})/
  if (!buildTypesEndPattern.test(updated)) {
    throw new Error('Could not find end of buildTypes block in android/app/build.gradle')
  }

  const taskGuardBlock = [
    '',
    '    gradle.taskGraph.whenReady { taskGraph ->',
    '        def needsReleaseSigning = taskGraph.allTasks.any { task ->',
    '            task.project == project &&',
    "                task.name.contains('Release') && (",
    "                    task.name.startsWith('assemble') ||",
    "                    task.name.startsWith('bundle') ||",
    "                    task.name.startsWith('package') ||",
    "                    task.name.startsWith('install') ||",
    "                    task.name.startsWith('sign')",
    '                )',
    '        }',
    '        if (needsReleaseSigning && !hasMemoraReleaseSigning) {',
    '            throw new GradleException(',
    "                'Missing MEMORA release signing credentials. Configure MEMORA_RELEASE_STORE_FILE, MEMORA_RELEASE_STORE_PASSWORD, MEMORA_RELEASE_KEY_ALIAS, and MEMORA_RELEASE_KEY_PASSWORD in ~/.gradle/gradle.properties or environment variables.'",
    '            )',
    '        }',
    '    }',
  ].join(eol)

  updated = updated.replace(buildTypesEndPattern, `$1${eol}${taskGuardBlock}`)

  return updated
}

/**
 * Configures isolated release signing (`memoraRelease`) from user-level Gradle properties
 * or environment variables without ever falling back to debug signing.
 */
function withMemoraReleaseSigning(config) {
  return withAppBuildGradle(config, (modConfig) => {
    modConfig.modResults.contents = applyMemoraReleaseSigning(modConfig.modResults.contents)
    return modConfig
  })
}

module.exports = { withMemoraReleaseSigning, applyMemoraReleaseSigning }

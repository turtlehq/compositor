// Adapter that exposes the `#platform` runtime seam as a plain injectable
// object for the local runtime bootstrap (TRL-482). Tests inject a fake with
// the same method names instead of touching QML/DOM.

import {
  ensureRuntimeDir,
  generateToken,
  getKeychainBackend,
  getRuntimeCapabilities,
  getRuntimeEnv,
  getRuntimeFileMode,
  getRuntimePaths,
  getServiceLogs,
  getServiceState,
  keychainRead,
  keychainRemove,
  keychainWrite,
  listServices,
  notificationsAvailable,
  notify,
  readRuntimeFile,
  removeRuntimeFile,
  restartService,
  runtimeFileExists,
  spawnService,
  stopAllServices,
  stopService,
  subscribeRuntimeServices,
  writeRuntimeFile
} from '#platform'

export function createPlatformRuntime() {
  return {
    getRuntimeCapabilities,
    getRuntimePaths,
    ensureRuntimeDir,
    runtimeFileExists,
    readRuntimeFile,
    writeRuntimeFile,
    removeRuntimeFile,
    getRuntimeFileMode,
    getKeychainBackend,
    keychainRead,
    keychainWrite,
    keychainRemove,
    notificationsAvailable,
    notify,
    generateToken,
    getRuntimeEnv,
    spawnService,
    stopService,
    restartService,
    getServiceState,
    listServices,
    getServiceLogs,
    stopAllServices,
    subscribeRuntimeServices
  }
}

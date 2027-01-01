// Horizon DEVTOOLS hook for the web target. Mirrors the Qt hub commands
// on window.horizonStage and window.horizonStageCommands.
export function installHorizonStageDevtools(bus) {
  const api = {
    stageSnapshot: () => bus.getSnapshot(),
    stageCommands: () => bus.listCommands(),
    runStageCommand: (command, args = {}, opts = {}) => bus.runCommand(command, args, opts),
    stageAudit: () => bus.getAuditLog(),
    trellisSync: (direction = 'both') => bus.trellisSync(direction)
  }
  globalThis.horizonStage = api
  globalThis.horizonStageCommands = {
    stageSnapshot: () => api.stageSnapshot(),
    stageCommands: () => api.stageCommands(),
    runStageCommand: (params = {}) => {
      if (!params.command) {
        return {
          ok: false,
          error: { code: 'invalidArgs', message: 'runStageCommand requires command', details: { field: 'command' } },
          meta: { schema: 1, command: null, actor: params.actor ?? 'agent', origin: params.origin ?? 'devtools', dryRun: Boolean(params.dryRun), requestId: 'req_0' }
        }
      }
      return api.runStageCommand(params.command, params.args ?? {}, {
        dryRun: Boolean(params.dryRun),
        actor: params.actor ?? 'agent',
        origin: params.origin ?? 'devtools'
      })
    },
    stageAudit: () => api.stageAudit(),
    trellisSync: (params = {}) => api.trellisSync(params.direction ?? 'both')
  }
}

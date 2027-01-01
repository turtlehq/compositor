// Horizon DEVTOOLS hook for Qt: register StageCommands on the app-agnostic agent.
import { registerCommand } from '@turtle/svelte-qml/devtools/agent/commands.js'

export function installHorizonStageDevtools(bus) {
  registerCommand('stageSnapshot', () => bus.getSnapshot())
  registerCommand('stageCommands', () => bus.listCommands())
  registerCommand('runStageCommand', (params = {}) => {
    if (!params.command) {
      return {
        ok: false,
        error: { code: 'invalidArgs', message: 'runStageCommand requires command', details: { field: 'command' } },
        meta: { schema: 1, command: null, actor: params.actor ?? 'agent', origin: params.origin ?? 'devtools', dryRun: Boolean(params.dryRun), requestId: 'req_0' }
      }
    }
    return bus.runCommand(params.command, params.args ?? {}, {
      dryRun: Boolean(params.dryRun),
      actor: params.actor ?? 'agent',
      origin: params.origin ?? 'devtools'
    })
  })
  registerCommand('stageAudit', () => bus.getAuditLog())
  registerCommand('trellisSync', (params = {}) => bus.trellisSync(params.direction ?? 'both'))
}

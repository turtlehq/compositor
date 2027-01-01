// Horizon DEVTOOLS hook for Qt: register sheet commands on the app-agnostic agent.
import { registerCommand } from '@turtle/svelte-qml/devtools/agent/commands.js'
import { readSheet, resetFormulas, setFormula } from '../motion/formula-sheet.js'

export function installHorizonFormulaDevtools() {
  registerCommand('sheet', (params = {}) => readSheet(params.path))
  registerCommand('setFormula', (params = {}) => {
    if (!params.path) {
      return { ok: false, errors: [{ path: null, expression: params.expression ?? null, error: 'setFormula requires path' }] }
    }
    if (params.expression == null) {
      return { ok: false, errors: [{ path: params.path, expression: null, error: 'setFormula requires expression' }] }
    }
    return setFormula(params.path, params.expression)
  })
  registerCommand('resetFormulas', (params = {}) => resetFormulas(params.path))
}

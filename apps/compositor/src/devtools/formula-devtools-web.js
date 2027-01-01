// Horizon DEVTOOLS hook for the web target. MCP still talks to the Qt hub;
// the browser preview exposes the same commands on window.horizonFormulas.
import { readSheet, resetFormulas, setFormula } from '../motion/formula-sheet.js'

export function installHorizonFormulaDevtools() {
  const api = {
    sheet: (path) => readSheet(path),
    setFormula: (path, expression) => setFormula(path, expression),
    resetFormulas: (path) => resetFormulas(path)
  }
  globalThis.horizonFormulas = api
  globalThis.horizonFormulaCommands = {
    sheet: (params = {}) => api.sheet(params.path),
    setFormula: (params = {}) => {
      if (!params.path) {
        return { ok: false, errors: [{ path: null, expression: params.expression ?? null, error: 'setFormula requires path' }] }
      }
      if (params.expression == null) {
        return { ok: false, errors: [{ path: params.path, expression: null, error: 'setFormula requires expression' }] }
      }
      return api.setFormula(params.path, params.expression)
    },
    resetFormulas: (params = {}) => api.resetFormulas(params.path)
  }
}

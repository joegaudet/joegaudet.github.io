// The formula engine of a demo sheet. The worker with IronCalc is 2 MB, so the page does not wait
// for it: the first values are the ones that IronCalc gives for the sample. The worker starts after
// the first paint, and it computes each change.
import { createWorkerEngine } from '@ember-lattice/formula-ironcalc'
import type { Workbook } from '@ember-lattice/sheet'

type Engine = Workbook['engine']
type Changes = Awaited<ReturnType<Engine['apply']>>

/** The start of the worker, after the first paint. */
const START_MS = 700

export function laterEngine(first: Changes): { engine: Engine; stop: () => void } {
  let worker: Worker | undefined
  let loaded: Parameters<Engine['load']>[0] | undefined
  let started: Promise<Engine> | undefined
  const start = () =>
    (started ??= (async () => {
      worker = new Worker(new URL('./ironcalc.worker.ts', import.meta.url), { type: 'module' })
      const engine = createWorkerEngine(worker)
      if (loaded) await engine.load(loaded)
      await engine.watch(null)
      return engine
    })())
  const timer = setTimeout(() => void start(), START_MS)
  // The names of the functions are in the page: they need no worker.
  const names = createWorkerEngine({ postMessage: () => {}, addEventListener: () => {} })
  return {
    engine: {
      load: doc => {
        loaded = doc
        return Promise.resolve()
      },
      apply: async ops => (await start()).apply(ops),
      evaluate: async (sheet, formula) => (await start()).evaluate(sheet, formula),
      functions: () => names.functions(),
      watch: async ranges => (started ? ((await (await start()).watch?.(ranges)) ?? []) : first),
    },
    stop: () => {
      clearTimeout(timer)
      worker?.terminate()
    },
  }
}

// The picture of Sheets: Ana and Ben edit one budget, on a Lattice sheet with IronCalc.
import type { DocHandle } from '@dovetail-ts/crdt'
import type { TOC } from '@ember/component/template-only'
import { createDoc } from '@inlay-ts/core'
import { writeSheetOps } from '@inlay-ts/lattice/sheet'
import AppWindow from '../office/app-window.gts'
import Pair from '../office/pair.gts'
import { DEMO_MAP } from '../office/pair.ts'
import { SheetPane, budgetOps, budgetValues } from '../office/sheet-pane.gts'

function seed(handle: DocHandle): void {
  createDoc(handle, 'sheet')
  handle.map(DEMO_MAP).set('title', 'Q3 budget')
  writeSheetOps(handle, budgetOps())
}

const values = budgetValues()
/** Ben is in B2 at the start. */
const placeOf = (name: string) => (name === 'Ben' ? { row: 'r2', col: 'c2' } : undefined)

const SheetsDemo: TOC<{ Element: null }> = <template>
  <Pair @label="Two people edit one sheet" @seed={{seed}} as |handle name|>
    <AppWindow @app="Sheets" @handle={{handle}} @status="IronCalc in a worker">
      <SheetPane
        @handle={{handle}}
        @label="Sheet of {{name}}"
        @values={{values}}
        @at={{placeOf name}}
      />
    </AppWindow>
  </Pair>
</template>

export default SheetsDemo

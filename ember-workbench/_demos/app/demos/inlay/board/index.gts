// The picture of Board: Ana has a card open, and Ben sees which one.
import type { DocHandle } from '@dovetail-ts/crdt'
import type { TOC } from '@ember/component/template-only'
import { setSelection } from '@inlay-ts/core'
import { BoardAppPane } from '../office/board-app.gts'
import { seedBoard } from '../office/board-seed.ts'
import Pair from '../office/pair.gts'

const OPEN = 'c2'
const start = (ana: DocHandle) => setSelection(ana.awareness, { kind: 'board', ids: [OPEN] })
const openOf = (name: string) => (name === 'Ana' ? OPEN : undefined)

const BoardDemo: TOC<{ Element: null }> = <template>
  <Pair @label="Two people move cards" @seed={{seedBoard}} @start={{start}} as |handle name|>
    <BoardAppPane @handle={{handle}} @name={{name}} @selected={{openOf name}} />
  </Pair>
</template>

export default BoardDemo

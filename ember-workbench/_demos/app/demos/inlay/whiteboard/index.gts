// The picture of Whiteboard: Ana and Ben on one Spline flow, with the cursor of Ana.
import type { DocHandle } from '@dovetail-ts/crdt'
import type { TOC } from '@ember/component/template-only'
import { setCursor } from '@inlay-ts/core'
import AppWindow from '../office/app-window.gts'
import Pair from '../office/pair.gts'
import { WhiteboardPane, seedWhiteboard } from '../office/whiteboard.gts'

const start = (ana: DocHandle) => setCursor(ana.awareness, { x: 445, y: 249 })

const WhiteboardDemo: TOC<{ Element: null }> = <template>
  <Pair
    @label="Two people on one whiteboard"
    @seed={{seedWhiteboard}}
    @start={{start}}
    as |handle name|
  >
    <AppWindow @app="Whiteboard" @handle={{handle}}>
      <WhiteboardPane @handle={{handle}} @label="Whiteboard of {{name}}" />
    </AppWindow>
  </Pair>
</template>

export default WhiteboardDemo

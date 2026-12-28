// The picture of Docs: Ana and Ben write one document, on Tiptap and Dovetail.
import type { DocHandle } from '@dovetail-ts/crdt'
import type { TOC } from '@ember/component/template-only'
import { CARET_AFTER, DocsPane, seedDocs } from '../office/docs.gts'
import { idleCaret } from '../office/idle-caret.ts'
import Pair from '../office/pair.gts'

const start = (ana: DocHandle) => idleCaret(ana, 'default', CARET_AFTER)

const DocsDemo: TOC<{ Element: null }> = <template>
  <Pair @label="Two people write one document" @seed={{seedDocs}} @start={{start}} as |handle name|>
    <DocsPane @handle={{handle}} @name={{name}} />
  </Pair>
</template>

export default DocsDemo

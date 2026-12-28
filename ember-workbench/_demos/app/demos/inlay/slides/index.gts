// The picture of Slides: Ana and Ben edit one deck. The text of each slide is a Tiptap field.
import type { DocHandle } from '@dovetail-ts/crdt'
import type { TOC } from '@ember/component/template-only'
import { slideField } from '@inlay-ts/core'
import { idleCaret } from '../office/idle-caret.ts'
import Pair from '../office/pair.gts'
import { CARET_AFTER, SlidesPane, seedSlides } from '../office/slides.gts'

const start = (ana: DocHandle) => idleCaret(ana, slideField('intro'), CARET_AFTER)

const SlidesDemo: TOC<{ Element: null }> = <template>
  <Pair @label="Two people edit one deck" @seed={{seedSlides}} @start={{start}} as |handle name|>
    <SlidesPane @handle={{handle}} @name={{name}} />
  </Pair>
</template>

export default SlidesDemo

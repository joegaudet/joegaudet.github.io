// The split-view-demo example of the guide, as in the picture: a notes app. The columns move, and each
// notebook has a note.
import Component from '@glimmer/component'
import { tracked } from '@glimmer/tracking'
import { fn } from '@ember/helper'
import { on } from '@ember/modifier'
import { Button, SplitView } from '@ember-joinery/ember'
import Stage from '../_kit/stage.gts'

const BOOKS = [
  {
    name: 'Personal',
    note: 'Drag the line between the columns, or focus it and press the arrow keys.',
  },
  { name: 'Work', note: 'Order 1042: the oak is dry. Cut the top on Monday.' },
  { name: 'Recipes', note: 'Hard wax oil: two thin coats, one day between them.' },
]

export default class SplitViewDemo extends Component {
  @tracked current = BOOKS[0]!

  variant = (book: (typeof BOOKS)[number]) => (book === this.current ? 'secondary' : 'ghost')
  show = (book: (typeof BOOKS)[number], showColumn: (column: 'detail') => void) => {
    this.current = book
    showColumn('detail')
  }

  <template>
    <Stage>
      <SplitView
        @compactBreakpoint={{480}}
        @cookieName={{false}}
        class="h-72 w-full max-w-2xl rounded-lg border"
        as |view|
      >
        <view.Sidebar @label="Notebooks" @defaultWidth={{180}} @minWidth={{140}} @maxWidth={{260}}>
          <div class="flex flex-col gap-1 p-3">
            {{#each BOOKS as |book|}}
              <Button
                @variant={{this.variant book}}
                @size="sm"
                class="justify-start"
                {{on "click" (fn this.show book view.showColumn)}}
              >{{book.name}}</Button>
            {{/each}}
          </div>
        </view.Sidebar>
        <view.Detail @label="Note">
          <div class="flex items-center gap-2 border-b p-2">
            <view.SidebarToggle />
            <view.BackButton />
            <h3 class="text-sm font-semibold">{{this.current.name}}</h3>
          </div>
          <p class="p-4 text-sm text-muted-foreground">{{this.current.note}}</p>
        </view.Detail>
      </SplitView>
    </Stage>
  </template>
}

// The toolbar-demo example of the guide, as in the picture. The buttons change a line of text.
import Component from '@glimmer/component'
import { tracked } from '@glimmer/tracking'
import { fn } from '@ember/helper'
import { on } from '@ember/modifier'
import { Button, Icon, Toolbar, toast } from '@ember-joinery/ember'
import { Bold, Italic, Link, Redo, Underline, Undo } from '../_kit/icons.ts'
import Stage from '../_kit/stage.gts'
import './style.css'

const STYLES = [
  { name: 'Bold', icon: Bold },
  { name: 'Italic', icon: Italic },
  { name: 'Underline', icon: Underline },
]
const TEXT = 'Measure twice, cut once.'

export default class ToolbarDemo extends Component {
  /** Each state of the text. The picture has one step to undo: the text was bold. */
  @tracked history: string[][] = [['Bold'], []]
  @tracked at = 1

  get styles(): string[] {
    return this.history[this.at] ?? []
  }
  get canUndo(): boolean {
    return this.at > 0
  }
  get canRedo(): boolean {
    return this.at < this.history.length - 1
  }
  get classes(): string {
    return this.styles.map(name => `jp-${name.toLowerCase()}`).join(' ')
  }

  has = (name: string) => (this.styles.includes(name) ? 'true' : 'false')

  toggle = (name: string) => {
    const next = this.styles.includes(name)
      ? this.styles.filter(style => style !== name)
      : [...this.styles, name]
    this.history = [...this.history.slice(0, this.at + 1), next]
    this.at += 1
  }
  undo = () => (this.at -= 1)
  redo = () => (this.at += 1)
  share = async () => {
    await navigator.clipboard.writeText(TEXT)
    toast('Text copied')
  }

  <template>
    <Stage class="jp-toolbar">
      <Toolbar aria-label="Text formatting" class="w-full max-w-lg rounded-lg border p-1" as |t|>
        <t.Group aria-label="History">
          <Button
            @variant="ghost"
            @size="icon"
            aria-label="Undo"
            disabled={{if this.canUndo false true}}
            {{t.item focusable=this.canUndo}}
            {{on "click" this.undo}}
          >
            <Icon @icon={{Undo}} />
          </Button>
          <Button
            @variant="ghost"
            @size="icon"
            aria-label="Redo"
            disabled={{if this.canRedo false true}}
            {{t.item focusable=this.canRedo}}
            {{on "click" this.redo}}
          >
            <Icon @icon={{Redo}} />
          </Button>
        </t.Group>
        <t.Separator />
        <t.Group aria-label="Style">
          {{#each STYLES as |style|}}
            <Button
              @variant="ghost"
              @size="icon"
              aria-label={{style.name}}
              aria-pressed={{this.has style.name}}
              {{t.item}}
              {{on "click" (fn this.toggle style.name)}}
            >
              <Icon @icon={{style.icon}} />
            </Button>
          {{/each}}
        </t.Group>
        <t.Spacer />
        <Button @variant="outline" @size="sm" {{t.item}} {{on "click" this.share}}>
          <Icon @icon={{Link}} />Share
        </Button>
      </Toolbar>
      <p class="jp-more jp-line {{this.classes}}">{{TEXT}}</p>
    </Stage>
  </template>
}

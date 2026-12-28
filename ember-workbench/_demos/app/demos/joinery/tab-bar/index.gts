// The tab-bar-demo example of the guide, as in the picture.
import Component from '@glimmer/component'
import { tracked } from '@glimmer/tracking'
import { fn } from '@ember/helper'
import { on } from '@ember/modifier'
import { Icon, TabBar } from '@ember-joinery/ember'
import { House, Inbox, Settings } from '../_kit/icons.ts'
import Stage from '../_kit/stage.gts'

const TABS = [
  { label: 'Home', icon: House, text: 'The content of this section.' },
  { label: 'Inbox', icon: Inbox, text: 'You have no new messages.' },
  { label: 'Settings', icon: Settings, text: 'Sound, badges and account.' },
]

export default class TabBarDemo extends Component {
  @tracked current = 'Home'

  get text(): string {
    return TABS.find(tab => tab.label === this.current)?.text ?? ''
  }

  isCurrent = (label: string) => this.current === label

  // An app with a router uses `<LinkTo {{bar.item}}>`. This demo is one page, so it stays here.
  go = (label: string, event: Event) => {
    event.preventDefault()
    this.current = label
  }

  <template>
    <Stage>
      <div
        class="h-80 w-full max-w-sm overflow-y-auto rounded-xl border bg-background text-foreground"
      >
        <div class="min-h-full p-4">
          <h3 class="text-lg font-semibold">{{this.current}}</h3>
          <p class="text-sm text-muted-foreground">{{this.text}}</p>
        </div>
        <TabBar as |bar|>
          {{#each TABS as |tab|}}
            <bar.Item
              @href="#{{tab.label}}"
              @current={{this.isCurrent tab.label}}
              {{on "click" (fn this.go tab.label)}}
            >
              <Icon @icon={{tab.icon}} /><span>{{tab.label}}</span>
            </bar.Item>
          {{/each}}
        </TabBar>
      </div>
    </Stage>
  </template>
}

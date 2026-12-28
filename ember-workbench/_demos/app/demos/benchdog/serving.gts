// The serving of a flag: a peg that shows the share, and the panel that changes it. The dots are 100
// sample customers, and `evaluate` of Benchdog decides who gets the flag.
import Component from '@glimmer/component'
import { on } from '@ember/modifier'
import { Button, Popover, Slider } from '@ember-joinery/ember'
import type { Flag } from '@benchdog-ts/core'
import { ACTORS, gets, servingText, shareOf, withShare } from './model.ts'

const PEG = 14

export default class Serving extends Component<{
  Args: { flag: Flag; onChange: (flag: Flag, done: boolean) => void }
}> {
  get share(): number {
    return shareOf(this.args.flag)
  }

  get peg() {
    const height = Math.round(this.share * PEG) / 100
    return { y: 16.5 - height, height }
  }

  get actors() {
    const { flag } = this.args
    return ACTORS.map(id => ({ id, on: gets(flag, id) }))
  }

  get count(): number {
    return this.actors.filter(actor => actor.on).length
  }

  slide = ([share]: number[]) => this.args.onChange(withShare(this.args.flag, share ?? 0), false)
  commit = ([share]: number[]) => this.args.onChange(withShare(this.args.flag, share ?? 0), true)

  toggle = () => {
    const { flag } = this.args
    this.args.onChange({ ...flag, enabled: flag.enabled === false }, true)
  }

  <template>
    <Popover as |pop|>
      <button
        type="button"
        class="bo-serving"
        data-off={{if (off @flag) "true"}}
        aria-label="Serving of {{@flag.key}}: {{servingText @flag}}. Change it"
        {{pop.trigger}}
      >
        <svg viewBox="0 0 20 20" width="20" height="20" aria-hidden="true">
          {{#if this.share}}
            <rect
              x="6"
              y={{this.peg.y}}
              width="8"
              height={{this.peg.height}}
              rx="1.5"
              fill="var(--a)"
            />
          {{/if}}
          <path d="M2 17.5h16" stroke="var(--fl2)" stroke-width="2" />
          {{#if (off @flag)}}
            <path d="M6.5 19h7" stroke="currentColor" stroke-width="2" opacity=".5" />
          {{/if}}
        </svg>
        <span>{{servingText @flag}}</span>
      </button>
      <pop.Content @align="start" class="bo-panel">
        <pop.Header>
          <pop.Title>Who gets {{@flag.key}}</pop.Title>
          <pop.Description>{{this.count}}
            of 100 sample customers get it. A higher share keeps the ones that have it.</pop.Description>
        </pop.Header>
        <div class="bo-actors" aria-hidden="true">
          {{#each this.actors key="id" as |actor|}}<i data-on={{if actor.on "true"}}></i>{{/each}}
        </div>
        <Slider
          @value={{list this.share}}
          @min={{0}}
          @max={{100}}
          @step={{5}}
          @disabled={{off @flag}}
          @onValueChange={{this.slide}}
          @onValueCommit={{this.commit}}
          @getThumbLabel={{label}}
        />
        <Button @size="sm" @variant="outline" {{on "click" this.toggle}}>
          {{if (off @flag) "Turn the flag on" "Kill the flag"}}
        </Button>
      </pop.Content>
    </Popover>
  </template>
}

const off = (flag: Flag) => flag.enabled === false
const label = () => 'Share of the customers, in percent'
const list = (value: number) => [value]

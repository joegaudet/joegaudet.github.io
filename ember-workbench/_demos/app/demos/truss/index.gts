// The first thing on the Truss site: a weekly plan with four rules. There is no plan with all the
// rules on. Turn rules on and off, solve, or let the solver relax the rules by priority.
import Component from '@glimmer/component'
import type { TOC } from '@ember/component/template-only'
import { htmlSafe } from '@ember/template'
import { fn } from '@ember/helper'
import { on } from '@ember/modifier'
import { Button, Dialog, DropdownMenu, Switch } from '@ember-joinery/ember'
import Frame from '../../shared/frame.gts'
import { Planner, type Block, type State } from './lib/planner.ts'
import { CLIENTS, EXTRAS, KITCHENS, RULES, type Extra, type RuleText } from './lib/week.ts'
import './style.css'

const colour = (block: Block) => htmlSafe(block.left ? '' : `background:${block.color}`)
const LABELS: Record<State, string> = {
  idle: 'not solved',
  optimal: 'optimal',
  relaxed: 'relaxed',
  infeasible: 'infeasible',
  timeout: 'timeout',
}
const TONES: Record<State, string> = {
  idle: 'm',
  optimal: 'ok',
  relaxed: 'wa',
  infeasible: 'no',
  timeout: 'wa',
}

const RuleRow: TOC<{ Args: { rule: RuleText; planner: Planner } }> = <template>
  <li class="lt tr-rule" data-blamed={{if (@planner.isBlamed @rule.key) "true"}}>
    <div class="r sb">
      <span class="r tr-name">
        <span class="mo m">{{@rule.priority}}</span><b class="q">{{@rule.name}}</b>
      </span>
      <span class="r tr-end">
        <span class="m">{{@rule.language}}</span>
        <Switch
          aria-label={{@rule.name}}
          @checked={{@planner.isOn @rule.key}}
          @onCheckedChange={{fn @planner.set @rule.key}}
        />
      </span>
    </div>
    <p class="mo m">{{@rule.code}}</p>
  </li>
</template>

export default class TrussDemo extends Component {
  planner = new Planner({ kitchens: KITCHENS, clients: CLIENTS, on: RULES.map(rule => rule.key) })

  constructor(owner: unknown, args: object) {
    super(owner as never, args)
    this.planner.solve()
  }

  get label(): string {
    return LABELS[this.planner.state]
  }

  get tone(): string {
    return TONES[this.planner.state]
  }

  get more(): readonly Extra[] {
    return EXTRAS.filter(extra => !this.planner.extras.includes(extra))
  }

  get isInfeasible(): boolean {
    return this.planner.state === 'infeasible'
  }

  get title(): string {
    const { state, isRowsOff, turnedOff } = this.planner
    if (state === 'idle') return 'The rules are different now'
    if (state === 'infeasible')
      return isRowsOff ? 'No plan with these rules' : 'No plan with all the rules on'
    if (state === 'relaxed')
      return `A plan with ${turnedOff.length === 1 ? 'one rule' : `${turnedOff.length} rules`} off`
    if (state === 'timeout') return 'The search stopped at its limit'
    return isRowsOff ? 'A plan with these rules' : 'A plan with all the rules on'
  }

  get first(): string {
    const { names, blame, turnedOff } = this.planner
    // The rule with the lowest priority is the one that a relaxed solve turns off first.
    return names(this.isInfeasible ? blame : turnedOff).at(-1) ?? ''
  }

  get others(): string {
    return this.planner.names(this.planner.blame).slice(0, -1).join(' and ')
  }

  <template>
    <Frame @a="#b04a20" @at="#d49b84" @label="A catering plan with rules" class="tr">
      {{#let this.planner as |planner|}}
        <section class="lr tr-rules" aria-label="Rules">
          <div class="r sb lb tr-bar">
            <h4>Rules, by priority</h4>
            <span class="m">spec v3</span>
          </div>
          <ul class="tr-list">
            {{#each planner.rules key="key" as |rule|}}
              <RuleRow @rule={{rule}} @planner={{planner}} />
            {{/each}}
            <li class="lt tr-add">
              <DropdownMenu as |menu|>
                <Button
                  @variant="outline"
                  disabled={{if this.more.length false true}}
                  {{menu.trigger}}
                >
                  Add a rule
                </Button>
                <menu.Content>
                  {{#each this.more key="key" as |extra|}}
                    <menu.Item @onSelect={{fn planner.add extra}}>{{extra.name}}</menu.Item>
                  {{/each}}
                </menu.Content>
              </DropdownMenu>
            </li>
          </ul>
        </section>
        <section class="f0 tr-plan" aria-label="Plan">
          <div class="r sb lb tr-bar">
            <h4>Weekly catering plan</h4>
            <span class="r">
              <span class="r tr-state {{this.tone}}" role="status"><span
                  class="d"
                ></span>{{this.label}}</span>
              <Button {{on "click" planner.solve}}>Solve</Button>
            </span>
          </div>
          <div class="g tr-week" data-old={{if (this.is "idle") "true"}}>
            {{#each planner.days key="day" as |column|}}
              <div class="g tr-day">
                <p class="q">{{column.day}}</p>
                {{#each column.blocks key="client" as |block|}}
                  <div
                    class="tr-block"
                    style={{colour block}}
                    title={{block.client}}
                    data-left={{if block.left "true"}}
                    data-over={{if block.over "true"}}
                  >
                    <b class="q">{{block.label}}</b><span>{{block.text}}</span>
                  </div>
                {{/each}}
              </div>
            {{/each}}
          </div>
          <div class="bx tr-answer" role="status">
            <h4 class={{this.tone}}>{{this.title}}</h4>
            <p>
              {{#if this.isInfeasible}}
                {{#if this.others}}
                  <b class="q">{{this.first}}</b>
                  conflicts with
                  <b class="q">{{this.others}}</b>.
                {{/if}}
                {{planner.reason}}
              {{else if (this.is "idle")}}
                Solve again to see the plan for them.
              {{else if (this.is "relaxed")}}
                The solver turned off
                <b class="q">{{this.first}}</b>.
                {{planner.effects}}
              {{else}}
                {{if
                  planner.effects
                  planner.effects
                  "Each meal has a kitchen, and each rule holds."
                }}
              {{/if}}
            </p>
            <div class="r tr-actions">
              {{#if this.isInfeasible}}
                <Button {{on "click" planner.relax}}>Relax by priority</Button>
              {{else if (this.is "idle")}}
                <Button {{on "click" planner.solve}}>Solve again</Button>
              {{/if}}
              <Dialog as |dialog|>
                <Button @variant="outline" {{dialog.trigger}}>Explain more</Button>
                <dialog.Content class="tr-dialog">
                  <dialog.Header>
                    <dialog.Title>{{this.title}}</dialog.Title>
                    <dialog.Description>
                      {{#if this.isInfeasible}}
                        Take away one of the rules in the conflict, and the others have a plan.
                      {{else}}
                        The meals that the clients need, and the capacity of the kitchens in range.
                      {{/if}}
                    </dialog.Description>
                  </dialog.Header>
                  <table class="tr-table">
                    <thead><tr><th scope="col">Day</th><th scope="col">Meals</th><th
                          scope="col"
                        >Capacity</th></tr></thead>
                    <tbody>
                      {{#each planner.table key="day" as |row|}}
                        <tr data-short={{if row.short "true"}}>
                          <th scope="row">{{row.day}}</th><td>{{row.need}}</td><td
                          >{{row.capacity}}</td>
                        </tr>
                      {{/each}}
                    </tbody>
                  </table>
                  <p class="tr-note">
                    A small solver, written for this demo, tried
                    {{planner.result.steps}}
                    steps. It is not the solver of Truss, which is Google OR-Tools CP-SAT.
                  </p>
                </dialog.Content>
              </Dialog>
            </div>
          </div>
          <p class="m tr-label">Solved in your browser by a small demo solver, not by CP-SAT.</p>
        </section>
      {{/let}}
    </Frame>
  </template>

  is = (state: State): boolean => this.planner.state === state
}

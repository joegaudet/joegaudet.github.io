// The agent fleet scheduler: work items on the lanes of coding agents. Start the run, let the CI of
// WI-4 fail, and the solver plans the rest again. The run is a simulation: the clock is fast.
import Component from '@glimmer/component'
import { tracked } from '@glimmer/tracking'
import { registerDestructor } from '@ember/destroyable'
import { on } from '@ember/modifier'
import { htmlSafe } from '@ember/template'
import { Badge, Button, Progress, Table } from '@ember-joinery/ember'
import { LatticeGrid } from '@ember-lattice/ember'
import '@ember-lattice/theme/lattice.css'
import { Banner, Callout, Card, Head } from '../lib/parts.gts'
import { conflict, relax, solve } from '../lib/solver.ts'
import {
  AGENTS,
  ITEMS,
  RULES,
  costOf,
  failAt,
  lengthOf,
  modelOf,
  schedule,
  type Bar,
  type Fleet,
} from '../lib/fleet.ts'
import './fleet.css'

const FIRST: Fleet = { items: ITEMS, fixed: [], now: 0, budget: 12, lock: true, pair: false }
/** The shortest axis, and the minutes between two marks. */
const AXIS = 120
const MARK = 20
/** The minute of the failure when the run did not start. */
const FAILS = 47
/** The simulated clock: one minute for each step. */
const STEP_MS = 90
const usd = (value: number): string => `$${value.toFixed(2)}`
const calm = matchMedia('(prefers-reduced-motion: reduce)')

interface Answer {
  bars: readonly Bar[]
  blame: readonly string[]
  turnedOff: readonly string[]
  ms: number
}

/** The best plan. After a failure the solver can relax the budget: the work must end. */
function answerOf(fleet: Fleet, rules: readonly string[], canRelax: boolean): Answer {
  const model = modelOf(fleet)
  const all = new Set(rules)
  const start = performance.now()
  let on = all
  let result = solve(model, on)
  if (!result.plan && canRelax) {
    on = relax(model, all)
    result = solve(model, on)
  }
  return {
    bars: result.plan ? schedule(fleet, result.plan) : [],
    blame: result.plan ? [] : conflict(model, all),
    turnedOff: rules.filter(rule => !on.has(rule)),
    ms: performance.now() - start,
  }
}

/** The most that runs at one minute. */
function peak(bars: readonly Bar[], weight: (bar: Bar, minute: number) => number): number {
  let most = 0
  for (let minute = 0; minute < lengthOf(bars); minute++) {
    const running = bars.filter(bar => bar.start <= minute && minute < bar.end)
    most = Math.max(
      most,
      running.reduce((sum, bar) => sum + weight(bar, minute), 0),
    )
  }
  return most
}
const isOpus = ({ option }: Bar): boolean => option.model.startsWith('Opus')

const REASONS = [
  { key: 'budget', name: 'Budget', text: 'for the run' },
  {
    key: 'review',
    name: 'Review floor',
    text: 'an item that touches compile/ gets an Opus review',
  },
  { key: 'floor', name: 'WI-4 quality floor', text: '0.8, which only Opus · high reaches' },
]

export default class FleetScreen extends Component {
  @tracked fleet = FIRST
  @tracked rules: readonly string[] = RULES
  @tracked answer = answerOf(FIRST, RULES, false)
  /** The last plan stays on the screen when there is no new one. */
  @tracked bars: readonly Bar[] = this.answer.bars
  /** The plan before the failure. */
  @tracked before: readonly Bar[] = []
  @tracked now: number | undefined
  @tracked running = false
  #timer: ReturnType<typeof setInterval> | undefined

  constructor(owner: unknown, args: object) {
    super(owner as never, args)
    registerDestructor(this, () => clearInterval(this.#timer))
  }

  #plan(change: Partial<Fleet>, rules: readonly string[] = this.rules): void {
    const fleet = { ...this.fleet, ...change }
    this.fleet = fleet
    this.rules = rules
    const answer = answerOf(fleet, rules, fleet.fixed.length > 0)
    this.answer = answer
    if (answer.bars.length) this.bars = answer.bars
  }

  #stop(): void {
    clearInterval(this.#timer)
    this.running = false
  }

  get failed(): boolean {
    return this.fleet.fixed.some(bar => bar.failed)
  }

  get isInfeasible(): boolean {
    return this.answer.blame.length > 0
  }

  get length(): number {
    return lengthOf(this.bars)
  }

  get cost(): number {
    return costOf(this.bars)
  }

  /** The last minute of the axis. */
  get axis(): number {
    return Math.max(AXIS, Math.ceil(this.length / MARK) * MARK)
  }

  get ticks(): number[] {
    return Array.from({ length: this.axis / MARK + 1 }, (_, i) => i * MARK)
  }

  get grid() {
    return htmlSafe(`--marks:${this.axis / MARK}`)
  }

  percent = (minute: number): number => (minute / this.axis) * 100
  at = (minute: number) => htmlSafe(`left:${this.percent(minute)}%`)

  get minute(): number {
    return this.now ?? 0
  }

  get hasStarted(): boolean {
    return this.now !== undefined
  }

  get isDone(): boolean {
    return this.minute >= this.length
  }

  get status(): { text: string; tone: string } {
    if (this.isInfeasible) return { text: 'infeasible', tone: 'bad' }
    const text = `${this.length} min · ${usd(this.cost)}`
    if (this.failed) return { text: `replanned · ${text}`, tone: 'warn' }
    return { text: `optimal · ${text}`, tone: 'ok' }
  }

  get runLabel(): string {
    if (this.running) return 'Pause run'
    if (this.isDone) return 'Run finished'
    return this.hasStarted ? 'Continue run' : 'Start run'
  }

  get cannotRun(): boolean {
    return this.isInfeasible || this.isDone
  }

  /** WI-4 can fail when it runs, or before the run starts. */
  get cannotFail(): boolean {
    if (this.failed || this.isInfeasible) return true
    const bar = this.bars.find(({ item }) => item.id === 'WI-4')
    if (!bar) return true
    const minute = this.now ?? FAILS
    return minute <= bar.start || minute >= bar.end
  }

  #kind(bar: Bar): string {
    if (bar.failed) return 'bad'
    const old = this.before.find(({ item }) => item === bar.item)
    if (this.failed && old?.start !== bar.start) return 'moved'
    if (this.hasStarted && bar.end <= this.minute) return 'done'
    if (this.waits > 0 && bar.item.id === 'WI-6') return 'wait'
    return this.fleet.lock && bar.item.id === 'WI-4' ? 'lock' : ''
  }

  get lanes() {
    return AGENTS.map((agent, index) => ({
      ...agent,
      bars: this.bars
        .filter(bar => bar.agent === index)
        .map(bar => {
          const { item, option, start, end, failed } = bar
          return {
            id: failed ? `${item.id} failed` : item.id,
            label: failed ? `${item.id} ✕` : item.id,
            name: failed ? 'CI' : item.name,
            title: `${item.id} ${item.name}, minute ${start} to ${end}, ${option.model}`,
            style: htmlSafe(`left:${this.percent(start)}%;width:${this.percent(end - start)}%`),
            kind: this.#kind(bar),
          }
        }),
    }))
  }

  get moved(): string[] {
    return this.lanes
      .flatMap(({ bars }) => bars)
      .filter(({ kind }) => kind === 'moved')
      .map(({ label }) => label)
  }

  get movedText(): string {
    return `${this.moved.length} items are new or moved: ${this.moved.join(', ')}.`
  }

  /** The minutes that WI-6 waits for the lock of schema.ts while its agent is free. */
  get waits(): number {
    const { bars, fleet } = this
    const bar = bars.find(({ item }) => item.id === 'WI-6')
    if (!bar || !fleet.lock || fleet.pair || this.failed) return 0
    const ends = bars
      .filter(other => other !== bar && other.end <= bar.start)
      .filter(other => other.agent === bar.agent || other.item.id === 'WI-1')
      .map(other => other.end)
    return bar.start - Math.max(0, ...ends)
  }

  /** The length of the run when schema.ts has no lock. */
  get withoutLock(): number {
    return lengthOf(answerOf({ ...this.fleet, lock: false }, this.rules, false).bars)
  }

  /** The cost of the cheapest plan with the two quality floors. */
  get cheapest(): string {
    const model = modelOf(this.fleet)
    const rules = new Set(this.rules.filter(rule => rule !== 'budget'))
    const { plan } = solve({ ...model, stages: model.stages.toReversed() }, rules)
    return plan ? usd(costOf(schedule(this.fleet, plan))) : ''
  }

  get reasons() {
    return REASONS.filter(({ key }) => this.answer.blame.includes(key)).map(reason => ({
      ...reason,
      text: reason.key === 'budget' ? `${this.budgetText} for the run` : reason.text,
    }))
  }

  get budgetText(): string {
    return `$${this.fleet.budget}`
  }

  get costText(): string {
    return usd(this.cost)
  }

  get over(): string {
    return this.answer.turnedOff.includes('budget') ? usd(this.cost - this.fleet.budget) : ''
  }

  get later(): number {
    return this.length - lengthOf(this.before)
  }

  get time(): string {
    return this.answer.ms < 1 ? 'less than 1 ms' : `${Math.round(this.answer.ms)} ms`
  }

  get meters() {
    const { bars, cost, fleet } = this
    const tokens = peak(bars, bar => (isOpus(bar) ? 130 : 90))
    const opus = peak(bars, bar => Number(isOpus(bar)))
    const sonnet = peak(bars, bar => Number(!isOpus(bar)))
    // The CI of an item runs in its last 8 minutes.
    const ci = peak(bars, (bar, minute) => Number(minute >= bar.end - 8))
    const tone = cost <= fleet.budget ? '' : this.isInfeasible ? 'bad' : 'warn'
    return [
      {
        name: 'Budget',
        value: cost,
        max: fleet.budget,
        text: `${usd(cost)} / ${fleet.budget}`,
        tone,
      },
      { name: 'Opus at once', value: opus, max: 2, text: `${opus} / 2`, tone: '' },
      { name: 'Sonnet at once', value: sonnet, max: 4, text: `${sonnet} / 4`, tone: '' },
      { name: 'Tokens / min', value: tokens, max: 500, text: `${tokens}k / 500k`, tone: '' },
      { name: 'CI runners', value: ci, max: 3, text: `${ci} / 3`, tone: '' },
    ].map(meter => ({ ...meter, percent: Math.min(100, (meter.value / meter.max) * 100) }))
  }

  get rows() {
    return this.bars.map(({ item, option, failed }) => ({
      item: failed ? 'WI-4 (failed)' : `${item.id} ${item.name}`,
      files: item.files,
      model: option.model,
      minutes: `${option.minutes}m`,
      pass: option.pass?.toFixed(2) ?? '-',
      cost: usd(option.cost),
    }))
  }

  get gridHeight() {
    return htmlSafe(`height:${34 * (this.rows.length + 1)}px`)
  }

  tightBudget = (): void => this.#plan({ budget: 8 })
  raiseBudget = (): void => this.#plan({ budget: 12 })
  permitSonnet = (): void =>
    this.#plan(
      {},
      this.rules.filter(rule => rule !== 'floor'),
    )
  splitFile = (): void => this.#plan({ lock: false })
  pairItems = (): void => this.#plan({ pair: true })

  toggleRun = (): void => {
    if (this.running) {
      this.#stop()
      return
    }
    this.now ??= 0
    this.running = true
    // With reduced motion, the clock moves one time in a second.
    const size = calm.matches ? 10 : 1
    this.#timer = setInterval(() => {
      this.now = Math.min(this.length, this.minute + size)
      if (this.isDone) this.#stop()
    }, STEP_MS * size)
  }

  fail = (): void => {
    const minute = this.now ?? FAILS
    this.now = minute
    this.before = this.bars
    this.#plan(failAt(this.bars, minute))
  }

  reset = (): void => {
    this.#stop()
    this.now = undefined
    this.before = []
    this.#plan(FIRST, RULES)
  }

  <template>
    <Banner @title="Agent fleet scheduler">
      <:default>
        The solver places each work item on an agent and keeps two agents off one file. Make the
        budget tight, or let an agent fail CI to see a replan. The run is a simulation with sample
        data, and a small demo solver makes the plan, not CP-SAT.
      </:default>
      <:actions>
        <Button
          @variant="outline"
          @size="sm"
          disabled={{this.hasStarted}}
          {{on "click" this.tightBudget}}
        >Budget $8</Button>
        <Button
          @variant="outline"
          @size="sm"
          disabled={{this.cannotFail}}
          {{on "click" this.fail}}
        >WI-4 fails CI</Button>
        <Button @variant="outline" @size="sm" {{on "click" this.reset}}>Reset</Button>
      </:actions>
    </Banner>
    <Head
      @crumb="Schedules / Foreman runs"
      @title="Truss M1 build run"
      @text="Each work item is an interval. Each file is a resource that one agent holds at a time. Provider limits and the budget are cumulative constraints. Stage 1 makes the run short, and stage 2 makes it cheap."
    />
    <div class="r ts-gap ts-under">
      <Badge data-tone={{this.status.tone}}>{{this.status.text}}</Badge>
      <Button disabled={{this.cannotRun}} {{on "click" this.toggleRun}}>{{this.runLabel}}</Button>
      {{#if this.hasStarted}}
        <span class="ts-small">Simulated clock: minute {{this.minute}}</span>
      {{/if}}
    </div>
    <div class="ts-cols">
      <div>
        <Card @title="Plan">
          <:end><span class="ts-small">0 to {{this.axis}} min · agents are lanes</span></:end>
          <:default>
            <div class="ts-gantt" style={{this.grid}}>
              <div class="ts-lane ts-axis" aria-hidden="true">
                <span></span>
                <div class="ts-track">
                  {{#each this.ticks as |tick|}}<span
                      style={{this.at tick}}
                    >{{tick}}m</span>{{/each}}
                </div>
              </div>
              {{#each this.lanes key="name" as |lane|}}
                <div class="ts-lane">
                  <p><b>{{lane.name}}</b><small>{{lane.model}}</small></p>
                  <ul class="ts-track" aria-label={{lane.name}}>
                    {{#each lane.bars key="id" as |bar|}}
                      <li
                        class="ts-bar"
                        data-kind={{bar.kind}}
                        style={{bar.style}}
                        title={{bar.title}}
                      >
                        {{bar.label}}<span> {{bar.name}}</span>
                      </li>
                    {{/each}}
                  </ul>
                </div>
              {{/each}}
              {{#if this.hasStarted}}
                <div class="ts-lane ts-clock" aria-hidden="true">
                  <span></span>
                  <div class="ts-track"><i style={{this.at this.minute}}>now</i></div>
                </div>
              {{/if}}
            </div>
            {{#if this.isInfeasible}}
              <Callout @tone="bad" @title="No plan fits {{this.budgetText}}.">
                These rules cannot all be true. The cheapest plan with the two floors costs
                {{this.cheapest}}. The lanes show the last plan.
                <ul>
                  {{#each this.reasons key="key" as |reason|}}
                    <li><b>{{reason.name}}</b>: {{reason.text}}</li>
                  {{/each}}
                </ul>
                <div class="r ts-gap">
                  <Button @variant="outline" @size="sm" {{on "click" this.raiseBudget}}>
                    Raise the budget to $12
                  </Button>
                  <Button @variant="outline" @size="sm" {{on "click" this.permitSonnet}}>
                    Permit Sonnet on WI-4
                  </Button>
                </div>
              </Callout>
            {{else if this.failed}}
              <Callout
                @tone="warn"
                @title="WI-4 failed CI at minute {{this.fleet.now}}. The solver planned again in {{this.time}}."
              >
                Running and done work stayed fixed.
                {{this.movedText}}
                The run ends
                {{this.later}}
                min later.
                {{#if this.over}}
                  The fix puts the run
                  {{this.over}}
                  above the budget, the rule with the lowest priority.
                {{/if}}
              </Callout>
            {{else if this.waits}}
              <Callout
                @tone="warn"
                @title="Why the run takes {{this.length}} min, not {{this.withoutLock}}"
              >
                WI-4 and WI-6 both write
                <code>packages/spec/src/schema.ts</code>. WI-6 waits
                {{this.waits}}
                min for the lock.
                {{#unless this.hasStarted}}
                  <div class="r ts-gap">
                    <Button @variant="outline" @size="sm" {{on "click" this.splitFile}}>
                      Split the file
                    </Button>
                    <Button @variant="outline" @size="sm" {{on "click" this.pairItems}}>
                      Put both on one agent
                    </Button>
                  </div>
                {{/unless}}
              </Callout>
            {{else}}
              <Callout
                @tone="ok"
                @title="The run takes {{this.length}} min and costs {{this.costText}}."
              >
                {{#if this.fleet.pair}}
                  WI-6 runs after WI-4 on agent-1. The run is not shorter: the file still has one
                  writer at a time.
                {{else if this.fleet.lock}}
                  Each rule that is on holds.
                {{else}}
                  With two files, WI-4 and WI-6 can run at the same time.
                {{/if}}
              </Callout>
            {{/if}}
          </:default>
        </Card>
        <Card @title="Work items and model routing">
          <div style={{this.gridHeight}}>
            <LatticeGrid @data={{this.rows}} @label="Work items" @rowHeight={{34}} as |g|>
              <g.Column @id="item" @label="Item" @size={{124}} />
              <g.Column @id="files" @label="Files" @size={{216}}>
                <:cell as |c|><span class="mo">{{c.text}}</span></:cell>
              </g.Column>
              <g.Column @id="model" @label="Model" @size={{112}} />
              <g.Column @id="minutes" @label="Est." @align="end" @size={{52}} />
              <g.Column @id="pass" @label="Pass rate" @align="end" @size={{74}} />
              <g.Column @id="cost" @label="Cost" @align="end" @size={{60}} />
            </LatticeGrid>
          </div>
        </Card>
      </div>
      <div>
        <Card @title="Resources">
          {{#each this.meters key="name" as |meter|}}
            <div class="ts-meter" data-tone={{meter.tone}}>
              <span>{{meter.name}}</span>
              <Progress @value={{meter.percent}} aria-label={{meter.name}} />
              <span class="mo">{{meter.text}}</span>
            </div>
          {{/each}}
        </Card>
        <Card @title="Hard rules">
          <Table as |t|>
            <t.Body>
              <t.Row>
                <t.Cell>One agent holds a file at a time</t.Cell><t.Cell><Badge
                  >hard</Badge></t.Cell>
              </t.Row>
              <t.Row>
                <t.Cell>A stacked PR starts after its base</t.Cell><t.Cell><Badge
                  >hard</Badge></t.Cell>
              </t.Row>
              <t.Row>
                <t.Cell>No merge before CI is green</t.Cell><t.Cell><Badge>hard</Badge></t.Cell>
              </t.Row>
              <t.Row>
                <t.Cell>Touches <code>compile/</code> → Opus review</t.Cell>
                <t.Cell><Badge>p2</Badge></t.Cell>
              </t.Row>
            </t.Body>
          </Table>
        </Card>
        <Card @title="Guardrails (reactive rules)">
          <Table as |t|>
            <t.Body>
              <t.Row>
                <t.Cell>PR touches <code>auth/</code></t.Cell>
                <t.Cell>add <code>security-reviewer</code></t.Cell>
              </t.Row>
              <t.Row>
                <t.Cell>3rd CI failure on one item</t.Cell>
                <t.Cell>stop the agent, page a person</t.Cell>
              </t.Row>
              <t.Row>
                <t.Cell>Spend passes 90%</t.Cell><t.Cell>replan with cheaper models</t.Cell>
              </t.Row>
            </t.Body>
          </Table>
        </Card>
      </div>
    </div>
  </template>
}

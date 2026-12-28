// The model builder: the rules in priority order, the objectives in stages, and the solve panel.
// The model is a small copy of a catering plan. The solve is real, and it runs in this page.
import Component from '@glimmer/component'
import { tracked } from '@glimmer/tracking'
import type { TOC } from '@ember/component/template-only'
import { fn } from '@ember/helper'
import { on } from '@ember/modifier'
import { htmlSafe } from '@ember/template'
import {
  Badge,
  Button,
  Dialog,
  DropdownMenu,
  Switch,
  Table,
  ToggleGroup,
} from '@ember-joinery/ember'
import { Banner, Callout, Card, Head } from '../lib/parts.gts'
import { Planner, type Block } from '../lib/planner.ts'
import {
  ALDER,
  CLIENTS,
  DAYS,
  EXTRAS,
  FINCH,
  ORDERS,
  ROSA,
  type Extra,
  type Kitchen,
  type RuleText,
} from '../lib/week.ts'
import './models.css'

const JUNIPER: Kitchen = {
  name: 'Juniper',
  cuisine: 'Indian',
  color: '#4f5fa8',
  capacity: 3,
  price: 13,
  km: [3, 4, 2],
  closed: [],
}
const KITCHENS: readonly Kitchen[] = [
  { ...ALDER, capacity: 7 },
  { ...FINCH, capacity: 4, closed: [] },
  { ...ROSA, capacity: 4 },
  JUNIPER,
]
/** The case with no plan: two kitchens are closed from Monday to Wednesday. */
const SHORT = KITCHENS.map((kitchen, i) => (i < 2 ? kitchen : { ...kitchen, closed: [0, 1, 2] }))
const ON = ['one-per-meal', 'capacity', 'variety']
const MEALS = ORDERS.reduce((sum, { meals }) => sum + meals, 0)

const planner = (): Planner =>
  new Planner({
    kitchens: KITCHENS,
    clients: CLIENTS,
    on: ON,
    stages: week => [week.notFavourite, week.notLiked, week.cost, week.again, week.km],
  })

const STAGES: { name: string; sense: string; show: (score: number) => string }[] = [
  { name: 'Client favourites', sense: 'max', show: score => String(MEALS - score) },
  { name: 'Cuisine match', sense: 'max', show: score => String(MEALS - score) },
  { name: 'Lowest cost', sense: 'min', show: score => `$${score}` },
  { name: 'Fewest repeats', sense: 'min', show: String },
  { name: 'Shortest delivery', sense: 'min', show: score => `${score} km` },
]

const count = KITCHENS.length
const VARIABLES = [
  { name: 'assign', type: 'bool', index: 'meal × restaurant', count: ORDERS.length * count },
  { name: 'daily_meals', type: 'int 0..12', index: 'restaurant × day', count: count * DAYS.length },
  { name: 'cuisine_use', type: 'int', index: 'client × cuisine', count: CLIENTS.length * count },
]
const BOOLEANS = VARIABLES[0]!.count
const CONSTRAINTS = ORDERS.length + VARIABLES[1]!.count + VARIABLES[2]!.count

type Phase = 'idle' | 'solving' | 'improving' | 'optimal' | 'infeasible' | 'timeout'
const PHASES: { phase: Phase; next: string }[] = [
  { phase: 'idle', next: '→' },
  { phase: 'solving', next: '→' },
  { phase: 'improving', next: '→' },
  { phase: 'optimal', next: '|' },
  { phase: 'infeasible', next: '|' },
  { phase: 'timeout', next: '' },
]

interface Solve {
  time: string
  state: string
  tone: string
  runtime: string
  took: string
}
const SAMPLES: readonly Solve[] = [
  { time: '09:42', state: 'optimal', tone: 'ok', runtime: 'WASM', took: '4.8 s' },
  { time: '09:31', state: 'relaxed 3', tone: 'warn', runtime: 'Ruby', took: '6.1 s' },
  { time: 'Mon', state: 'timeout', tone: '', runtime: 'Node', took: '20.0 s' },
]

const calm = matchMedia('(prefers-reduced-motion: reduce)')
const wait = (ms: number) => new Promise(resolve => setTimeout(resolve, calm.matches ? 0 : ms))
const height = (value: number) => htmlSafe(`height:${value}%`)
const colour = (block: Block) => htmlSafe(block.left ? '' : `background:${block.color}`)
const took = (ms: number): string => (ms < 1 ? 'less than 1 ms' : `${Math.round(ms)} ms`)

const States: TOC<{ Args: { phase: Phase } }> = <template>
  <p class="ts-states" role="status" aria-label="The solve is {{@phase}}">
    {{#each PHASES key="phase" as |step|}}
      <span data-on={{if (isSame step.phase @phase) step.phase}}>{{step.phase}}</span><i
      >{{step.next}}</i>
    {{/each}}
  </p>
</template>
const isSame = (a: string, b: string): boolean => a === b

const RuleItem: TOC<{ Args: { rule: RuleText; planner: Planner } }> = <template>
  <li
    data-off={{unless (@planner.isOn @rule.key) "true"}}
    data-blamed={{if (@planner.isBlamed @rule.key) "true"}}
  >
    <span class="ts-priority">{{@rule.priority}}</span>
    <div>
      <b>{{@rule.name}}</b>
      {{#if @rule.hard}}<Badge>hard</Badge>{{/if}}
      <Badge class="mo">{{if @rule.hard "Benchdog" @rule.language}}</Badge>
      <code class="mo">{{@rule.code}}</code>
      {{#if (isSame @rule.key "capacity")}}
        <span class="ts-small">{{count}} restaurants × {{DAYS.length}} days</span>
      {{/if}}
    </div>
    {{#if @rule.hard}}
      <span class="ts-small">locked</span>
    {{else}}
      <Switch
        aria-label={{@rule.name}}
        @checked={{@planner.isOn @rule.key}}
        @onCheckedChange={{fn @planner.set @rule.key}}
      />
    {{/if}}
  </li>
</template>

const Week: TOC<{ Args: { planner: Planner } }> = <template>
  <div class="ts-week">
    {{#each @planner.days key="day" as |column|}}
      <div>
        <b>{{column.day}}</b>
        {{#each column.blocks key="client" as |block|}}
          <p style={{colour block}} data-left={{if block.left "true"}}>
            <b>{{block.label}}</b>{{block.text}}<small>{{block.client}}</small>
          </p>
        {{/each}}
      </div>
    {{/each}}
  </div>
</template>

export default class Models extends Component {
  variables = VARIABLES
  @tracked planner = planner()
  /** The state during the replay of a solve. After it, the planner has the state. */
  @tracked running: 'solving' | 'improving' | undefined
  @tracked shown = 0
  @tracked solves = SAMPLES
  #run = 0

  get phase(): Phase {
    if (this.running) return this.running
    const { state } = this.planner
    return state === 'relaxed' ? 'optimal' : state
  }

  is = (phase: Phase): boolean => this.phase === phase

  get isRelaxed(): boolean {
    return !this.running && this.planner.state === 'relaxed'
  }

  get more(): readonly Extra[] {
    return EXTRAS.filter(extra => !extra.opens && !this.planner.extras.includes(extra))
  }

  get better(): readonly (readonly number[])[] {
    return this.planner.result?.better ?? []
  }

  /** A bar for each better plan: the meals from a favourite restaurant. */
  get bars(): number[] {
    return this.better.slice(0, this.shown).map(scores => ((MEALS - scores[0]!) / MEALS) * 100)
  }

  get stages() {
    const { result, state } = this.planner
    const scores = state === 'optimal' || state === 'relaxed' ? result?.scores : undefined
    return STAGES.map(({ name, sense, show }, i) => ({
      number: i + 1,
      name,
      sense,
      score: scores && !this.running ? show(scores[i]!) : '—',
    }))
  }

  get relaxedNames(): string {
    return this.planner.names(this.planner.turnedOff).join(' and ')
  }

  get time(): string {
    return took(this.planner.result?.ms ?? 0)
  }

  get code(): string {
    const lines = this.planner.rules
      .filter(rule => this.planner.isOn(rule.key))
      .map(rule => {
        const hard = rule.hard ? ', hard: true' : ''
        return `  m.group('${rule.key}', { priority: ${rule.priority}${hard} }, …) // ${rule.code}`
      })
    return [
      "const plan = model('catering', (m) => {",
      "  const assign = m.bools('assign', meals, restaurants)",
      ...lines,
      '  m.stages([maximize(favourites), maximize(cuisineMatch), …])',
      '})',
    ].join('\n')
  }

  #log(state: string, tone: string): void {
    const time = new Date().toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })
    this.solves = [
      { time, state, tone, runtime: 'This page', took: this.time },
      ...this.solves,
    ].slice(0, 6)
  }

  /** Shows each better plan of the search, one after the other. The search itself is faster. */
  #replay = async (state: string, tone: string): Promise<void> => {
    const run = ++this.#run
    this.shown = 0
    this.running = 'solving'
    await wait(250)
    for (let i = 1; i <= this.better.length && run === this.#run; i++) {
      this.running = 'improving'
      this.shown = i
      await wait(140)
    }
    if (run !== this.#run) return
    this.running = undefined
    this.#log(state, tone)
  }

  solve = (): Promise<void> => {
    this.planner.solve()
    const { state } = this.planner
    return this.#replay(state, state === 'optimal' ? 'ok' : 'bad')
  }

  relax = (): Promise<void> => {
    const { planner } = this
    planner.relax()
    const off = planner.rules.filter(rule => planner.turnedOff.includes(rule.key))
    return this.#replay(`relaxed ${off.map(rule => rule.priority).join(', ')}`, 'warn')
  }

  infeasible = (): void => {
    this.#run++
    this.running = undefined
    this.planner = planner()
    this.planner.setKitchens(SHORT)
    this.planner.solve()
    this.#log('infeasible', 'bad')
  }

  relaxed = (): void => {
    this.infeasible()
    void this.relax()
  }

  reset = (): void => {
    this.#run++
    this.running = undefined
    this.planner = planner()
    this.solves = SAMPLES
  }

  <template>
    <Banner @title="Model builder, a mock-up">
      <:default>
        Change the rules, then press Solve, or open the infeasible case and relax it by priority. A
        small solver of this demo does the work, not CP-SAT. The older solves are samples.
      </:default>
      <:actions>
        <Button @variant="outline" @size="sm" {{on "click" this.infeasible}}>Infeasible</Button>
        <Button @variant="outline" @size="sm" {{on "click" this.relaxed}}>Relaxed</Button>
        <Button @variant="outline" @size="sm" {{on "click" this.reset}}>Reset</Button>
      </:actions>
    </Banner>
    <Head
      @crumb="Models / catering"
      @title="Weekly catering plan"
      @text="Each meal of each client gets one restaurant. The rules are in priority order: Truss relaxes the lowest priority first. The objectives run in stages, and each stage locks the score of the stage before it."
    />
    <div class="r ts-gap ts-under">
      <Badge data-tone="accent">spec v3</Badge>
      <Dialog as |dialog|>
        <Button @variant="outline" {{dialog.trigger}}>View as TypeScript</Button>
        <dialog.Content class="ts-dialog ts-wide">
          <dialog.Header>
            <dialog.Title>The same model in the TypeScript DSL</dialog.Title>
            <dialog.Description>A sketch of the model, with the rules that are on now.</dialog.Description>
          </dialog.Header>
          <pre class="ts-code">{{this.code}}</pre>
        </dialog.Content>
      </Dialog>
    </div>
    {{#let this.planner as |planner|}}
      <div class="ts-cols">
        <div>
          <Card @title="Rules, by priority">
            <:end>
              <DropdownMenu as |menu|>
                <Button
                  @variant="outline"
                  @size="sm"
                  disabled={{if this.more.length false true}}
                  {{menu.trigger}}
                >Add rule</Button>
                <menu.Content>
                  {{#each this.more key="key" as |extra|}}
                    <menu.Item @onSelect={{fn planner.add extra}}>{{extra.name}}</menu.Item>
                  {{/each}}
                </menu.Content>
              </DropdownMenu>
            </:end>
            <:default>
              <ol class="ts-ladder">
                {{#each planner.rules key="key" as |rule|}}
                  <RuleItem @rule={{rule}} @planner={{planner}} />
                {{/each}}
              </ol>
            </:default>
          </Card>
          <Card @title="Variables">
            <Table as |t|>
              <t.Header>
                <t.Row>
                  <t.Head>Name</t.Head><t.Head>Type</t.Head><t.Head>Index</t.Head><t.Head
                    class="n"
                  >Count</t.Head>
                </t.Row>
              </t.Header>
              <t.Body>
                {{#each this.variables key="name" as |variable|}}
                  <t.Row>
                    <t.Cell class="mo">{{variable.name}}</t.Cell><t.Cell>{{variable.type}}</t.Cell>
                    <t.Cell class="mo">{{variable.index}}</t.Cell><t.Cell
                      class="n"
                    >{{variable.count}}</t.Cell>
                  </t.Row>
                {{/each}}
              </t.Body>
            </Table>
          </Card>
          <Card @title="Objectives, in stages">
            <Table as |t|>
              <t.Header>
                <t.Row>
                  <t.Head>#</t.Head><t.Head>Stage</t.Head><t.Head>Sense</t.Head><t.Head
                    class="n"
                  >Locked score</t.Head>
                </t.Row>
              </t.Header>
              <t.Body>
                {{#each this.stages key="name" as |stage|}}
                  <t.Row>
                    <t.Cell>{{stage.number}}</t.Cell><t.Cell>{{stage.name}}</t.Cell>
                    <t.Cell>{{stage.sense}}</t.Cell><t.Cell class="n">{{stage.score}}</t.Cell>
                  </t.Row>
                {{/each}}
              </t.Body>
            </Table>
          </Card>
        </div>
        <div>
          <Card @title="Solve">
            <:end>
              <ToggleGroup @type="single" @value="page" @spacing={{0}} aria-label="Runtime" as |g|>
                <g.Item @value="page">This page</g.Item>
                <g.Item @value="node" @disabled={{true}}>Node</g.Item>
                <g.Item @value="ruby" @disabled={{true}}>Ruby</g.Item>
              </ToggleGroup>
            </:end>
            <:default>
              <div class="ts-pad">
                <States @phase={{this.phase}} />
                {{#if (this.is "idle")}}
                  <p class="ts-small ts-lead">
                    The model is small, so it fits in this page:
                    {{BOOLEANS}}
                    booleans,
                    {{CONSTRAINTS}}
                    constraints.
                  </p>
                  <Button {{on "click" this.solve}}>Solve</Button>
                {{else if this.running}}
                  <p class="ts-lead">A replay of the search. Each bar is a better plan.</p>
                  <div class="ts-spark" aria-hidden="true">
                    {{#each this.bars key="@index" as |bar|}}<span
                        style={{height bar}}
                      ></span>{{/each}}
                  </div>
                {{/if}}
              </div>
              {{#if (this.is "infeasible")}}
                <Callout @tone="bad" @title="No plan with these rules on.">
                  The groups below cannot all be true. Take one away, and the others have a plan.
                  <ul>
                    {{#each planner.rules key="key" as |rule|}}
                      {{#if (planner.isBlamed rule.key)}}
                        <li><b>{{rule.priority}} {{rule.name}}</b>{{if rule.hard " (hard)"}}:
                          {{rule.why}}</li>
                      {{/if}}
                    {{/each}}
                  </ul>
                </Callout>
              {{/if}}
              {{#if this.isRelaxed}}
                <Callout
                  @tone="warn"
                  @title="Plan found with {{planner.turnedOff.length}} group off."
                >
                  The solver turned off
                  <b>{{this.relaxedNames}}</b>, the lowest priority that frees the plan.
                  {{planner.effects}}
                </Callout>
              {{else if (this.is "optimal")}}
                <dl class="ts-kv">
                  <dt>Status</dt><dd><Badge data-tone="ok">optimal</Badge> all 5 stages</dd>
                  <dt>Time</dt><dd>{{this.time}}, {{planner.result.steps}} steps</dd>
                  <dt>Plan</dt><dd>{{CLIENTS.length}} clients, {{MEALS}} meals</dd>
                  <dt>Runtime</dt><dd>the demo solver, in this page</dd>
                </dl>
              {{/if}}
              {{#unless (this.is "idle")}}
                {{#unless this.running}}
                  <div class="r ts-gap ts-pad">
                    {{#if (this.is "infeasible")}}
                      <Button {{on "click" this.relax}}>Relax by priority</Button>
                    {{/if}}
                    <Dialog as |dialog|>
                      <Button @variant="outline" {{dialog.trigger}}>
                        {{if (this.is "infeasible") "Open the nearest plan" "Open the plan"}}
                      </Button>
                      <dialog.Content class="ts-dialog ts-wide">
                        <dialog.Header>
                          <dialog.Title>Weekly catering plan</dialog.Title>
                          <dialog.Description>
                            {{if planner.effects planner.effects "Each meal has a restaurant."}}
                          </dialog.Description>
                        </dialog.Header>
                        <Week @planner={{planner}} />
                      </dialog.Content>
                    </Dialog>
                    <Button @variant="outline" {{on "click" this.solve}}>Solve again</Button>
                  </div>
                {{/unless}}
              {{/unless}}
            </:default>
          </Card>
          <Card @title="Solves of this model">
            <Table as |t|>
              <t.Body>
                {{#each this.solves as |solve|}}
                  <t.Row>
                    <t.Cell class="mo">{{solve.time}}</t.Cell>
                    <t.Cell><Badge data-tone={{solve.tone}}>{{solve.state}}</Badge></t.Cell>
                    <t.Cell class="m">{{solve.runtime}}</t.Cell>
                    <t.Cell class="n">{{solve.took}}</t.Cell>
                  </t.Row>
                {{/each}}
              </t.Body>
            </Table>
          </Card>
        </div>
      </div>
    {{/let}}
  </template>
}

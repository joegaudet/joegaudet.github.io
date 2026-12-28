// The pipeline editor: the steps on a Spline graph. The solver picks one variant for each step
// inside the budgets. With 2 GB of GPU memory there is no plan, and the graph shows the conflict.
import Component from '@glimmer/component'
import { tracked } from '@glimmer/tracking'
import type { TOC } from '@ember/component/template-only'
import { fn } from '@ember/helper'
import { on } from '@ember/modifier'
import { htmlSafe } from '@ember/template'
import { Badge, Button, Progress, ToggleGroup } from '@ember-joinery/ember'
import { LatticeGrid } from '@ember-lattice/ember'
import '@ember-lattice/theme/lattice.css'
import { updateNodes, type NodeChange } from '@spline-ts/core'
import { Flow, Handle, type Edge, type Node, type NodeProps } from '@spline-ts/ember'
import { Banner, Callout, Card, Head } from '../lib/parts.gts'
import { conflict, solve, type Plan } from '../lib/solver.ts'
import {
  ALL_RULES,
  ENCODE,
  STEPS,
  cost,
  gpu,
  pipeline,
  quality,
  time,
  type Budgets,
  type StepModel,
} from '../lib/media.ts'
import './pipelines.css'

interface StepData extends Record<string, unknown> {
  step: StepModel
  variant: string
  isBad: boolean
}
type StepNode = Node<StepData, 'step'>

/** The place and the width of each step, as in the mock-up. */
const SIZE: Record<string, [x: number, y: number, width: number]> = {
  ingest: [8, 38, 104],
  decode: [149, 38, 112],
  thumbnail: [304, 23, 112],
  upscale: [304, 104, 112],
  encode: [461, 67, 119],
  publish: [490, 164, 105],
}
/** A phone: the graph goes down. */
const NARROW_SIZE: typeof SIZE = {
  ingest: [113, 10, 104],
  decode: [109, 72, 112],
  thumbnail: [24, 136, 112],
  upscale: [194, 136, 112],
  encode: [105, 200, 119],
  publish: [112, 262, 105],
}
const narrow = matchMedia('(max-width: 900px)').matches
const PLACES = narrow ? NARROW_SIZE : SIZE
const width = (id: string) => htmlSafe(`width:${SIZE[id]![2]}px`)

const StepBox: TOC<{ Args: NodeProps<StepNode> }> = <template>
  <div class="ts-step" style={{width @data.step.id}} data-bad={{if @data.isBad "true"}}>
    <p class="r sb"><b>{{@data.step.name}}</b><small>{{@data.step.unit}}</small></p>
    <code>{{@data.variant}}</code>
  </div>
  <Handle @type="target" @position="left" @id="in" />
  <Handle @type="source" @position="right" @id="out" />
  <Handle @type="target" @position="top" @id="top" />
  <Handle @type="source" @position="bottom" @id="down" />
</template>

const nodeTypes = { step: StepBox }
const edge = (source: string, target: string): Edge => ({
  id: `${source}-${target}`,
  source,
  target,
  sourceHandle: narrow ? 'down' : 'out',
  targetHandle: narrow ? 'top' : 'in',
})
const EDGES: Edge[] = [
  edge('ingest', 'decode'),
  edge('decode', 'thumbnail'),
  edge('decode', 'upscale'),
  edge('thumbnail', 'encode'),
  edge('upscale', 'encode'),
  { ...edge('encode', 'publish'), sourceHandle: 'down', targetHandle: 'top' },
]
const NORMAL: Budgets = { time: 1.2, cost: 0.004, gpu: 4, floor: 0.8 }

export default class Pipelines extends Component {
  viewport = { x: 0, y: 0, zoom: narrow ? Math.min(1.4, (window.innerWidth - 26) / 330) : 1 }
  edges = EDGES
  @tracked budgets = NORMAL
  @tracked cpuEncode = false
  @tracked selected = 'upscale'
  @tracked plan: Plan = []
  @tracked blame: readonly string[] = []
  @tracked note = ''
  @tracked nodes: StepNode[] = STEPS.map(step => ({
    id: step.id,
    type: 'step',
    position: { x: PLACES[step.id]![0], y: PLACES[step.id]![1] },
    data: { step, variant: '', isBad: false },
    selected: step.id === 'upscale',
  }))

  constructor(owner: unknown, args: object) {
    super(owner as never, args)
    this.#update()
  }

  #update(): string {
    const model = pipeline(this.budgets)
    const rules = new Set<string>(
      ALL_RULES.filter(rule => rule !== 'gpu-encode' || !this.cpuEncode),
    )
    const result = solve(model, rules)
    this.blame = conflict(model, rules)
    // With no plan, show the one that needs the least GPU memory above the budget.
    const nearest = new Set([...rules].filter(rule => rule !== 'gpu'))
    const plan = result.plan ?? solve(model, nearest).plan ?? []
    this.plan = plan
    this.nodes = STEPS.map((step, i) => {
      const variant = step.variants[plan[i]!]!
      const isBad = !result.plan && variant.gpu > 0
      const text = isBad ? `${variant.name} · ${variant.gpu} GB` : variant.name
      const node = this.nodes[i]!
      return { ...node, data: { step, variant: text, isBad } }
    })
    const ms = result.ms < 1 ? 'less than 1 ms' : `${Math.round(result.ms)} ms`
    return `${result.plan ? 'Solved' : 'No plan'}: ${result.steps} steps, ${ms}`
  }

  solve = (): void => {
    this.note = this.#update()
  }

  setGpu = (value: string): void => {
    if (!value) return
    this.budgets = { ...this.budgets, gpu: Number(value) }
    this.solve()
  }

  lowerFloor = (): void => {
    this.budgets = { ...this.budgets, floor: 0.65 }
    this.solve()
  }

  permitCpu = (): void => {
    this.cpuEncode = true
    this.solve()
  }

  tight = (): void => this.setGpu('2')

  reset = (): void => {
    this.budgets = NORMAL
    this.cpuEncode = false
    this.#update()
    this.select('upscale')
    this.note = ''
  }

  select = (id: string): void => {
    this.selected = id
    this.nodes = this.nodes.map(node => ({ ...node, selected: node.id === id }))
  }

  onNodesChange = (changes: NodeChange<StepNode>[]): void => {
    this.nodes = updateNodes(this.nodes, changes).slice()
    const picked = this.nodes.find(node => node.selected)
    if (picked) this.selected = picked.id
  }

  isPicked = (id: string): 'true' | 'false' => (this.selected === id ? 'true' : 'false')

  get gpuValue(): string {
    return String(this.budgets.gpu)
  }

  get hasPlan(): boolean {
    return this.blame.length === 0
  }

  get step(): StepModel {
    return STEPS.find(step => step.id === this.selected) ?? STEPS[ENCODE]!
  }

  get title(): string {
    return `Step: ${this.step.name}`
  }

  get rule(): string {
    const isFree = this.cpuEncode && this.step === STEPS[ENCODE]
    return isFree ? 'a CPU encode is permitted' : (this.step.rule ?? '')
  }

  get rows() {
    const index = STEPS.indexOf(this.step)
    return this.step.variants.map((item, i) => ({
      variant: this.plan[index] === i ? `${item.name} ✓` : item.name,
      time: `${item.time} s`,
      gpu: item.gpu ? `${item.gpu} GB` : '0',
      quality: item.quality.toFixed(2),
      isChosen: this.plan[index] === i,
    }))
  }

  get count(): string {
    return this.rows.length === 1 ? '1 variant' : `${this.rows.length} variants`
  }

  get gridHeight() {
    return htmlSafe(`height:${34 * (this.rows.length + 1)}px`)
  }

  get meters() {
    const { plan, budgets } = this
    const memory = Number(gpu(plan).toFixed(1))
    const good = quality(plan)
    return [
      {
        name: 'Time per item',
        value: time(plan) / budgets.time,
        text: `${time(plan).toFixed(2)} / ${budgets.time} s`,
        tone: '',
      },
      {
        name: 'Cost per item',
        value: cost(plan) / budgets.cost,
        text: `$${cost(plan).toFixed(4)}`,
        tone: '',
      },
      {
        name: 'GPU memory',
        value: memory / budgets.gpu,
        text: `${memory} / ${budgets.gpu} GB`,
        tone: memory > budgets.gpu ? 'bad' : '',
      },
      {
        name: 'Quality (min)',
        value: good,
        text: `${good.toFixed(2)} ≥ ${budgets.floor}`,
        tone: 'warn',
      },
    ].map(meter => ({ ...meter, value: Math.min(100, meter.value * 100) }))
  }

  <template>
    <Banner @title="Pipeline editor, on a Spline graph">
      <:default>
        The solver picks one variant for each step. Make the GPU budget tight to see the conflict on
        the graph. A small demo solver does the work, and the numbers are samples.
      </:default>
      <:actions>
        <Button @variant="outline" @size="sm" {{on "click" this.tight}}>Tight GPU budget</Button>
        <Button @variant="outline" @size="sm" {{on "click" this.reset}}>Reset</Button>
      </:actions>
    </Banner>
    <Head
      @crumb="Pipelines / media"
      @title="Video upload pipeline"
      @text="Each step has variants with a cost, a time, a quality and a resource need. Truss picks the variants that give the best quality inside the budgets. The render is the demo: the same model fits ETL, CI and AI steps."
    >
      <ToggleGroup
        @type="single"
        @value={{this.gpuValue}}
        @onValueChange={{this.setGpu}}
        @spacing={{0}}
        aria-label="GPU budget"
        as |g|
      >
        <g.Item @value="4">GPU 4 GB</g.Item>
        <g.Item @value="2">GPU 2 GB</g.Item>
      </ToggleGroup>
      <Button {{on "click" this.solve}}>Solve</Button>
    </Head>
    <div class="ts-cols">
      <div>
        <Card @title="Graph">
          <:end><span class="ts-small">Drag a step. Click a step to see its variants.</span></:end>
          <:default>
            <div class="ts-graph" data-conflict={{unless this.hasPlan "true"}}>
              <Flow
                @nodes={{this.nodes}}
                @edges={{this.edges}}
                @nodeTypes={{nodeTypes}}
                @defaultViewport={{this.viewport}}
                @onNodesChange={{this.onNodesChange}}
                @nodesConnectable={{false}}
                @zoomOnScroll={{false}}
                @zoomOnDoubleClick={{false}}
                @panOnDrag={{false}}
                @ariaLabel="Pipeline graph"
                as |flow|
              ><flow.Background @variant="dots" /></Flow>
            </div>
            {{#unless this.hasPlan}}
              <Callout @tone="bad" @title="No variant of Encode fits.">
                Upscale
                <code>esrgan-x2</code>
                is the smallest one for the quality floor of
                {{this.budgets.floor}}, and it takes 1.6 GB. Encode
                <code>av1-gpu</code>
                needs 0.8 GB. The budget is
                {{this.budgets.gpu}}
                GB.
                <div class="r ts-gap">
                  <Button @variant="outline" @size="sm" {{on "click" this.lowerFloor}}>
                    Lower the quality floor to 0.65
                  </Button>
                  <Button @variant="outline" @size="sm" {{on "click" this.permitCpu}}>
                    Permit a CPU encode
                  </Button>
                </div>
              </Callout>
            {{/unless}}
          </:default>
        </Card>
        <Card @title="Budgets">
          <:end><span class="ts-small" role="status">{{this.note}}</span></:end>
          <:default>
            {{#each this.meters key="name" as |meter|}}
              <div class="ts-meter" data-tone={{meter.tone}}>
                <span>{{meter.name}}</span>
                <Progress @value={{meter.value}} aria-label={{meter.name}} />
                <span class="mo">{{meter.text}}</span>
              </div>
            {{/each}}
          </:default>
        </Card>
      </div>
      <div>
        <Card @title={{this.title}}>
          <:end><Badge>{{this.count}}</Badge></:end>
          <:default>
            <div style={{this.gridHeight}}>
              <LatticeGrid @data={{this.rows}} @label="Variants" @rowHeight={{34}} as |g|>
                <g.Column @id="variant" @label="Variant" @size={{136}}>
                  <:cell as |c|>
                    <span
                      class="mo"
                      data-chosen={{if c.data.isChosen "true"}}
                    >{{c.data.variant}}</span>
                  </:cell>
                </g.Column>
                <g.Column @id="time" @label="Time" @align="end" @size={{68}} />
                <g.Column @id="gpu" @label="GPU" @align="end" @size={{72}} />
                <g.Column @id="quality" @label="Quality" @align="end" @size={{74}} />
              </LatticeGrid>
            </div>
            <dl class="ts-kv">
              <dt>Needs</dt><dd>capability <code>{{this.step.needs}}</code></dd>
              {{#if this.rule}}<dt>Rule</dt><dd><code>{{this.rule}}</code></dd>{{/if}}
            </dl>
            <div class="r ts-gap ts-pad">
              <Button
                @variant="outline"
                @size="sm"
                aria-pressed={{this.isPicked "upscale"}}
                {{on "click" (fn this.select "upscale")}}
              >Upscale</Button>
              <Button
                @variant="outline"
                @size="sm"
                aria-pressed={{this.isPicked "encode"}}
                {{on "click" (fn this.select "encode")}}
              >Encode</Button>
            </div>
          </:default>
        </Card>
        <Card @title="Objective">
          <dl class="ts-kv">
            <dt>1</dt><dd>max quality</dd>
            <dt>2</dt><dd>min cost per item</dd>
            <dt>3</dt><dd>min time per item</dd>
          </dl>
        </Card>
      </div>
    </div>
  </template>
}

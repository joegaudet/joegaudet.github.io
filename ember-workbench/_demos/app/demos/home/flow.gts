// The automation under the orders: a Spline flow. It runs when a person approves an order.
import Component from '@glimmer/component'
import { tracked } from '@glimmer/tracking'
import { htmlSafe } from '@ember/template'
import type { TOC } from '@ember/component/template-only'
import type Owner from '@ember/owner'
import { updateEdges, updateNodes, type EdgeChange, type NodeChange } from '@spline-ts/core'
import { Flow, Handle, type Edge, type Node, type NodeProps } from '@spline-ts/ember'
import type { Desk, OrderRecord } from './store.ts'

interface StepData extends Record<string, unknown> {
  icon: string
  color: string
  title: string
  detail: string
  width: number
  status?: 'running' | 'done'
}
type Step = Node<StepData, 'desk'>

const look = (data: StepData) => htmlSafe(`width: ${data.width}px`)
const back = (data: StepData) => htmlSafe(`background: ${data.color}`)

/** On a phone the flow goes in two columns, so that the four steps are in the window. */
const isNarrow = matchMedia('(width <= 860px)').matches
const IN = isNarrow ? 'top' : 'left'
const OUT = isNarrow ? 'bottom' : 'right'

const StepNode: TOC<{ Args: NodeProps<Step> }> = <template>
  <div class="od-step" style={{look @data}} data-status={{@data.status}}>
    <span class="od-step-icon" style={{back @data}} aria-hidden="true">{{@data.icon}}</span>
    <span class="od-step-text"><b>{{@data.title}}</b><span class="mo">{{@data.detail}}</span></span>
  </div>
  {{#if @data.in}}<Handle @type="target" @position={{IN}} />{{/if}}
  {{#if @data.out}}<Handle @type="source" @position={{OUT}} />{{/if}}
</template>

const nodeTypes = { desk: StepNode }

const step = (
  id: string,
  [x, y]: [number, number],
  width: number,
  [icon, color, title, detail]: [string, string, string, string],
  ports: { in?: boolean; out?: boolean },
): Step => ({
  id,
  type: 'desk',
  position: { x, y },
  data: { icon, color, title, detail, width, ...ports },
})

const NODES = (): Step[] => [
  step('ok', [20, 118], 146, ['OK', '#2f6fd0', 'Approved', 'order'], { out: true }),
  step('if', [196, 118], 126, ['IF', '#a65713', 'In stock', 'boards'], { in: true, out: true }),
  step('cut', [354, 64], 132, ['CL', '#178277', 'Cut list', 'print'], { in: true }),
  step('buy', [354, 178], 132, ['PO', '#8558ea', 'Buy oak', 'email'], { in: true }),
]
const EDGES = (): Edge[] => [
  { id: 'e1', source: 'ok', target: 'if' },
  { id: 'e2', source: 'if', target: 'cut' },
  { id: 'e3', source: 'if', target: 'buy' },
]

const NARROW: Record<string, [number, number]> = {
  ok: [20, 70],
  if: [196, 170],
  cut: [20, 290],
  buy: [196, 370],
}
const start = (): Step[] =>
  NODES().map(node => {
    const [x, y] = (isNarrow && NARROW[node.id]) || [node.position.x, node.position.y]
    return { ...node, position: { x, y } }
  })

const calm = matchMedia('(prefers-reduced-motion: reduce)')
const wait = (ms: number) => new Promise(done => setTimeout(done, calm.matches ? 0 : ms))
const viewport = { x: 0, y: 0, zoom: 1 }

export default class Automation extends Component<{ Args: { desk: Desk } }> {
  @tracked nodes = start()
  @tracked edges = EDGES()
  @tracked result = ''
  #run = 0

  constructor(owner: Owner, args: { desk: Desk }) {
    super(owner, args)
    args.desk.onApproved = order => void this.run(order)
  }

  onNodesChange = (changes: NodeChange<Step>[]): void => {
    this.nodes = updateNodes(this.nodes, changes)
  }

  onEdgesChange = (changes: EdgeChange<Edge>[]): void => {
    this.edges = updateEdges(this.edges, changes)
  }

  #mark(id: string, status: StepData['status'], detail?: string): void {
    this.nodes = this.nodes.map(node =>
      node.id === id
        ? { ...node, data: { ...node.data, status, ...(detail === undefined ? {} : { detail }) } }
        : node,
    )
  }

  #flow(id: string | null): void {
    this.edges = this.edges.map(edge => ({ ...edge, animated: edge.id === id }))
  }

  async run(order: OrderRecord): Promise<void> {
    const run = ++this.#run
    const hasStock = this.args.desk.hasStock(order)
    // The places stay: a person can move the steps.
    const first = NODES()
    this.nodes = this.nodes.map((node, i) => ({
      ...node,
      data:
        node.id === 'buy'
          ? { ...first[i]!.data, title: `Buy ${order.wood.toLowerCase()}` }
          : first[i]!.data,
    }))
    this.result = ''
    const path = [
      ['ok', null, String(order.id)],
      ['if', 'e1', hasStock ? 'yes' : 'no'],
      hasStock ? ['cut', 'e2', 'ready'] : ['buy', 'e3', 'drafted'],
    ] as const
    for (const [id, edge, detail] of path) {
      this.#flow(edge)
      this.#mark(id!, 'running')
      await wait(700)
      if (run !== this.#run) return
      this.#mark(id!, 'done', detail!)
    }
    this.#flow(null)
    this.result = hasStock
      ? `The cut list for ${order.id} is ready.`
      : `There is not enough ${order.wood.toLowerCase()} for ${order.id}, so an email to buy it is ready.`
  }

  <template>
    <section class="od-flow" aria-label="Automation">
      <Flow
        @nodes={{this.nodes}}
        @edges={{this.edges}}
        @nodeTypes={{nodeTypes}}
        @defaultViewport={{viewport}}
        @onNodesChange={{this.onNodesChange}}
        @onEdgesChange={{this.onEdgesChange}}
        @zoomOnScroll={{false}}
        @panOnDrag={{false}}
        @nodesConnectable={{false}}
        @ariaLabel="When an order is approved"
        as |flow|
      >
        <flow.Background @variant="dots" @gap={{22}} />
        <p class="od-flow-title">When an order is approved</p>
        <p class="od-flow-result" role="status">{{this.result}}</p>
      </Flow>
    </section>
  </template>
}

// The chart of the plan: a small Spline flow. A state is a button that gets a test, or loses it.
import type { TOC } from '@ember/component/template-only'
import {
  BaseEdge,
  Flow,
  Handle,
  type Edge,
  type EdgeProps,
  type Node,
  type NodeProps,
} from '@spline-ts/ember'

type State = Node<{ label: string; reached: boolean }, 'state'>

export const STATES = ['Idle', 'Loading', 'Done', 'Failed']

const StateNode: TOC<{ Args: NodeProps<State> }> = <template>
  <button
    type="button"
    class="sk-state"
    data-spline-action="test"
    aria-pressed={{if @data.reached "true" "false"}}
    aria-label="{{@data.label}}: {{if @data.reached 'a test reaches it' 'no test'}}"
  >{{@data.label}}</button>
  <Handle @type="target" @position="left" @id="left" />
  <Handle @type="target" @position="top" @id="top" />
  <Handle @type="source" @position="right" @id="right" />
  <Handle @type="source" @position="bottom" @id="bottom" />
</template>

/** A straight line that ends in an arrow, to the right or down. */
const line = (x: number, y: number, x2: number, y2: number): string =>
  y === y2 ? `M${x} ${y}H${x2 - 8}` : `M${x} ${y}V${y2 - 8}`
const head = (y: number, x2: number, y2: number): string =>
  y === y2 ? `M${x2 - 8} ${y2 - 5}l8 5l-8 5Z` : `M${x2 - 5} ${y2 - 8}l5 8l5 -8Z`

const ArrowEdge: TOC<{ Element: Element; Args: EdgeProps<Edge> }> = <template>
  <BaseEdge @path={{line @sourceX @sourceY @targetX @targetY}} ...attributes />
  <path class="sk-arrow" d={{head @sourceY @targetX @targetY}} />
</template>

const nodeTypes = { state: StateNode }
const edgeTypes = { arrow: ArrowEdge }
const PLACES = [
  [16, 33],
  [149, 33],
  [281, 33],
  [149, 107],
] as const

const nodesFor = (reached: ReadonlySet<string>): State[] =>
  STATES.map((label, index) => ({
    id: label,
    type: 'state',
    position: { x: PLACES[index]![0], y: PLACES[index]![1] },
    data: { label, reached: reached.has(label) },
  }))

const edge = (source: string, target: string, from: string, to: string): Edge => ({
  id: `${source}-${target}`,
  source,
  target,
  sourceHandle: from,
  targetHandle: to,
  type: 'arrow',
})
const EDGES = [
  edge('Idle', 'Loading', 'right', 'left'),
  edge('Loading', 'Done', 'right', 'left'),
  edge('Loading', 'Failed', 'bottom', 'top'),
]
const viewport = { x: 0, y: 0, zoom: 1 }

const Chart: TOC<{
  Args: { reached: ReadonlySet<string>; onToggle: (action: string, state: string | null) => void }
}> = <template>
  <div class="cd sk-chart">
    <Flow
      @nodes={{nodesFor @reached}}
      @edges={{EDGES}}
      @nodeTypes={{nodeTypes}}
      @edgeTypes={{edgeTypes}}
      @defaultViewport={{viewport}}
      @nodesDraggable={{false}}
      @nodesConnectable={{false}}
      @elementsSelectable={{false}}
      @panOnDrag={{false}}
      @zoomOnScroll={{false}}
      @zoomOnPinch={{false}}
      @zoomOnDoubleClick={{false}}
      @onAction={{@onToggle}}
      @ariaLabel="The states of the machine"
      as |flow|
    ><flow.Background @variant="dots" /></Flow>
  </div>
</template>

export default Chart

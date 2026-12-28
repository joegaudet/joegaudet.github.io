// The first thing on the Spline site: a workflow editor. Drag a step from the palette, connect two
// ports, lay out, undo, and run the flow.
import Component from '@glimmer/component'
import { tracked } from '@glimmer/tracking'
import { fn } from '@ember/helper'
import { on } from '@ember/modifier'
import { Button } from '@ember-joinery/ember'
import { Flow, Palette, type Edge, type FitViewOptions, type FlowApi } from '@spline-ts/ember'
import {
  addEdge,
  updateEdges,
  updateNodes,
  type Connection,
  type EdgeChange,
  type NodeChange,
} from '@spline-ts/core'
import Frame from '../../shared/frame.gts'
import {
  PALETTE,
  initialEdges,
  initialSteps,
  isValidConnection,
  runOrder,
  type RunStatus,
  type Step,
} from './model.ts'
import StepNode from './step.gts'
import './style.css'

const nodeTypes = { step: StepNode }
const calm = matchMedia('(prefers-reduced-motion: reduce)')
const wait = (ms: number) => new Promise(resolve => setTimeout(resolve, calm.matches ? 0 : ms))
/** The first view is the one of the drawing: no zoom and no move. */
const viewport = { x: 0, y: 0, zoom: 1 }

export default class SplineDemo extends Component {
  narrow = matchMedia('(width <= 760px)').matches
  palette = PALETTE.map(({ description: _, ...item }) => item)
  @tracked nodes: Step[] = initialSteps(this.narrow)
  @tracked edges: Edge[] = initialEdges()
  @tracked running = false

  onNodesChange = (changes: NodeChange<Step>[]): void => {
    this.nodes = updateNodes(this.nodes, changes)
  }

  onEdgesChange = (changes: EdgeChange<Edge>[]): void => {
    this.edges = updateEdges(this.edges, changes)
  }

  onConnect = (connection: Connection): void => {
    const id = `e-${connection.source}-${connection.sourceHandle}-${connection.target}`
    this.edges = addEdge({ ...connection, id }, this.edges)
  }

  isValid = (connection: Connection): boolean => isValidConnection(this.nodes, connection)

  #status(ids: readonly string[], status: RunStatus): void {
    this.nodes = this.nodes.map(node =>
      ids.includes(node.id) ? { ...node, data: { ...node.data, status } } : node,
    )
  }

  #animate(sources: readonly string[], animated: boolean): void {
    this.edges = this.edges.map(edge =>
      sources.includes(edge.source) ? { ...edge, animated } : edge,
    )
  }

  run = async (): Promise<void> => {
    if (this.running) return
    this.running = true
    const all = this.nodes.map(node => node.id)
    this.#status(all, 'idle')
    for (const wave of runOrder(this.nodes, this.edges)) {
      // The total of order 1042 is more than $500, so the run does not go through "false".
      const steps = wave.filter(id => id !== 'tag')
      this.#status(steps, 'running')
      this.#animate(steps, true)
      await wait(650)
      this.#status(steps, 'done')
    }
    this.#animate(all, false)
    this.running = false
  }

  layout = async (flow: FlowApi<Step>): Promise<void> => {
    const [{ layout }, { elk }] = await Promise.all([
      import('@spline-ts/layout'),
      import('@spline-ts/layout/elk'),
    ])
    const direction = this.narrow ? 'DOWN' : 'RIGHT'
    const spacing = { node: 40, layer: 70 }
    await flow.applyLayout(
      await layout(this.nodes, this.edges, { engine: elk, direction, spacing }),
    )
    const padding: FitViewOptions['padding'] = this.narrow
      ? { top: '70px', left: '16px', right: '16px', bottom: '16px' }
      : { top: '70px', left: '190px', right: '24px', bottom: '130px' }
    // The flow gets the new places with the next frame.
    await new Promise(requestAnimationFrame)
    await flow.fitView({ duration: calm.matches ? 0 : 300, maxZoom: 1, padding })
  }

  <template>
    <Frame @a="#db2f80" @at="#eb8db9" @label="A workflow editor" class="wf">
      <Flow
        @nodes={{this.nodes}}
        @edges={{this.edges}}
        @nodeTypes={{nodeTypes}}
        @defaultViewport={{viewport}}
        @onNodesChange={{this.onNodesChange}}
        @onEdgesChange={{this.onEdgesChange}}
        @onConnect={{this.onConnect}}
        @isValidConnection={{this.isValid}}
        @helperLines={{true}}
        @zoomOnScroll={{false}}
        @ariaLabel="Workflow editor"
        as |flow|
      >
        <flow.Background @variant="dots" />
        <Palette @flow={{flow}} @items={{this.palette}} @label="Steps" />
        <div class="a r wf-bar" role="toolbar" aria-label="Workflow">
          <Button @size="sm" disabled={{this.running}} {{on "click" this.run}}>Run</Button>
          <Button @size="sm" @variant="outline" {{on "click" (fn this.layout flow)}}>Lay out</Button>
          <Button
            @size="sm"
            @variant="outline"
            disabled={{if flow.canUndo false true}}
            {{on "click" flow.undo}}
          >Undo</Button>
        </div>
        <flow.MiniMap @position="bottom-right" @pannable={{true}} @width={{146}} @height={{80}} />
      </Flow>
    </Frame>
  </template>
}

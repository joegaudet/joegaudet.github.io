// The stacks as a graph: a Spline flow. An arrow goes from a pull request to the one that it is on.
import Component from '@glimmer/component'
import type { TOC } from '@ember/component/template-only'
import { Flow, Handle, type Edge, type Node, type NodeProps } from '@spline-ts/ember'
import type { NodeChange } from '@spline-ts/core'
import type { Board, PullRequest } from './stacks.ts'

type PrNode = Node<{ pr: PullRequest | null; name: string; [key: string]: unknown }, 'pr'>

const PrStep: TOC<{ Args: NodeProps<PrNode> }> = <template>
  {{#if @data.pr}}
    <div class="kn-node" data-tone={{@data.pr.tone}}>
      <b>#{{@data.pr.number}}</b><span>{{@data.pr.title}}</span>
    </div>
    <Handle @type="target" @position="top" />
  {{else}}
    <div class="kn-node kn-main"><b>{{@data.name}}</b></div>
  {{/if}}
  <Handle @type={{if @data.pr "source" "target"}} @position={{if @data.pr "bottom" "top"}} />
</template>

const nodeTypes = { pr: PrStep }
const viewport = { x: 0, y: 0, zoom: 1 }

export default class Graph extends Component<{ Args: { board: Board } }> {
  get nodes(): PrNode[] {
    const { stacks, selected } = this.args.board
    const wide = innerWidth > 760
    return stacks.flatMap((stack, column) => {
      const x = wide ? 40 + column * 330 : 12 + column * 180
      const top = 24
      const prs = stack.prs.map((pr, row) => ({
        id: `pr-${pr.number}`,
        type: 'pr' as const,
        position: { x, y: top + row * 88 },
        selected: pr === selected,
        data: { pr, name: stack.name },
      }))
      const main = {
        id: `main-${column}`,
        type: 'pr' as const,
        position: { x, y: top + stack.prs.length * 88 },
        data: { pr: null, name: 'main' },
      }
      return [...prs, main]
    })
  }

  get edges(): Edge[] {
    return this.args.board.stacks.flatMap((stack, column) =>
      stack.prs.map((pr, row) => {
        const below = stack.prs[row + 1]
        return {
          id: `e-${pr.number}`,
          source: `pr-${pr.number}`,
          target: below ? `pr-${below.number}` : `main-${column}`,
          animated: pr.restack === 'runs',
        }
      }),
    )
  }

  onNodesChange = (changes: NodeChange<PrNode>[]): void => {
    for (const change of changes) {
      if (change.type !== 'select' || !change.selected) continue
      const pr = this.nodes.find(node => node.id === change.id)?.data.pr
      if (pr) this.args.board.selected = pr
    }
  }

  <template>
    <Flow
      @nodes={{this.nodes}}
      @edges={{this.edges}}
      @nodeTypes={{nodeTypes}}
      @defaultViewport={{viewport}}
      @onNodesChange={{this.onNodesChange}}
      @nodesDraggable={{false}}
      @nodesConnectable={{false}}
      @zoomOnScroll={{false}}
      @ariaLabel="The stacks as a graph"
      as |flow|
    >
      <flow.Background @variant="dots" />
    </Flow>
  </template>
}

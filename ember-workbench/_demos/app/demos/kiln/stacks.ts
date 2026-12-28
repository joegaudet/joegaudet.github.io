// The stacks of the drawing, with invented pull requests, and the rules of a merge: only the lowest
// pull request of a stack can merge, and the one above it then needs a restack.
import { tracked } from '@glimmer/tracking'

export type Checks = 'pass' | 'run' | 'fail'
export type Restack = 'clean' | 'needed' | 'runs'

interface Link {
  id: string
  title: string
}

export class PullRequest {
  readonly number: number
  readonly title: string
  readonly issue: string
  readonly isDraft: boolean
  readonly links: Link[]
  @tracked isApproved: boolean
  @tracked checks: Checks
  @tracked restack: Restack

  constructor(
    [number, title, issue]: [number, string, string],
    state: { approved?: boolean; checks: Checks; restack?: Restack; draft?: boolean },
    links: [string, string][],
  ) {
    this.number = number
    this.title = title
    this.issue = issue
    this.isApproved = state.approved ?? false
    this.checks = state.checks
    this.restack = state.restack ?? 'clean'
    this.isDraft = state.draft ?? false
    this.links = links.map(([id, name]) => ({ id, title: name }))
  }

  get canMerge(): boolean {
    return this.isApproved && this.checks === 'pass' && this.restack === 'clean' && !this.isDraft
  }

  /** The colour of the dot: what a person must look at first. */
  get tone(): 'no' | 'wa' | 'go' | 'm' {
    if (this.checks === 'fail') return 'no'
    if (this.restack === 'needed') return 'wa'
    return this.canMerge ? 'go' : 'm'
  }

  get review(): string {
    return this.isApproved ? 'Approved' : 'Review required'
  }

  get checksText(): string {
    return { pass: 'Checks pass', run: 'Checks run', fail: 'Checks fail' }[this.checks]
  }

  get restackText(): string {
    return { clean: 'Up to date', needed: 'Needs restack', runs: 'Restacks' }[this.restack]
  }
}

export class Stack {
  readonly name: string
  readonly place: string
  /** How many work items the plan has. */
  readonly items: number
  @tracked done: number
  /** The top of the stack first. The last one merges first. */
  @tracked prs: PullRequest[]

  constructor(
    name: string,
    place: string,
    plan: { done: number; items: number },
    prs: PullRequest[],
  ) {
    this.name = name
    this.place = place
    this.done = plan.done
    this.items = plan.items
    this.prs = prs
  }

  get next(): PullRequest | undefined {
    return this.prs.at(-1)
  }
}

const calm = matchMedia('(prefers-reduced-motion: reduce)')
const wait = (ms: number) => new Promise(done => setTimeout(done, calm.matches ? 0 : ms))
const ROWS: [string, string] = ['WI-8', 'The virtualizer']
const MEASURE: [string, string] = ['ADR-0003', 'Measure after the first paint']

export class Board {
  stacks = [
    new Stack('Lattice plan', 'ember-lattice, stack #12 into main', { done: 4, items: 9 }, [
      new PullRequest(
        [231, 'Add row pinning to the virtualizer', 'LAT-42'],
        { checks: 'run', draft: true },
        [['LAT-42', 'Rows of different heights'], ROWS],
      ),
      new PullRequest([229, 'Measure rows with ResizeObserver', 'LAT-42'], { checks: 'fail' }, [
        ['LAT-42', 'Rows of different heights'],
        ROWS,
        MEASURE,
      ]),
      new PullRequest(
        [226, 'Port the virtualizer test file', 'LAT-42'],
        { approved: true, checks: 'pass', restack: 'needed' },
        [['LAT-42', 'Rows of different heights'], ROWS],
      ),
      new PullRequest(
        [224, 'Add the virtual package', 'LAT-41'],
        { approved: true, checks: 'pass' },
        [
          ['LAT-41', 'A package for the virtualizer'],
          ['WI-7', 'The packages'],
        ],
      ),
    ]),
    new Stack('Kiln three-pane workspace', 'kiln, stack #3 into main', { done: 2, items: 5 }, [
      new PullRequest([18, 'Show the plan in the inspector', 'KLN-104'], { checks: 'run' }, [
        ['KLN-104', 'The plan next to the diff'],
        ['WI-3', 'The inspector'],
      ]),
      new PullRequest(
        [17, 'Move the stack rail to the sidebar', 'KLN-103'],
        { approved: true, checks: 'pass' },
        [
          ['KLN-103', 'One place for the stacks'],
          ['WI-2', 'The sidebar'],
        ],
      ),
    ]),
  ]
  @tracked selected: PullRequest = this.stacks[0]!.prs[1]!
  @tracked busy: PullRequest | null = null
  @tracked news = ''

  get count(): number {
    return this.stacks.reduce((sum, stack) => sum + stack.prs.length, 0)
  }

  stackOf(pr: PullRequest): Stack {
    return this.stacks.find(stack => stack.prs.includes(pr)) ?? this.stacks[0]!
  }

  /** The pull request that the bar at the bottom offers: the next one that can move. */
  get next(): PullRequest | null {
    const lowest = this.stacks.map(stack => stack.next).filter(pr => pr !== undefined)
    return (
      lowest.find(pr => pr.canMerge) ??
      lowest.find(pr => pr.restack === 'needed' && pr.checks === 'pass') ??
      null
    )
  }

  get after(): PullRequest | null {
    const { next } = this
    return (next && this.stackOf(next).prs.at(-2)) ?? null
  }

  merge = async (pr: PullRequest): Promise<void> => {
    const stack = this.stackOf(pr)
    if (this.busy || stack.next !== pr || !pr.canMerge) return
    this.busy = pr
    await wait(700)
    stack.prs = stack.prs.filter(other => other !== pr)
    stack.done++
    if (stack.next) stack.next.restack = 'needed'
    if (this.selected === pr)
      this.selected = stack.next ?? this.stacks.find(s => s.next)?.next ?? pr
    this.news = `#${pr.number} is on main.`
    this.busy = null
  }

  restack = async (pr: PullRequest): Promise<void> => {
    if (this.busy) return
    this.busy = pr
    const before = pr.checks
    pr.restack = 'runs'
    pr.checks = 'run'
    await wait(1100)
    pr.restack = 'clean'
    // A restack does not repair a test.
    pr.checks = before === 'fail' ? 'fail' : 'pass'
    this.news = `#${pr.number} is on the new main.`
    this.busy = null
  }

  /** Runs the checks again. The test needs a real fix, so the demo gives one. */
  repair = async (pr: PullRequest): Promise<void> => {
    if (this.busy) return
    this.busy = pr
    pr.checks = 'run'
    await wait(1200)
    pr.checks = 'pass'
    this.news = `The checks of #${pr.number} pass.`
    this.busy = null
  }

  approve = (pr: PullRequest): void => {
    pr.isApproved = true
    this.news = `You approved #${pr.number}.`
  }
}

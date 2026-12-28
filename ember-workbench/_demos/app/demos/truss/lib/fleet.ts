// The model of the agent fleet scheduler: which agent does each work item, when, and with which
// model. The estimates, the costs and the pass rates are sample data.
import type { Measure, Model, Plan, Rule } from './solver.ts'

/** One way to do a work item. */
export interface Option {
  model: string
  minutes: number
  cost: number
  pass?: number
}

export interface Item {
  id: string
  name: string
  files: string
  /** The options, the best one first. */
  options: readonly Option[]
  /** The agents that can do it, by their index. */
  agents: readonly number[]
  /** The items that must end before it starts. `all`: each other item. */
  after: readonly string[] | 'all'
  /** It writes schema.ts, so it holds the lock of that file. */
  locks: boolean
}

export const AGENTS = [
  { name: 'agent-1', model: 'Opus · high' },
  { name: 'agent-2', model: 'Sonnet · medium' },
  { name: 'agent-3', model: 'Sonnet · medium' },
  { name: 'reviewer', model: 'Opus · high' },
] as const

const option = (model: string, minutes: number, cost: number, pass?: number): Option => ({
  model,
  minutes,
  cost,
  ...(pass === undefined ? {} : { pass }),
})
const OPUS = 'Opus · high'
const SONNET = 'Sonnet · medium'
const SONNET_HIGH = 'Sonnet · high'
const HAIKU = 'Haiku · low'

export const ITEMS: readonly Item[] = [
  {
    id: 'WI-1',
    name: 'spec',
    files: 'packages/spec/**',
    options: [option(OPUS, 25, 2.8, 0.92), option(SONNET_HIGH, 40, 1.2, 0.83)],
    agents: [0],
    after: [],
    locks: true,
  },
  {
    id: 'WI-2',
    name: 'conformance',
    files: 'conformance/**',
    options: [option(SONNET, 33, 1.1, 0.88), option(HAIKU, 60, 0.4, 0.8)],
    agents: [1, 2],
    after: [],
    locks: false,
  },
  {
    id: 'WI-3',
    name: 'ruby',
    files: 'ruby/**',
    options: [option(SONNET, 40, 1.3, 0.84), option(HAIKU, 75, 0.5, 0.8)],
    agents: [2, 1],
    after: [],
    locks: false,
  },
  {
    id: 'WI-4',
    name: 'compile',
    files: 'compile/**, spec/src/schema.ts',
    options: [option(OPUS, 33, 3.1, 0.81), option(SONNET_HIGH, 45, 1.9, 0.71)],
    agents: [0],
    after: ['WI-1'],
    locks: true,
  },
  {
    id: 'WI-5',
    name: 'solve-wasm',
    files: 'solve-wasm/**',
    options: [option(SONNET, 32, 1, 0.86)],
    agents: [1, 2],
    after: [],
    locks: false,
  },
  {
    id: 'WI-6',
    name: 'rules',
    files: 'rules/**, spec/src/schema.ts',
    options: [option(SONNET, 30, 0.9, 0.83)],
    agents: [2, 1],
    after: ['WI-1'],
    locks: true,
  },
  {
    id: 'WI-7',
    name: 'review',
    files: 'read only',
    options: [option(OPUS, 12, 1.2), option(SONNET_HIGH, 12, 0.4)],
    agents: [3],
    after: 'all',
    locks: false,
  },
]

/** The work that repairs WI-4 after its CI failed. */
export const FIX: Item = {
  id: 'WI-4 fix',
  name: '',
  files: 'compile/**, spec/src/schema.ts',
  options: [option(OPUS, 20, 0.7, 0.81)],
  agents: [0],
  after: ['WI-1'],
  locks: true,
}

export interface Bar {
  item: Item
  option: Option
  agent: number
  start: number
  end: number
  failed?: boolean
}

export interface Fleet {
  items: readonly Item[]
  /** The work that is done or that runs now. A new plan does not move it. */
  fixed: readonly Bar[]
  /** The minute of the plan. No new work starts before it. */
  now: number
  budget: number
  /** `false`: schema.ts is two files, so WI-4 and WI-6 do not wait for each other. */
  lock: boolean
  /** WI-6 runs on the agent of WI-4. */
  pair: boolean
}

export const RULES = ['order', 'floor', 'review', 'budget'] as const

const PAIRED = 0

const agentsOf = (item: Item, pair: boolean): readonly number[] =>
  pair && item.id === 'WI-6' ? [PAIRED] : item.agents

/** The bars of a plan. The first half has the option of each item, and the second half has the order. */
export function schedule(fleet: Fleet, plan: Plan): Bar[] {
  const { items, fixed, now, lock, pair } = fleet
  const bars: Bar[] = [...fixed]
  const count = items.length
  for (let slot = count; slot < plan.length && plan[slot]! >= 0; slot++) {
    const index = Math.floor(plan[slot]! / 10)
    const item = items[index]!
    const agent = agentsOf(item, pair)[plan[slot]! % 10]!
    const chosen = item.options[plan[index]!]!
    let start = now
    for (const bar of bars) {
      const isBefore = item.after === 'all' || item.after.includes(bar.item.id)
      const hasLock = item.locks && bar.item.locks && !bar.failed && lock
      if (bar.agent === agent || isBefore || hasLock) start = Math.max(start, bar.end)
    }
    bars.push({ item, option: chosen, agent, start, end: start + chosen.minutes })
  }
  return bars
}

export const lengthOf = (bars: readonly Bar[]): number => Math.max(0, ...bars.map(bar => bar.end))
export const costOf = (bars: readonly Bar[]): number =>
  bars.reduce((sum, bar) => sum + bar.option.cost, 0)

export function modelOf(fleet: Fleet): Model {
  const { items, fixed, budget, lock, pair } = fleet
  const count = items.length
  const spent = costOf(fixed)
  const chosen = (plan: Plan): (Option | undefined)[] =>
    items.map((item, i) => item.options[plan[i]!])

  const cost: Measure = plan =>
    chosen(plan).reduce(
      (sum, value, i) => sum + (value?.cost ?? Math.min(...items[i]!.options.map(o => o.cost))),
      spent,
    )
  /** The end of the run, or a time that the run cannot be shorter than. */
  const length: Measure = plan => {
    const bars = schedule(fleet, plan)
    const placed = new Set(bars.map(bar => bar.item))
    const options = chosen(plan)
    let chain = 0
    let review = 0
    let locked = fleet.now
    for (const bar of bars) if (bar.item.locks && !bar.failed) locked = Math.max(locked, bar.end)
    items.forEach((item, i) => {
      if (placed.has(item)) return
      const minutes = options[i]?.minutes ?? Math.min(...item.options.map(o => o.minutes))
      if (item.after === 'all') review = minutes
      else if (item.locks) chain += minutes
    })
    return Math.max(lengthOf(bars) + review, lock ? locked + chain + review : 0)
  }
  /** Each item one time, by its start, and after the items that it needs. */
  const order: Measure = plan => {
    const seen = new Set<number>()
    for (let slot = count; slot < plan.length && plan[slot]! >= 0; slot++) {
      const index = Math.floor(plan[slot]! / 10)
      if (seen.has(index)) return 1
      const { after } = items[index]!
      if (after === 'all' && slot !== plan.length - 1) return 1
      if (after !== 'all') {
        const waits = items.some((other, i) => after.includes(other.id) && !seen.has(i))
        if (waits) return 1
      }
      seen.add(index)
    }
    const bars = schedule(fleet, plan).slice(fixed.length)
    return bars.some((bar, i) => i > 0 && bar.start < bars[i - 1]!.start) ? 1 : 0
  }
  const uses = (id: string, value: number): Measure => {
    const index = items.findIndex(item => item.id === id)
    return plan => (index >= 0 && plan[index] === value ? 1 : 0)
  }
  const rules: Rule[] = [
    { key: 'order', priority: 1, hard: true, violation: order },
    { key: 'floor', priority: 2, violation: uses('WI-4', 1) },
    { key: 'review', priority: 3, violation: uses('WI-7', 1) },
    { key: 'budget', priority: 4, violation: plan => Math.max(0, cost(plan) - budget) },
  ]
  const slots = items.flatMap((item, i) => agentsOf(item, pair).map((_, agent) => i * 10 + agent))
  return {
    domains: [...items.map(item => item.options.map((_, i) => i)), ...items.map(() => slots)],
    rules,
    // 1 the shortest run, 2 the lowest cost.
    stages: [length, cost],
  }
}

/** The state of the run at a minute, when the CI of WI-4 fails at that minute. */
export function failAt(
  bars: readonly Bar[],
  minute: number,
): Pick<Fleet, 'items' | 'fixed' | 'now'> {
  const fixed = bars
    .filter(bar => bar.start < minute)
    .map(bar => (bar.item.id === 'WI-4' ? { ...bar, end: minute, failed: true } : bar))
  const items = bars.filter(bar => bar.start >= minute).map(bar => bar.item)
  return { items: [FIX, ...items], fixed, now: minute }
}

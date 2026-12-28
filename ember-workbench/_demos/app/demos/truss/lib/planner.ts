// The state of a catering plan on the screen: the rules that are on, and the answer of the solver.
// A change of a rule makes the answer old. Solve makes a new one.
import { tracked } from '@glimmer/tracking'
import { conflict, relax, solve, type Measure, type Plan, type Result } from './solver.ts'
import { DAYS, ORDERS, RULES, Week, type Extra, type Kitchen, type RuleText } from './week.ts'

export type State = 'idle' | 'optimal' | 'infeasible' | 'relaxed' | 'timeout'

export interface Block {
  label: string
  text: string
  color: string
  /** No kitchen, or a kitchen that has more than its capacity. */
  left: boolean
  over: boolean
  client: string
}

export interface PlannerOptions {
  kitchens: readonly Kitchen[]
  clients: readonly string[]
  on: readonly string[]
  stages?: (week: Week) => readonly Measure[]
}

const meals = (count: number): string => `${count} ${count === 1 ? 'meal' : 'meals'}`

export class Planner {
  readonly options: PlannerOptions
  @tracked kitchens: readonly Kitchen[]
  @tracked extras: readonly Extra[] = []
  @tracked on: ReadonlySet<string>
  @tracked state: State = 'idle'
  @tracked blame: readonly string[] = []
  @tracked turnedOff: readonly string[] = []
  /** The last plan. With no plan for all the rules, it is the nearest one. */
  @tracked plan: Plan | undefined
  @tracked result: Result | undefined

  constructor(options: PlannerOptions) {
    this.options = options
    this.kitchens = options.kitchens
    this.on = new Set(options.on)
  }

  get week(): Week {
    return new Week(
      this.kitchens,
      this.extras.filter(extra => !extra.opens || this.on.has(extra.key)),
    )
  }

  get rules(): readonly RuleText[] {
    return [...RULES, ...this.extras]
  }

  private get model() {
    const { week } = this
    return week.model(this.options.stages?.(week) ?? [])
  }

  private edited(): void {
    this.state = 'idle'
    this.blame = []
    this.turnedOff = []
  }

  isOn = (key: string): boolean => this.on.has(key)
  isBlamed = (key: string): boolean => this.blame.includes(key)

  set = (key: string, on: boolean): void => {
    const next = new Set(this.on)
    if (on) next.add(key)
    else next.delete(key)
    this.on = next
    this.edited()
  }

  add = (extra: Extra): void => {
    this.extras = [...this.extras, extra]
    this.set(extra.key, true)
  }

  setKitchens(kitchens: readonly Kitchen[]): void {
    this.kitchens = kitchens
    this.edited()
  }

  solve = (): void => {
    const { model, on } = this
    this.turnedOff = []
    this.result = solve(model, on)
    this.state = this.result.state
    this.blame = this.state === 'infeasible' ? conflict(model, on) : []
    // With no plan, show the nearest one: some meals have no kitchen.
    const nearest = new Set(['capacity', 'variety'].filter(key => on.has(key)))
    this.plan = this.result.plan ?? solve(model, nearest).plan
  }

  relax = (): void => {
    const { model, on } = this
    const next = relax(model, on)
    this.result = solve(model, next)
    this.plan = this.result.plan
    this.on = next
    this.blame = []
    this.turnedOff = [...on].filter(key => !next.has(key))
    this.state = this.result.plan ? 'relaxed' : 'infeasible'
  }

  names = (keys: readonly string[]): string[] =>
    this.rules.filter(rule => keys.includes(rule.key)).map(rule => rule.name)

  get left(): number {
    return this.plan ? this.week.left(this.plan) : 0
  }

  get isRowsOff(): boolean {
    return this.rules.some(rule => !this.on.has(rule.key))
  }

  /** The reason that there is no plan. */
  get reason(): string {
    const all = ['one-per-meal', 'capacity'].every(this.isBlamed)
    const shortage = all ? this.week.shortage(this.on) : ''
    if (shortage) return shortage
    return this.rules
      .filter(rule => this.isBlamed(rule.key))
      .map(rule => rule.why)
      .join(' ')
  }

  /** What the rules that are off cost. */
  get effects(): string {
    const { week, plan } = this
    if (!plan) return ''
    const lines = [...week.overloads(plan), ...week.repeated(plan)]
    if (this.left) lines.unshift(`${meals(this.left)} have no kitchen.`)
    return lines.join(' ')
  }

  /** The three orders of each day. */
  get days(): { day: string; blocks: Block[] }[] {
    const { week, plan } = this
    return DAYS.map((day, d) => ({
      day,
      blocks: ORDERS.flatMap((order, i) => {
        if (order.day !== d) return []
        const index = plan?.[i] ?? week.none
        const kitchen = week.kitchens[index]
        const client = this.options.clients[order.client]!
        if (!kitchen)
          return {
            label: `${meals(order.meals)} left`,
            text: 'No kitchen',
            color: '',
            left: true,
            over: false,
            client,
          }
        const over = plan ? week.load(plan, d, index) > kitchen.capacity : false
        const text = over ? `${meals(order.meals)} · full` : meals(order.meals)
        return { label: kitchen.name, text, color: kitchen.color, left: false, over, client }
      }),
    }))
  }

  /** The meals and the capacity of each day, for the explanation. */
  get table(): { day: string; need: number; capacity: number; short: boolean }[] {
    const { week, on } = this
    return DAYS.map((day, i) => {
      const need = week.need(i)
      const capacity = week.capacity(i, on)
      return { day, need, capacity, short: need > capacity }
    })
  }
}

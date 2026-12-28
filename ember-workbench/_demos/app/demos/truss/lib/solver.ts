// A small solver for the demos of this page. It is not the solver of Truss (OR-Tools CP-SAT). It has
// the same ideas: rule groups with a priority, objectives in stages, the rules that conflict, and a
// relaxed solve that turns off the lowest priority first. It tries values and goes back
// (backtracking), and it drops a branch that cannot be better than the best plan.

/** The value of each variable, by its index. -1 is a variable with no value yet. */
export type Plan = readonly number[]

/** How far a plan is from the rule: 0 is good. More values must never make the number smaller. */
export type Measure = (plan: Plan) => number

export interface Rule {
  key: string
  /** 1 is the most important rule. */
  priority: number
  /** A relaxed solve never turns off a hard rule. */
  hard?: boolean
  violation: Measure
}

export interface Model {
  /** The values that each variable can have, in the order to try. */
  domains: readonly (readonly number[])[]
  rules: readonly Rule[]
  /** The objectives, in stages. The solver makes each one as small as possible. */
  stages: readonly Measure[]
}

export interface Result {
  state: 'optimal' | 'infeasible' | 'timeout'
  plan?: Plan
  scores: readonly number[]
  /** Each better plan that the search found. */
  better: readonly (readonly number[])[]
  /** The number of steps of the search. */
  steps: number
  ms: number
}

const LIMIT = 400_000
const EPS = 1e-9

/** Is `a` better than `b`? The first stage with a different score decides. */
function isBetter(a: readonly number[], b: readonly number[]): boolean {
  for (let i = 0; i < a.length; i++) {
    const difference = a[i]! - b[i]!
    if (Math.abs(difference) > EPS) return difference < 0
  }
  return false
}

/** A rule that is off is not free: the search still keeps it as near as it can, by priority. */
function measures(model: Model, on: ReadonlySet<string>): Measure[] {
  const off = model.rules.filter(rule => !on.has(rule.key))
  off.sort((a, b) => a.priority - b.priority)
  return [...off.map(rule => rule.violation), ...model.stages]
}

function search(model: Model, on: ReadonlySet<string>, stages: Measure[], first: boolean): Result {
  const start = performance.now()
  const rules = model.rules.filter(rule => on.has(rule.key))
  const plan: number[] = model.domains.map(() => -1)
  const better: number[][] = []
  let best: { plan: Plan; scores: number[] } | undefined
  let steps = 0
  let stop = false

  const visit = (index: number): void => {
    if (++steps > LIMIT) stop = true
    if (stop || rules.some(rule => rule.violation(plan) > EPS)) return
    const scores = stages.map(stage => stage(plan))
    if (best && !isBetter(scores, best.scores)) return
    if (index === plan.length) {
      best = { plan: [...plan], scores }
      better.push(scores)
      stop = first
      return
    }
    for (const value of model.domains[index]!) {
      plan[index] = value
      visit(index + 1)
      if (stop) break
    }
    plan[index] = -1
  }
  visit(0)

  const timeout = steps > LIMIT
  return {
    state: timeout ? 'timeout' : best ? 'optimal' : 'infeasible',
    ...(best ? { plan: best.plan, scores: best.scores } : { scores: [] }),
    better,
    steps,
    ms: performance.now() - start,
  }
}

/** The best plan that keeps each rule of `on`. The scores are those of the stages of the model. */
export function solve(model: Model, on: ReadonlySet<string>): Result {
  const stages = measures(model, on)
  const skip = stages.length - model.stages.length
  const result = search(model, on, stages, false)
  return {
    ...result,
    scores: result.scores.slice(skip),
    better: result.better.map(scores => scores.slice(skip)),
  }
}

export const isPossible = (model: Model, on: ReadonlySet<string>): boolean =>
  search(model, on, [], true).state !== 'infeasible'

/** The number of plans that keep each rule of `on`. */
export function count(model: Model, on: ReadonlySet<string>): number {
  const rules = model.rules.filter(rule => on.has(rule.key))
  const plan: number[] = model.domains.map(() => -1)
  const visit = (index: number): number => {
    if (rules.some(rule => rule.violation(plan) > EPS)) return 0
    if (index === plan.length) return 1
    let plans = 0
    for (const value of model.domains[index]!) {
      plan[index] = value
      plans += visit(index + 1)
    }
    plan[index] = -1
    return plans
  }
  return visit(0)
}

const without = (on: ReadonlySet<string>, key: string): Set<string> =>
  new Set([...on].filter(other => other !== key))

const lowestFirst = (model: Model, on: ReadonlySet<string>): Rule[] =>
  model.rules.filter(rule => on.has(rule.key)).sort((a, b) => b.priority - a.priority)

/** The rules that cannot all be true: when you take one away, the others have a plan. */
export function conflict(model: Model, on: ReadonlySet<string>): string[] {
  if (isPossible(model, on)) return []
  let core = new Set(on)
  for (const { key } of lowestFirst(model, on)) {
    const rest = without(core, key)
    if (!isPossible(model, rest)) core = rest
  }
  return lowestFirst(model, core)
    .reverse()
    .map(rule => rule.key)
}

/** Turns off rules, from the lowest priority, until there is a plan. Then it puts back each one that it can. */
export function relax(model: Model, on: ReadonlySet<string>): Set<string> {
  let now = new Set(on)
  const soft = lowestFirst(model, on).filter(rule => !rule.hard)
  for (const rule of soft) {
    if (isPossible(model, now)) break
    now = without(now, rule.key)
  }
  for (const rule of soft.reverse()) {
    if (now.has(rule.key)) continue
    const more = new Set(now).add(rule.key)
    if (isPossible(model, more)) now = more
  }
  return now
}

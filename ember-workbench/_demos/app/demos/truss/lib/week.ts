// The weekly catering plan of the top demo and of the model builder: three clients, five days, one
// order for each client on each day. A plan gives each order one restaurant.
import type { Measure, Model, Plan, Rule } from './solver.ts'

export const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'] as const
const LONG_DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'] as const
export const CLIENTS = ['Harlow and Reyes', 'Studio Pell', 'Cedar Street Café'] as const
const TUE = 1

export interface Kitchen {
  name: string
  cuisine: string
  color: string
  /** The most meals on one day. */
  capacity: number
  /** Dollars for one meal. */
  price: number
  /** Kilometres to each client. */
  km: readonly number[]
  /** The days when it is not in range. */
  closed: readonly number[]
}

/** The meals of each client on each day. */
const MEALS = [
  [4, 4, 5, 2, 5],
  [5, 2, 4, 5, 2],
  [2, 3, 2, 4, 4],
] as const

export const ALDER: Kitchen = {
  name: 'Alder Kitchen',
  cuisine: 'Grill',
  color: '#8a6029',
  capacity: 4,
  price: 14,
  km: [2, 4, 3],
  closed: [],
}
export const FINCH: Kitchen = {
  name: 'Finch',
  cuisine: 'Vegetarian',
  color: '#35705b',
  capacity: 5,
  price: 12,
  km: [3, 2, 4],
  closed: [TUE],
}
export const ROSA: Kitchen = {
  name: 'Rosa',
  cuisine: 'Italian',
  color: '#ab4636',
  capacity: 2,
  price: 15,
  km: [4, 3, 1],
  closed: [],
}

export const KITCHENS: readonly Kitchen[] = [ALDER, FINCH, ROSA]

export interface RuleText {
  key: string
  name: string
  language: string
  code: string
  priority: number
  hard?: boolean
  /** One sentence for the reason panel. */
  why: string
}

export const RULES: readonly RuleText[] = [
  {
    key: 'one-per-meal',
    name: 'One restaurant for each meal',
    language: 'hard',
    code: 'sum(assign[meal, *]) == 1',
    priority: 1,
    hard: true,
    why: 'Each meal needs one restaurant.',
  },
  {
    key: 'capacity',
    name: 'Daily capacity',
    language: 'CEL',
    code: 'meals(restaurant, day) <= daily_capacity',
    priority: 2,
    why: 'A restaurant cannot cook more meals than its capacity for the day.',
  },
  {
    key: 'variety',
    name: 'Cuisine variety',
    language: 'Benchdog',
    code: 'count(client, cuisine) <= 2',
    priority: 3,
    why: 'A client gets the same cuisine on two days of the week at most.',
  },
  {
    key: 'even',
    name: 'Even weekdays',
    language: 'JDM',
    code: 'max(per_day) - min(per_day) <= 2',
    priority: 4,
    why: 'The busiest day has two meals more than the quietest day at most.',
  },
]

/** One order: the meals of one client on one day. */
export interface Order {
  day: number
  client: number
  meals: number
}

export const ORDERS: readonly Order[] = DAYS.flatMap((_, day) =>
  CLIENTS.map((_client, client) => ({ day, client, meals: MEALS[client]![day]! })),
)

/** The cuisine that each client asked for. */
const LIKES = ['Grill', 'Indian', 'Italian'] as const

const sum = (items: readonly Order[]): number =>
  items.reduce((total, { meals }) => total + meals, 0)

export interface Extra extends RuleText {
  /** The rule from the Add a rule menu: it opens a kitchen on Tuesday, or it closes one on a day. */
  kitchen: number
  day: number
  opens: boolean
}

export const EXTRAS: readonly Extra[] = [
  {
    key: 'finch-tuesday',
    name: 'Finch delivers on Tuesday',
    language: 'CEL',
    code: 'in_range("Finch", "Tue") == true',
    priority: 5,
    why: 'Finch can take orders on Tuesday.',
    kitchen: 1,
    day: TUE,
    opens: true,
  },
  {
    key: 'rosa-friday',
    name: 'Rosa is closed on Friday',
    language: 'CEL',
    code: 'meals("Rosa", "Fri") == 0',
    priority: 5,
    why: 'Rosa takes no orders on Friday.',
    kitchen: 2,
    day: 4,
    opens: false,
  },
]

export class Week {
  readonly kitchens: readonly Kitchen[]
  readonly extras: readonly Extra[]
  /** The value of an order that has no restaurant. */
  readonly none: number

  constructor(kitchens: readonly Kitchen[], extras: readonly Extra[] = []) {
    this.kitchens = kitchens
    this.extras = extras
    this.none = kitchens.length
  }

  isOpen(kitchen: number, day: number): boolean {
    const opened = this.extras.some(x => x.opens && x.kitchen === kitchen && x.day === day)
    return opened || !this.kitchens[kitchen]!.closed.includes(day)
  }

  of(plan: Plan, day: number, kitchen: number): Order[] {
    return ORDERS.filter((order, i) => order.day === day && plan[i] === kitchen)
  }

  /** The meals that a kitchen cooks on a day. */
  load(plan: Plan, day: number, kitchen: number): number {
    return sum(this.of(plan, day, kitchen))
  }

  need = (day: number): number => sum(ORDERS.filter(order => order.day === day))

  /** The meals that the kitchens can cook on a day, when the rules of `on` hold. */
  capacity(day: number, on: ReadonlySet<string>): number {
    const shut = (kitchen: number): boolean =>
      this.extras.some(x => !x.opens && on.has(x.key) && x.kitchen === kitchen && x.day === day)
    return this.kitchens.reduce(
      (n, k, i) => n + (this.isOpen(i, day) && !shut(i) ? k.capacity : 0),
      0,
    )
  }

  left: Measure = plan => sum(ORDERS.filter((_, i) => plan[i] === this.none))

  private over: Measure = plan => {
    const loads = new Array<number>(DAYS.length * this.none).fill(0)
    ORDERS.forEach((order, i) => {
      const kitchen = plan[i]!
      if (kitchen >= 0 && kitchen !== this.none)
        loads[order.day * this.none + kitchen]! += order.meals
    })
    return loads.reduce(
      (n, load, i) => n + Math.max(0, load - this.kitchens[i % this.none]!.capacity),
      0,
    )
  }

  /** The days of a client with one cuisine, more than `most`. */
  private repeats(plan: Plan, most: number): number {
    const days = new Array<number>(CLIENTS.length * this.none).fill(0)
    ORDERS.forEach((order, i) => {
      const kitchen = plan[i]!
      if (kitchen >= 0 && kitchen !== this.none) days[order.client * this.none + kitchen]! += 1
    })
    return days.reduce((n, count) => n + Math.max(0, count - most), 0)
  }

  /** Only a day with a value for each order counts. */
  private uneven: Measure = plan => {
    let most = -Infinity
    let least = Infinity
    for (let day = 0; day < DAYS.length; day++) {
      const all = ORDERS.map((order, i) => [order, plan[i]!] as const).filter(
        ([o]) => o.day === day,
      )
      if (all.some(([, value]) => value < 0)) continue
      const meals = sum(all.filter(([, value]) => value !== this.none).map(([order]) => order))
      most = Math.max(most, meals)
      least = Math.min(least, meals)
    }
    return Math.max(0, most - least - 2)
  }

  private total(plan: Plan, of: (order: Order, kitchen: Kitchen) => number): number {
    return ORDERS.reduce((n, order, i) => {
      const kitchen = this.kitchens[plan[i]!]
      return kitchen ? n + of(order, kitchen) : n
    }, 0)
  }

  cost: Measure = plan => this.total(plan, (order, kitchen) => order.meals * kitchen.price)
  km: Measure = plan => this.total(plan, (order, kitchen) => kitchen.km[order.client]!)
  again: Measure = plan => this.repeats(plan, 1)
  /** The meals that do not come from the restaurant that the client likes best: the nearest one. */
  notFavourite: Measure = plan =>
    this.total(plan, (order, kitchen) =>
      kitchen.km[order.client] === Math.min(...this.kitchens.map(k => k.km[order.client]!))
        ? 0
        : order.meals,
    )

  /** The meals that do not have the cuisine that the client asked for. */
  notLiked: Measure = plan =>
    this.total(plan, (order, kitchen) =>
      kitchen.cuisine === LIKES[order.client] ? 0 : order.meals,
    )

  model(stages: readonly Measure[] = []): Model {
    const measures: Record<string, Measure> = {
      'one-per-meal': this.left,
      capacity: this.over,
      variety: plan => this.repeats(plan, 2),
      even: this.uneven,
    }
    const rules: Rule[] = RULES.map(({ key, priority, hard }) => ({
      key,
      priority,
      ...(hard ? { hard } : {}),
      violation: measures[key]!,
    }))
    for (const extra of this.extras) {
      if (extra.opens) continue
      rules.push({
        key: extra.key,
        priority: extra.priority,
        violation: plan => this.load(plan, extra.day, extra.kitchen),
      })
    }
    const domains = ORDERS.map(order => [
      ...this.kitchens.map((_, i) => i).filter(i => this.isOpen(i, order.day)),
      this.none,
    ])
    return { domains, rules, stages }
  }

  /** The first day that has fewer meals in range than it needs, in words. */
  shortage(on: ReadonlySet<string>): string {
    const day = DAYS.findIndex((_, i) => this.need(i) > this.capacity(i, on))
    if (day < 0) return ''
    const capacity = this.capacity(day, on)
    return `${LONG_DAYS[day]} lunch needs ${this.need(day)} meals, and the kitchens in range have a capacity of ${capacity}.`
  }

  /** Each kitchen that cooks more than its capacity on a day, in words. */
  overloads(plan: Plan): string[] {
    return DAYS.flatMap((_, day) =>
      this.kitchens.flatMap((kitchen, i) => {
        const more = this.load(plan, day, i) - kitchen.capacity
        if (more <= 0) return []
        return `${kitchen.name} cooks ${more} ${more === 1 ? 'meal' : 'meals'} more than its capacity on ${LONG_DAYS[day]}.`
      }),
    )
  }

  /** Each client that gets one cuisine on three days or more, in words. */
  repeated(plan: Plan): string[] {
    return CLIENTS.flatMap((client, c) =>
      this.kitchens.flatMap((kitchen, k) => {
        const days = ORDERS.filter((order, i) => order.client === c && plan[i] === k).length
        return days > 2 ? `${client} gets ${kitchen.cuisine} on ${days} days.` : []
      }),
    )
  }
}

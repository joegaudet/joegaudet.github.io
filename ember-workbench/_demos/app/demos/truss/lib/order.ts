// The model of the configurator: which options of an order can work together. The restaurants are
// sample data. Each choice of a person is a rule too, so the conflict names it.
import { conflict, count, isPossible, type Measure, type Model, type Rule } from './solver.ts'

export type Diet = 'none' | 'vegan' | 'kosher' | 'halal'
export type Style = 'buffet' | 'family' | 'boxes'
export type Slot = 'tue' | 'mon'

export interface Choices {
  diet: Diet
  style: Style
  people: number
  slot: Slot
}

export const DIETS: readonly Diet[] = ['none', 'vegan', 'kosher', 'halal']
export const STYLES: readonly Style[] = ['buffet', 'family', 'boxes']
export const SLOTS: readonly Slot[] = ['tue', 'mon']

export const NAMES: Record<Diet | Style | Slot, string> = {
  none: 'None',
  vegan: 'Vegan',
  kosher: 'Kosher',
  halal: 'Halal',
  buffet: 'Buffet',
  family: 'Family style',
  boxes: 'Individual boxes',
  tue: 'Tue 12:00',
  mon: 'Mon 12:00',
}

/** The fewest people of each style, and the hours before each delivery. */
export const FROM: Record<Style, number> = { buffet: 15, family: 10, boxes: 1 }
export const LEAD: Record<Slot, number> = { tue: 72, mon: 48 }
/** From this size, an order needs two restaurants. */
export const LARGE = 50

interface Restaurant {
  diets: readonly Diet[]
  styles: readonly Style[]
  /** The hours that it needs before a delivery. */
  lead: number
}

/** 36 restaurants: 14 with vegan food, 3 kosher and 6 halal. */
export const RESTAURANTS: readonly Restaurant[] = Array.from({ length: 36 }, (_, i) => {
  const diets: Diet[] = ['none']
  if (i < 14) diets.push('vegan')
  if (i >= 14 && i < 17) diets.push('kosher')
  if (i >= 17 && i < 23) diets.push('halal')
  // The kosher kitchens make boxes only, and one halal kitchen makes a buffet.
  const all = i < 14 || i === 17 || i >= 23
  const styles: Style[] = all ? ['buffet', 'family', 'boxes'] : ['boxes']
  if (i === 18 || i === 19) styles.push('family')
  return { diets, styles, lead: i % 5 === 4 ? 72 : 24 }
})

const NONE = RESTAURANTS.length
/** The other sizes that an order can have, when a person changes the number of people. */
const SIZES = [5, 12, 30, 49]

const DIET = 0
const STYLE = 1
const SLOT = 2
const PEOPLE = 3
const FIRST = 4
const SECOND = 5

const hasFood = (diets: readonly Diet[]) => (diet: Diet) => diets.includes(diet)

export const servedBy = (diet: Diet): number =>
  RESTAURANTS.filter(({ diets }) => hasFood(diets)(diet)).length

const bad = (value: boolean): number => (value ? 1 : 0)

function modelOf(choices: Choices): Model {
  const fixed =
    (index: number, value: number): Measure =>
    plan =>
      bad(plan[index]! >= 0 && plan[index] !== value)
  const both =
    (test: (restaurant: Restaurant, plan: readonly number[]) => boolean): Measure =>
    plan => {
      const first = RESTAURANTS[plan[FIRST]!]
      const second = RESTAURANTS[plan[SECOND]!]
      return bad((!!first && !test(first, plan)) || (!!second && !test(second, plan)))
    }
  const rules: Rule[] = [
    { key: 'diet', priority: 5, violation: fixed(DIET, DIETS.indexOf(choices.diet)) },
    { key: 'style', priority: 1, violation: fixed(STYLE, STYLES.indexOf(choices.style)) },
    { key: 'slot', priority: 7, violation: fixed(SLOT, SLOTS.indexOf(choices.slot)) },
    { key: 'people', priority: 6, violation: fixed(PEOPLE, choices.people) },
    {
      key: 'facts',
      priority: 2,
      violation: both(
        ({ diets, styles }, plan) =>
          diets.includes(DIETS[plan[DIET]!]!) && styles.includes(STYLES[plan[STYLE]!]!),
      ),
    },
    {
      key: 'size',
      priority: 3,
      violation: plan => bad(plan[PEOPLE]! >= 0 && plan[PEOPLE]! < FROM[STYLES[plan[STYLE]!]!]),
    },
    {
      key: 'two',
      priority: 4,
      violation: plan => {
        if (plan[SECOND]! < 0) return 0
        const isTwo = plan[SECOND] !== NONE
        return bad(isTwo !== plan[PEOPLE]! >= LARGE || (isTwo && plan[SECOND]! <= plan[FIRST]!))
      },
    },
    {
      key: 'lead',
      priority: 4,
      violation: both(({ lead }, plan) => lead <= LEAD[SLOTS[plan[SLOT]!]!]),
    },
  ]
  const restaurants = RESTAURANTS.map((_, i) => i)
  const indexes = (list: readonly unknown[]): number[] => list.map((_, i) => i)
  const sizes = [...new Set([choices.people, ...SIZES])]
  const domains = [
    indexes(DIETS),
    indexes(STYLES),
    indexes(SLOTS),
    sizes,
    restaurants,
    [NONE, ...restaurants],
  ]
  return { domains, rules, stages: [] }
}

const FACTS = ['facts', 'size', 'two', 'lead']
export type Field = 'diet' | 'style' | 'slot'
/** The choices that hold for each field. A field can close an option of a later field only. */
const HOLDS: Record<Field, string[]> = {
  diet: ['people', 'diet'],
  style: ['people', 'diet', 'style'],
  slot: ['people', 'diet', 'style', 'slot'],
}

const setFor = (field: Field): Set<string> => new Set([...FACTS, ...HOLDS[field]])

export const isOpen = (field: Field, choices: Choices): boolean =>
  isPossible(modelOf(choices), setFor(field))

/** The rules and the choices that close an option. */
export const whyNot = (field: Field, choices: Choices): string[] =>
  conflict(modelOf(choices), setFor(field))

/** The number of orders that can work: a style, a delivery, and one or two restaurants. */
export const combinations = (choices: Choices): number =>
  count(modelOf(choices), new Set([...FACTS, 'people', 'diet']))

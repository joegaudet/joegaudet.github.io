// The orders of the app behind the palette, and the commands that work on them.
import { tracked } from '@glimmer/tracking'
import type { Hit, SearchProvider } from '@scribe-ts/core'
import { local } from '@scribe-ts/local'
import {
  defineCommand,
  PaletteMachine,
  UndoStack,
  type Command,
  type OptionLoader,
} from '@scribe-ts/palette'
import { ORDERS, PEOPLE } from '../../shared/shop.ts'

export interface Order {
  id: number
  item: string
  customer: string
  status: string
  total: number
  delivery?: string
  note?: string
  person?: string | undefined
}

/** The last orders of the table of the drawing are not in the shared list. */
const OLDER: Order[] = [
  { id: 1032, item: 'Ash bed', customer: 'Tove Lindqvist', status: 'Shipped', total: 2310 },
  { id: 1031, item: 'Walnut desk', customer: 'Priya Nair', status: 'Shipped', total: 2890 },
  { id: 1030, item: 'Pine dresser', customer: 'Devon Marsh', status: 'Shipped', total: 1240 },
]

const EXTRA: Record<number, Partial<Order>> = {
  1042: { delivery: 'Mon 11 Jan 2027', note: 'Use the quartersawn boards for the top.' },
}

/** The newest order is the first result. */
const NEWEST = [{ field: 'number', direction: 'desc' }] as const

/** How long the undo of a command shows, in milliseconds. */
const UNDO_TIME = 10_000

export class Shop {
  @tracked orders: Order[] = [...ORDERS, ...OLDER].map(order => ({
    ...order,
    person: undefined,
    ...EXTRA[order.id],
  }))
  @tracked current = 1042
  @tracked message?: string
  @tracked canUndo = false
  readonly undoStack = new UndoStack()
  readonly palette: PaletteMachine
  #timer = 0

  constructor() {
    this.palette = new PaletteMachine({
      commands: commandsOf(this),
      undo: this.undoStack,
      debounce: 80,
      sections: [
        { id: 'search', title: 'Orders', rank: 0 },
        { id: 'app', title: 'Commands', rank: 40 },
      ],
      search: {
        provider: this.#provider,
        index: 'orders',
        label: hit => orderOf(hit).item,
        onSelect: hit => this.show(orderOf(hit).id),
        // The first list has two orders, as in the drawing. Then a search gives five.
        perPage: 2,
      },
    })
  }

  /** The index in the browser. It reads the orders again for each search, so an edit is in it. */
  get #provider(): SearchProvider {
    const index = () =>
      local({
        engine: 'minisearch',
        indexes: {
          orders: {
            schema: { searchable: ['item', 'customer', 'number', 'status'], sortable: ['number'] },
            docs: this.orders.map(order => ({
              ...order,
              id: `${order.id}`,
              number: `${order.id}`,
            })),
          },
        },
      })
    return {
      name: 'local',
      supports: index().supports,
      search: (name, query) => index().search(name, { ...query, sort: [...NEWEST] }),
      multiSearch: requests => index().multiSearch(requests),
    } as SearchProvider
  }

  order(id: number): Order | undefined {
    return this.orders.find(order => order.id === id)
  }

  update(id: number, changes: Partial<Order>): void {
    this.orders = this.orders.map(order => (order.id === id ? { ...order, ...changes } : order))
  }

  show(id: number): void {
    this.current = id
    this.say(`Order ${id} is open.`)
  }

  say(message: string, canUndo = false): void {
    this.message = message
    this.canUndo = canUndo
    clearTimeout(this.#timer)
    if (canUndo) this.#timer = window.setTimeout(() => (this.canUndo = false), UNDO_TIME)
  }

  undo = async (): Promise<void> => {
    const title = this.undoStack.entries.find(entry => !entry.undone)?.title
    if (await this.undoStack.undo()) this.say(`Undone: ${title}`)
  }

  open(): void {
    this.palette.open({ values: { order: String(this.current) }, surfaces: [] })
  }

  stop(): void {
    clearTimeout(this.#timer)
    this.palette.stop()
  }

  /** A shop with the palette open, and with the results for "oak". */
  static async start(): Promise<Shop> {
    const shop = new Shop()
    shop.palette.start()
    shop.open()
    shop.palette.type('oak')
    while (shop.palette.hits.length === 0) await new Promise(resolve => setTimeout(resolve, 20))
    shop.palette.config.search!.perPage = 5
    return shop
  }
}

export const orderOf = (hit: Hit): Order => {
  const doc = hit.document as unknown as Order
  return { ...doc, id: Number(doc.id) }
}

/** A loader for a step with a short list. */
const listOf =
  (all: { label: string; value: string }[]): OptionLoader =>
  async q => ({
    options: all.filter(({ label }) => label.toLowerCase().includes(q.toLowerCase())),
    next: null,
  })

function commandsOf(shop: Shop): Command[] {
  /** Each command works on the open order. The name of an order also finds it, as "oak" does. */
  const onOrder = {
    section: 'app',
    needs: ['order'],
    aliases: shop.orders.map(order => order.item),
  }
  /** Puts back the order as it was before the command. */
  const undo = (before: unknown): void => shop.update((before as Order).id, before as Order)

  return [
    defineCommand({
      ...onOrder,
      id: 'order.print',
      title: 'Print the cut list',
      keys: ['Mod+P'],
      run: ({ context }) =>
        shop.say(`Simulated: the cut list of order ${context['order']} went to the printer.`),
    }),
    defineCommand({
      ...onOrder,
      id: 'order.assign',
      title: 'Assign to…',
      keys: ['A'],
      steps: [
        {
          name: 'person',
          title: 'Choose a person',
          options: listOf(PEOPLE.map(({ name, initials }) => ({ label: name, value: initials }))),
        },
        {
          name: 'work',
          title: 'Choose the work',
          options: listOf(['Cutting', 'Finishing'].map(work => ({ label: work, value: work }))),
        },
      ],
      run: ({ args, context }) => {
        const before = shop.order(Number(context['order']))!
        shop.update(before.id, { person: args['person'], status: args['work'] })
        const name = PEOPLE.find(({ initials }) => initials === args['person'])?.name
        shop.say(`${name} has order ${before.id}: ${args['work']?.toLowerCase()}.`, true)
        return before
      },
      undo,
    }),
    defineCommand({
      ...onOrder,
      id: 'order.hold',
      title: 'Put on hold',
      keys: ['H'],
      run: ({ context }) => {
        const before = shop.order(Number(context['order']))!
        shop.update(before.id, { status: 'On hold' })
        shop.say(`Order ${before.id} is on hold.`, true)
        return before
      },
      undo,
    }),
  ]
}

/** The grey text after the name of a command. */
export const DETAILS: Record<string, (order: number) => string> = {
  'order.print': order => `for order ${order}`,
  'order.assign': () => 'two steps',
  'order.hold': () => 'undo is open for 10 s',
}

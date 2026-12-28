// The life of an order: a Switchyard statechart. The track of the order and the grid read its state.
import { Machine, State, transition } from '@switchyard-ts/core'
import type { Status } from '../../shared/shop.ts'

export class OrderState extends State {
  declare private readonly brand: never
  static Draft = OrderState.of('draft')
  static Approved = OrderState.of('approved')
  static Cutting = OrderState.of('cutting')
  static Finishing = OrderState.of('finishing')
  static Shipped = OrderState.of('shipped')
}

export class OrderMachine extends Machine<OrderState> {
  /** An order ships only with a delivery date that the shop can keep. */
  hasDelivery: () => boolean = () => true

  get canDeliver(): boolean {
    return this.hasDelivery()
  }

  @transition({ from: OrderState.Draft, to: OrderState.Approved })
  approve(): void {}

  @transition({ from: OrderState.Approved, to: OrderState.Cutting })
  cut(): void {}

  @transition({ from: OrderState.Cutting, to: OrderState.Finishing })
  finish(): void {}

  @transition({ from: OrderState.Finishing, to: OrderState.Shipped, guard: 'canDeliver' })
  ship(): void {}
}

export type OrderEvent = 'approve' | 'cut' | 'finish' | 'ship'

/** The event that goes to each status. A new order starts as a draft, so no event goes there. */
export const EVENT: Record<Status, OrderEvent | null> = {
  Draft: null,
  Approved: 'approve',
  Cutting: 'cut',
  Finishing: 'finish',
  Shipped: 'ship',
}

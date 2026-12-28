// The enum of the code panel. The code panel can change the next step of a state, so `next` reads
// a tracked map. All other parts are as the panel shows them.
import { trackedMap } from '@ember/reactive/collections'
import { Enum, is } from '@real-enums/core'

const VERB: Record<string, string> = {
  pending: 'Reopen',
  shipped: 'Ship',
  delivered: 'Deliver',
  cancelled: 'Cancel',
}

const TONE: Record<string, string> = {
  pending: 'wa',
  shipped: 'inf',
  delivered: 'ok',
  cancelled: 'm',
}

/** The body of `next`: the value of a state, and the value of the state after it. */
export const steps = trackedMap<string, string>()

export class OrderState extends Enum {
  declare private readonly brand: never
  static Pending = OrderState.of('pending')
  static Shipped = OrderState.of('shipped')
  static Delivered = OrderState.of('delivered')
  static Cancelled = OrderState.of('cancelled')

  @is() declare isPending: boolean

  get next(): OrderState | undefined {
    return OrderState.valueFor(steps.get(this.value) ?? '')
  }

  get advanceLabel(): string | undefined {
    return this.next && VERB[this.next.value]
  }

  get className(): string {
    return `r re-badge ${TONE[this.value]}`
  }
}

export function resetSteps(): void {
  steps.clear()
  steps.set('pending', 'shipped')
  steps.set('shipped', 'delivered')
}

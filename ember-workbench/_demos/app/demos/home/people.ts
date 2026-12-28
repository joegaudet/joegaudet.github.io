// The people who look at the desk: a Dovetail presence room. Mina and Priya are simulated: their
// states come from here, as they come from a server in an app.
import { PresenceRoom } from '@dovetail-ts/core'
import { JsonAwareness, type JsonObject } from '@dovetail-ts/crdt'
import { LivePresence } from '@dovetail-ts/ember'
import type { Desk, OrderRecord } from './store.ts'

const calm = matchMedia('(prefers-reduced-motion: reduce)')
const wait = (ms: number) => new Promise(done => setTimeout(done, ms))
const MINA = { id: 'mo', name: 'Mina Okafor', color: '#a8553a' }
const PRIYA = { id: 'pn', name: 'Priya Nair', color: '#2f7d6b' }

const state = (user: typeof MINA, pointer: { x: number; y: number } | null = null): JsonObject => ({
  user,
  status: 'online',
  typing: false,
  pointer,
})

export class People {
  readonly awareness = new JsonAwareness('jo')
  readonly presence = new LivePresence(
    'desk',
    new PresenceRoom({
      awareness: this.awareness,
      user: { id: 'jg', name: 'Jo Gray', color: '#5b62c9' },
    }),
  )
  #hasHelped = false
  #isGone = false

  constructor() {
    this.awareness.applyRemoteState('mina', state(MINA))
    this.awareness.applyRemoteState('priya', state(PRIYA))
  }

  /** After the first move of the visitor, Mina ships an order that is in the finishing room. */
  async help(desk: Desk, moved: OrderRecord, root: HTMLElement): Promise<void> {
    if (this.#hasHelped) return
    this.#hasHelped = true
    await wait(3200)
    const order = desk.orders.find(o => o !== moved && o !== desk.selected && o.can('Shipped'))
    if (!order || this.#isGone) return
    const row = root.querySelector(`[data-order="${order.id}"]`)?.closest('.lt-row')
    const box = root.getBoundingClientRect()
    const target = row?.querySelector('[data-column-id="status"]')?.getBoundingClientRect()
    if (target && !calm.matches) {
      const end = {
        x: (target.left + 20 - box.left) / box.width,
        y: (target.top + target.height / 2 - box.top) / box.height,
      }
      const start = { x: Math.min(0.98, end.x + 0.22), y: Math.min(0.98, end.y + 0.3) }
      for (let i = 0; i <= 20 && !this.#isGone; i++) {
        const t = 1 - (1 - i / 20) ** 2
        const pointer = {
          x: start.x + (end.x - start.x) * t,
          y: start.y + (end.y - start.y) * t,
        }
        this.awareness.applyRemoteState('mina', state(MINA, pointer))
        await wait(50)
      }
      await wait(400)
    }
    if (this.#isGone) return
    desk.move(order, 'Shipped', 'Mina')
    await wait(2200)
    if (!this.#isGone) this.awareness.applyRemoteState('mina', state(MINA))
  }

  destroy(): void {
    this.#isGone = true
    this.presence.destroy()
  }
}

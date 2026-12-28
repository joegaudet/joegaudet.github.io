// Gives a demo its backend. A backend is made before the first render and before each reset, so the
// first paint has its data.
import Component from '@glimmer/component'
import { tracked } from '@glimmer/tracking'
import type Owner from '@ember/owner'
import { registerDestructor } from '@ember/destroyable'
import type { ComponentLike } from '@glint/template'

/** What a demo needs from its backend. */
export interface Prepared {
  service: { destroy: () => unknown }
}

export type DemoBody<T> = ComponentLike<{ Args: { backend: T } }>

export function prepare<T extends Prepared>(make: () => Promise<T>) {
  let next = make()
  let ready: T | undefined
  const refill = async (): Promise<void> => {
    ready = await next
  }
  const first = refill()

  class Ready extends Component<{ Args: { body: DemoBody<T> } }> {
    @tracked backend: T | undefined

    constructor(owner: Owner, args: { body: DemoBody<T> }) {
      super(owner, args)
      if (ready) this.use(owner, ready)
      else void first.then(async () => this.use(owner, await next))
    }

    private use(owner: Owner, backend: T): void {
      if (this.isDestroying) return
      // A demo has no application. The components of Biscuit find their service in this owner.
      const lookup = (name: string) => (name === 'service:biscuit' ? backend.service : undefined)
      Object.assign(owner, { lookup, factoryFor: () => undefined })
      this.backend = backend
      registerDestructor(this, () => {
        backend.service.destroy()
      })
      ready = undefined
      next = make()
      void refill()
    }

    <template>{{#if this.backend}}<@body @backend={{this.backend}} />{{/if}}</template>
  }
  return { first, Ready }
}

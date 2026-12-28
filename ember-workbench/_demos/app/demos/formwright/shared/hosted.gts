// Formwright looks for a translator, icons and services on the owner of the app. A demo page has no
// Ember application, and the owner that `renderComponent` makes has no `lookup`. So a form renders
// with a small owner of its own.
import { renderComponent } from '@ember/renderer'
import type Owner from '@ember/owner'
import type { TOC } from '@ember/component/template-only'
import type { ComponentLike } from '@glint/template'
import { modifier } from 'ember-modifier'

type Services = Record<string, (owner: Owner) => unknown>

/** `service:powerCalendar` is `service:power-calendar`, as in the resolver of an app. */
const dashed = (name: string) => name.replace(/[A-Z]/g, letter => `-${letter.toLowerCase()}`)

function ownerWith(services: Services): Owner {
  const made = new Map<string, unknown>()
  const owner = {
    lookup(asked: string): unknown {
      const name = dashed(asked)
      const make = services[name]
      if (make && !made.has(name)) made.set(name, make(owner as unknown as Owner))
      return made.get(name)
    },
    factoryFor: () => undefined,
    register: () => undefined,
    hasRegistration: (name: string) => dashed(name) in services,
  }
  return owner as unknown as Owner
}

/** `Demo` in an element that has its own owner, with the services by name (`service:file-queue`). */
export function hosted(Demo: ComponentLike, services: Services = {}): ComponentLike {
  const host = modifier((element: HTMLElement) => {
    let app: { destroy(): void } | undefined
    let gone = false
    // A modifier runs again when a tracked value that it read changes. In a microtask it reads none
    // of the values of the form, and this is still before the first paint.
    queueMicrotask(() => {
      if (gone) return
      const into = document.createElement('div')
      into.style.height = '100%'
      element.append(into)
      app = renderComponent(Demo, { into, owner: ownerWith(services) })
    })
    return () => {
      gone = true
      app?.destroy()
    }
  })
  const Hosted: TOC<{ Element: null }> = <template>
    <div style="height: 100%" {{host}}></div>
  </template>
  return Hosted
}

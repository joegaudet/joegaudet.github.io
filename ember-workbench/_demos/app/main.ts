import './shared/theme.css'
import { renderComponent } from '@ember/renderer'
import { connect, send } from './shared/host.ts'
import type { ComponentLike } from '@glint/template'

// Each folder of app/demos/ with an index.gts is a demo: app/demos/truss/models/index.gts is
// ember-workbench.dev/demos/truss/models/. Only the code of the demo of this page loads.
const demos = import.meta.glob<{ default: ComponentLike }>('./demos/**/index.gts')

async function start(): Promise<void> {
  const base = import.meta.env.BASE_URL
  const name = location.pathname.slice(base.length).replace(/(^|\/)(index\.html)?$/, '')
  const load = demos[`./demos/${name}/index.gts`]
  const root = document.querySelector<HTMLElement>('#demo')
  if (!load || !root) throw new Error(`There is no demo with the name "${name}".`)
  const { default: Demo } = await load()
  let app: { destroy(): void } | undefined
  const render = (): void => {
    app?.destroy()
    // A new element for each render. Ember keeps a record of the element, and it clears the old
    // render later, so the old element must keep its nodes.
    const into = document.createElement('div')
    root.replaceChildren(into)
    // Some components of the Workbench ask the owner for a translator. There is none. Each render has
    // its own owner, because a demo can destroy the owner and its services.
    const owner = { lookup: () => undefined }
    app = renderComponent(Demo, { into, owner })
  }
  try {
    render()
  } catch (error) {
    stop(error)
    return
  }
  connect(render)
}

/**
 * A demo that fails must not stay: Ember renders a root that failed again and again, and the frame has
 * one thread with the page around it. The page then keeps its drawing, because "ready" does not come.
 */
function stop(error: unknown): void {
  console.error(error)
  send('failed')
  location.replace('about:blank')
}

start().catch(stop)

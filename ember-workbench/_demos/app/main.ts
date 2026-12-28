import './shared/theme.css'
import { renderComponent } from '@ember/renderer'
import { connect } from './shared/host.ts'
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
    root.replaceChildren()
    app = renderComponent(Demo, { into: root })
  }
  render()
  connect(render)
}

void start()

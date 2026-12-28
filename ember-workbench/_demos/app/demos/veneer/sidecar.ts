// The render sidecar, simulated in the page. It takes a RenderRequest and gives a RenderResult, the
// contract of @veneer-ts/ssr. Ember renders the real component into an element that is not in the
// page, and the answer has its HTML. Veneer does this in Node.
import { renderComponent } from '@ember/renderer'
import Post, { type PostArgs } from './post.gts'

export interface RenderRequest {
  url: string
  headers: { 'accept-language': string }
  props: { post: { id: number; title: string } }
}

export interface RenderResult {
  status: number
  head: string
  body: string
  state: Record<string, unknown>
}

const escape = (text: string) =>
  text.replace(/[&<>]/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[char]!)

export const argsOf = ({ headers, props }: RenderRequest): PostArgs => ({
  title: props.post.title,
  date: new Date(2026, 11, 6).toLocaleDateString(
    headers['accept-language'] === 'en' ? 'en-GB' : headers['accept-language'],
    { day: 'numeric', month: 'long', year: 'numeric' },
  ),
})

export function render(request: RenderRequest): RenderResult {
  const into = document.createElement('div')
  const app = renderComponent(Post, { into, args: { ...argsOf(request) } })
  const body = into.innerHTML
    .replace(/<!--.*?-->/g, '')
    .replace(/\s+/g, ' ')
    .replace(/> </g, '><')
    .trim()
  app.destroy()
  return {
    status: 200,
    head: `<title>${escape(request.props.post.title)}</title>`,
    body,
    state: {},
  }
}

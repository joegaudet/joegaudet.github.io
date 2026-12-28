// A preview of the guide: an example in a frame of its own, so it gets the style sheet of one style, and
// its breakpoints use the width of the frame. It is a short copy of preview-frame.gts of the guide.
import Component from '@glimmer/component'
import { tracked } from '@glimmer/tracking'
import { modifier } from 'ember-modifier'
import { loadGeist } from '../_kit/stage.gts'

export interface Look {
  css: string
  dark: boolean
  rtl: boolean
  glass: boolean
}

const PAGE =
  '<!doctype html><html lang="en"><head><meta charset="utf-8"><style></style></head><body></body></html>'

export default class Preview extends Component<{
  Args: { look: Look; width: number | undefined; title: string }
  Blocks: { default: [] }
}> {
  @tracked document: Document | undefined

  setup = modifier((frame: HTMLIFrameElement) => {
    const ready = () => {
      const { contentDocument } = frame
      if (!contentDocument) return
      loadGeist(contentDocument)
      this.document = contentDocument
    }
    frame.addEventListener('load', ready, { once: true })
    return () => frame.removeEventListener('load', ready)
  })

  dress = modifier((_: Element, [document, look]: [Document, Look]) => {
    const root = document.documentElement
    document.querySelector('style')!.textContent = look.css
    root.classList.toggle('dark', look.dark)
    root.style.colorScheme = look.dark ? 'dark' : 'light'
    root.dir = look.rtl ? 'rtl' : 'ltr'
    root.dataset['jnMaterial'] = look.glass ? 'glass' : 'opaque'
  })

  <template>
    <iframe
      class="jg-frame"
      title={{@title}}
      width={{@width}}
      data-fit={{if @width undefined "true"}}
      srcdoc={{PAGE}}
      {{this.setup}}
    ></iframe>
    {{#if this.document}}
      {{#in-element this.document.body}}
        <main class="stage" {{this.dress this.document @look}}>{{yield}}</main>
      {{/in-element}}
    {{/if}}
  </template>
}

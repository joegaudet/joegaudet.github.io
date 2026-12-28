// The stage of a picture demo: one example of the Joinery guide in the middle of the window, as the
// script that makes the pictures shows it (scripts/site-screenshots.mjs of ember-joinery).
import Component from '@glimmer/component'
import type Owner from '@ember/owner'
import { Toaster } from '@ember-joinery/ember'
import { ownToasts, quiet } from './quiet.ts'
import './stage.css'

/** Geist, the type of the pictures. The demo does not wait for it, so it also works without it. */
export const GEIST = 'https://fonts.googleapis.com/css2?family=Geist:wght@100..900&display=swap'

export function loadGeist(into: Document): void {
  const link = into.createElement('link')
  link.rel = 'stylesheet'
  link.href = GEIST
  into.head.append(link)
}
loadGeist(document)

export default class Stage extends Component<{
  Args: { align?: 'start'; wide?: boolean }
  Element: HTMLElement
  Blocks: { default: [] }
}> {
  constructor(owner: Owner, args: { align?: 'start'; wide?: boolean }) {
    super(owner, args)
    ownToasts(this, owner)
    quiet(this)
  }

  <template>
    <main class="jp-stage" data-align={{@align}} data-wide={{if @wide "true"}} ...attributes>
      {{yield}}
    </main>
    <Toaster @position="bottom-center" />
  </template>
}

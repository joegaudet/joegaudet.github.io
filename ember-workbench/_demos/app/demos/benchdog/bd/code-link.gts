import Component from '@glimmer/component'
import type { CodeHostKind } from '@benchdog-ts/core'

import { codeLink } from './code-links.ts'
import type { ReleaseCode } from './code-links.ts'
import Elsewhere from './elsewhere.gts'
import { settings } from './settings.ts'

interface Signature {
  Element: HTMLSpanElement
  Args: {
    file: string
    line?: number
    release: ReleaseCode | null
    releaseName?: string
    hosts?: Record<string, CodeHostKind>
  }
}

/**
 * A file and a line as a link to the repository host at the commit of the release, with an icon
 * that opens the file in the editor of the viewer (FR-15). With no repository, the path shows as
 * text. The browser builds the link: Benchdog never calls the host (NFR-4).
 */
export default class CodeLink extends Component<Signature> {
  get link() {
    return codeLink({
      file: this.args.file,
      ...(this.args.line ? { line: this.args.line } : {}),
      release: this.args.release,
      ...(this.args.releaseName ? { releaseName: this.args.releaseName } : {}),
      ...(this.args.hosts ? { hosts: this.args.hosts } : {}),
      editor: settings.choice,
    })
  }

  get text() {
    const l = this.link
    return l.line ? `${l.path}:${l.line}` : l.path
  }

  <template>
    <span class="bd-cl" ...attributes>
      {{#if this.link.host}}
        <Elsewhere @text={{this.text}} @icon="code">
          The link opens this line at the commit of the release, on
          {{this.link.host.name}}. The shop is a sample, so there is no page at
          <code>{{this.link.host.url}}</code>
        </Elsewhere>
      {{else}}
        <span class="bd-cl-file bd-mono" title={{this.link.hint}}>{{this.text}}</span>
      {{/if}}
      {{#if this.link.editor}}
        <Elsewhere @text="Open {{this.text}} in {{this.link.editor.name}}" @icon="editor">
          The link opens the file in
          {{this.link.editor.name}}
          on your computer:
          <code>{{this.link.editor.url}}</code>
        </Elsewhere>
      {{/if}}
    </span>
  </template>
}

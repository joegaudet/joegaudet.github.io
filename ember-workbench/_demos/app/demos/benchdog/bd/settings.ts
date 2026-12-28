// The editor of the person and the folder of their checkout. The dashboard keeps them in the browser.
// The demo keeps them until Reset.
import { tracked } from '@glimmer/tracking'
import type { EditorChoice } from './code-links.ts'
import type { EditorId } from './editor-links.ts'

class Settings {
  @tracked editor: EditorId = 'vscode'
  @tracked root = ''

  get choice(): EditorChoice | null {
    return this.root.trim() ? { id: this.editor, root: this.root.trim() } : null
  }

  reset(): void {
    this.editor = 'vscode'
    this.root = ''
  }
}

export const settings = new Settings()

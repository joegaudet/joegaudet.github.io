// The navigation-bar-demo example of the guide, as in the picture: one screen of a contacts app.
// Contacts goes to the list, and Edit changes the note.
import Component from '@glimmer/component'
import { tracked } from '@glimmer/tracking'
import { fn } from '@ember/helper'
import { on } from '@ember/modifier'
import { Button, Icon, Input, NavigationBar } from '@ember-joinery/ember'
import { ChevronLeft } from '../_kit/icons.ts'
import Stage from '../_kit/stage.gts'

interface Contact {
  id: number
  name: string
  note: string
}

const CONTACTS: Contact[] = [
  { id: 1, name: 'Ada Lovelace', note: 'The first programmer.' },
  { id: 2, name: 'Grace Hopper', note: 'Wrote an early compiler.' },
  { id: 3, name: 'Katherine Johnson', note: 'Calculated flights for NASA.' },
]

export default class NavigationBarDemo extends Component {
  @tracked contacts = CONTACTS
  @tracked currentId: number | undefined = 1
  @tracked editing = false

  get current(): Contact | undefined {
    return this.contacts.find(contact => contact.id === this.currentId)
  }

  show = (contact: Contact) => (this.currentId = contact.id)
  back = () => {
    this.currentId = undefined
    this.editing = false
  }
  toggle = () => (this.editing = !this.editing)
  save = (event: Event) => {
    event.preventDefault()
    this.editing = false
  }
  setNote = (note: string) => {
    this.contacts = this.contacts.map(contact =>
      contact.id === this.currentId ? { ...contact, note } : contact,
    )
  }

  <template>
    <Stage>
      <article class="w-full max-w-sm overflow-hidden rounded-xl border">
        {{#if this.current}}
          <NavigationBar as |bar|>
            <bar.Leading>
              <Button @variant="ghost" @size="sm" {{on "click" this.back}}>
                <Icon @icon={{ChevronLeft}} data-icon="inline-start" class="jn-rtl-flip" />
                Contacts
              </Button>
            </bar.Leading>
            <bar.Title>{{this.current.name}}</bar.Title>
            <bar.Trailing>
              <Button @variant="ghost" @size="sm" {{on "click" this.toggle}}>
                {{if this.editing "Done" "Edit"}}
              </Button>
            </bar.Trailing>
          </NavigationBar>
          {{#if this.editing}}
            <form class="p-4" {{on "submit" this.save}}>
              <Input
                aria-label="Note"
                @value={{this.current.note}}
                @onValueChange={{this.setNote}}
              />
            </form>
          {{else}}
            <p class="p-4 text-sm text-muted-foreground">{{this.current.note}}</p>
          {{/if}}
        {{else}}
          <NavigationBar as |bar|><bar.Title>Contacts</bar.Title></NavigationBar>
          {{#each this.contacts key="id" as |contact|}}
            <button type="button" class="jp-row" {{on "click" (fn this.show contact)}}>
              {{contact.name}}
            </button>
          {{/each}}
        {{/if}}
      </article>
    </Stage>
  </template>
}

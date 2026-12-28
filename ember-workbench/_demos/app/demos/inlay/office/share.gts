// The Share button of a window: the people in the file, and how a different person gets in.
import type { TOC } from '@ember/component/template-only'
import { Button, Popover } from '@ember-joinery/ember'
import { htmlSafe } from '@ember/template'
import type { PeerUser } from '@inlay-ts/core'

/** The color of a person is a hex color (`peopleOf` checks it), so it is safe in a style. */
const colorOf = (person: PeerUser) => htmlSafe(`background: ${person.color}`)

const Share: TOC<{ Args: { people: PeerUser[] }; Element: HTMLButtonElement | HTMLAnchorElement }> =
  <template>
    <Popover as |pop|>
      <Button @size="sm" {{pop.trigger}} ...attributes>Share</Button>
      <pop.Content @align="end" class="of-share">
        <pop.Header>
          <pop.Title>People in this file</pop.Title>
          <pop.Description>
            This demo has no link to send: all the people are in this page. In your app, the relay
            that you host brings them in.
          </pop.Description>
        </pop.Header>
        <ul>
          {{#each @people as |person|}}
            <li><i style={{colorOf person}}></i>{{person.name}} <span>Can edit</span></li>
          {{/each}}
        </ul>
      </pop.Content>
    </Popover>
  </template>

export default Share

// The picture of the rich text field: a Tiptap editor as a control, stored as HTML.
import Component from '@glimmer/component'
import { tracked } from '@glimmer/tracking'
import { Form } from '@ember-formwright/ember'
import { registerTiptapControl } from '@ember-formwright/tiptap'
import '@ember-formwright/tiptap/theme.css'
import { hosted } from '../shared/hosted.gts'
import { pick } from '../shared/plain.ts'
import Stage from '../shared/stage.gts'

registerTiptapControl()

class Post {
  @tracked title = 'Release notes'
  @tracked body =
    '<h2>What is new</h2>' +
    '<p>Four new controls, each in its <strong>own package</strong>, so you install only ' +
    'what you <em>use</em>:</p>' +
    '<ul><li><p>Date pickers</p></li><li><p>Phone numbers</p></li>' +
    '<li><p>File uploads</p></li><li><p>Rich text</p></li></ul>'
}

class RichTextDemo extends Component {
  readonly post = new Post()

  get plain() {
    return pick(this.post, 'title', 'body')
  }

  <template>
    <Stage @label="A form with a rich text field" @model={{this.plain}}>
      <Form @model={{this.post}} @name="post" as |f|>
        <f.Field @for="title" @label="Title" />
        <f.Field
          @for="body"
          @control="rich-text"
          @label="Body"
          @hint="Markdown shortcuts work too: ## for a heading, - for a list"
          @placeholder="Write something"
        />
      </Form>
    </Stage>
  </template>
}

export default hosted(RichTextDemo)

// The Ember page of the demo. The same component makes the HTML of the server and the live page.
import Component from '@glimmer/component'
import { tracked } from '@glimmer/tracking'
import { on } from '@ember/modifier'
import { Button } from '@ember-joinery/ember'

export interface PostArgs {
  title: string
  date: string
  /** True after the app loads in the browser. */
  isLive?: boolean
}

export default class Post extends Component<{ Args: PostArgs }> {
  @tracked likes = 0

  like = (): void => {
    this.likes++
  }

  <template>
    <article>
      <h1>{{@title}}</h1>
      <p class="m">Jo Gray, {{@date}}</p>
      <p>The page is HTML from the first byte. A reader and a search engine see the text before the
        Ember app loads.</p>
      <p>Then Ember takes over the same elements.</p>
      {{#if @isLive}}
        <Button @size="sm" @variant="outline" {{on "click" this.like}}>Like ({{this.likes}})</Button>
      {{/if}}
    </article>
  </template>
}

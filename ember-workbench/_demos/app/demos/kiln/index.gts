// The first thing on the Kiln site: two stacks of pull requests. Merge the lowest one, then restack.
import Component from '@glimmer/component'
import { tracked } from '@glimmer/tracking'
import type { TOC } from '@ember/component/template-only'
import { fn, get } from '@ember/helper'
import { on } from '@ember/modifier'
import type { ComponentLike } from '@glint/template'
import { Button, Progress, ToggleGroup } from '@ember-joinery/ember'
import Frame from '../../shared/frame.gts'
import { Board, type PullRequest, type Stack } from './stacks.ts'
import './style.css'

const PATHS = {
  ring: 'M8 2.6a5.4 5.4 0 1 0 0 10.8a5.4 5.4 0 1 0 0-10.8',
  yes: 'M3 8.5l3.2 3L13 4.5',
  no: 'M4 4l8 8M12 4l-8 8',
  turn: 'M13 6.5A5.3 5.3 0 0 0 3.6 5M3 9.5A5.3 5.3 0 0 0 12.4 11M3.4 2.4V5H6M12.6 13.6V11H10',
}

const Mark: TOC<{ Args: { name: keyof typeof PATHS } }> = <template>
  <svg
    width="13"
    height="13"
    viewBox="0 0 16 16"
    fill="none"
    stroke="currentColor"
    stroke-width="1.8"
    stroke-linecap="round"
    stroke-linejoin="round"
    aria-hidden="true"
  ><path d={{get PATHS @name}} /></svg>
</template>

const Signals: TOC<{ Args: { pr: PullRequest } }> = <template>
  <span class={{if @pr.isApproved "m" "q"}}><Mark
      @name={{if @pr.isApproved "yes" "ring"}}
    />{{@pr.review}}</span>
  <span class={{if (is @pr.checks "fail") "no" "m"}}><Mark
      @name={{checkMark @pr}}
    />{{@pr.checksText}}</span>
  <span class={{if (is @pr.restack "needed") "wa" "m"}}>{{#if
      (is @pr.restack "clean")
    }}{{else}}<Mark @name="turn" />{{/if}}{{@pr.restackText}}</span>
</template>

const is = (a: unknown, b: unknown) => a === b
const checkMark = (pr: PullRequest): keyof typeof PATHS =>
  pr.checks === 'pass' ? 'yes' : pr.checks === 'fail' ? 'no' : 'ring'
const placeOf = (stack: Stack, pr: PullRequest) =>
  stack.prs.length === 1 ? 'only' : pr === stack.prs[0] ? 'top' : 'middle'
const share = (stack: Stack) => Math.round((stack.done / stack.items) * 100)
const VIEWS = ['Tree', 'Cards', 'Graph']

export default class KilnDemo extends Component {
  board = new Board()
  @tracked view = 'Tree'
  @tracked Graph: ComponentLike<{ Args: { board: Board } }> | null = null

  get selected(): PullRequest {
    return this.board.selected
  }

  get stack(): Stack {
    return this.board.stackOf(this.selected)
  }

  setView = (view: string): void => {
    if (!view) return
    this.view = view
    if (view === 'Graph' && !this.Graph)
      void import('./graph.gts').then(module => (this.Graph = module.default))
  }

  select = (pr: PullRequest): void => {
    this.board.selected = pr
  }

  act = (pr: PullRequest): void => {
    void (pr.canMerge ? this.board.merge(pr) : this.board.restack(pr))
  }

  get foot(): string {
    const { next, after, news } = this.board
    if (!next) return `${news} The next pull request needs a review or a green check.`
    if (!next.canMerge) return `${news} #${next.number} is still on the old main.`
    if (after) return `${news} Then restack #${after.number} on main.`.trim()
    return news
  }

  <template>
    <Frame @a="#c96a14" @at="#e1ad7e" @label="Stacks of pull requests" class="kn">
      <section class="kn-list" aria-label="Stacks">
        <div class="r sb lb kn-bar">
          <h2>Stacks <span class="m">{{this.board.count}} pull requests</span></h2>
          <ToggleGroup
            class="kn-views"
            @type="single"
            @value={{this.view}}
            @onValueChange={{this.setView}}
            aria-label="View"
            as |g|
          >
            {{#each VIEWS as |view|}}<g.Item @value={{view}}>{{view}}</g.Item>{{/each}}
          </ToggleGroup>
        </div>
        <div class="kn-scroll" data-view={{this.view}}>
          {{#if (is this.view "Graph")}}
            {{#if this.Graph}}<this.Graph @board={{this.board}} />{{/if}}
          {{else}}
            {{#each this.board.stacks as |stack|}}
              <div class="r kn-stack"><b class="q">{{stack.name}}</b><span
                  class="m"
                >{{stack.place}}</span></div>
              <ul>
                {{#each stack.prs key="number" as |pr|}}
                  <li>
                    <button
                      type="button"
                      aria-current={{if (is pr this.selected) "true"}}
                      data-tone={{pr.tone}}
                      data-place={{placeOf stack pr}}
                      {{on "click" (fn this.select pr)}}
                    >
                      <span class="kn-rail" aria-hidden="true"></span>
                      <span class="kn-name"><b>{{pr.title}}
                          {{#if pr.isDraft}}<span class="m">Draft</span>{{/if}}</b><span
                          class="m num"
                        >#{{pr.number}}, {{pr.issue}}</span></span>
                      <Signals @pr={{pr}} />
                    </button>
                  </li>
                {{else}}
                  <li class="m kn-empty">All of this stack is on main.</li>
                {{/each}}
              </ul>
            {{/each}}
          {{/if}}
        </div>
        <div class="r lt f1 kn-foot">
          {{#let this.board.next as |next|}}
            {{#if next}}
              <Button
                @size="sm"
                disabled={{if this.board.busy true false}}
                {{on "click" (fn this.act next)}}
              >{{if next.canMerge "Merge" "Restack"}} #{{next.number}}</Button>
            {{/if}}
          {{/let}}
          <span class="s" role="status">{{this.foot}}</span>
          <span class="m kn-sim">Simulated</span>
        </div>
      </section>
      <section class="f0 kn-side" aria-label="Pull request #{{this.selected.number}}">
        <p class="m">Pull request #{{this.selected.number}}</p>
        <h2>{{this.selected.title}}</h2>
        <div class="bx kn-checks">
          {{#if (is this.selected.checks "fail")}}
            <p class="r no q"><Mark @name="no" />1 of 9 checks fails</p>
            <p class="mo s">test-app (ember-canary)</p>
          {{else if (is this.selected.checks "run")}}
            <p class="r q"><Mark @name="ring" />9 checks run</p>
            <p class="mo s">test-app (ember-canary)</p>
          {{else}}
            <p class="r ok q"><Mark @name="yes" />9 of 9 checks pass</p>
          {{/if}}
        </div>
        <h3>Why this change exists</h3>
        <dl>
          {{#each this.selected.links as |link|}}
            <div class="r lt"><dt class="q ac">{{link.id}}</dt><dd
                class="s"
              >{{link.title}}</dd></div>
          {{/each}}
        </dl>
        <h3>{{this.stack.name}}</h3>
        <Progress
          class="kn-plan"
          @value={{share this.stack}}
          aria-label="Work items that are done"
        />
        <p class="s">{{this.stack.done}} of {{this.stack.items}} work items are done</p>
        <div class="r kn-acts">
          {{#if (is this.selected.checks "fail")}}
            <Button
              @size="sm"
              @variant="outline"
              disabled={{if this.board.busy true false}}
              {{on "click" (fn this.board.repair this.selected)}}
            >Push a fix</Button>
          {{/if}}
          {{#unless this.selected.isApproved}}
            <Button
              @size="sm"
              @variant="outline"
              {{on "click" (fn this.board.approve this.selected)}}
            >Approve</Button>
          {{/unless}}
        </div>
      </section>
    </Frame>
  </template>
}

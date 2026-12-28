// The first thing on the Jig site: a small workshop with six stories, their controls, the steps of a
// play function, and an axe check. The real shell of Jig shows the canvas in a frame of its own.
import Component from '@glimmer/component'
import { tracked } from '@glimmer/tracking'
import { fn } from '@ember/helper'
import { on } from '@ember/modifier'
import { modifier } from 'ember-modifier'
import type Owner from '@ember/owner'
import { checkA11y } from '@jig-ts/ember'
import { storyTree, type A11yViolation, type Control } from '@jig-ts/core'
import { Button, Input, NativeSelect, Slider, Switch, ToggleGroup } from '@ember-joinery/ember'
import Frame from '../../shared/frame.gts'
import { makeStories, type Story } from './stories.gts'
import './style.css'

interface Row {
  label: string
  path: string
  depth: number
  isStory: boolean
}
interface Played {
  label: string
  status: 'waits' | 'passed' | 'failed'
  error: string
}
interface Field {
  name: string
  label: string
  control: Control
}

const FIRST = 'UI/Counter/Adds twice'
const VIEWPORTS = ['1280', '768', '390']
const calm = matchMedia('(prefers-reduced-motion: reduce)')
const wait = (ms: number) => new Promise(done => setTimeout(done, ms))
const is = (a: unknown, b: unknown) => a === b
const text = (value: unknown) => String(value ?? '')
const number = (value: unknown) => Number(value) || 0
const line = (entry: { name: string; message: string }) => `${entry.name}  ${entry.message}`
const capital = (name: string) => name.charAt(0).toUpperCase() + name.slice(1)

export default class JigDemo extends Component {
  stories: Story[] = makeStories((name, message) => {
    this.log = [...this.log, { name, message }].slice(-4)
  })
  @tracked selected = FIRST
  @tracked filter = ''
  @tracked viewport = '1280'
  @tracked theme = 'dark'
  @tracked log: { name: string; message: string }[] = []
  @tracked steps: Played[] = []
  @tracked problems: A11yViolation[] = []
  /** A new number renders the story again from its start. */
  @tracked round = 1
  @tracked isPlaying = false
  #canvas: HTMLElement | null = null
  #isFirst = true
  #run = 0

  constructor(owner: Owner, args: object) {
    super(owner, args)
    Object.assign(owner, { lookup: () => undefined })
  }

  get rows(): Row[] {
    const names = this.stories.map(story => story.name)
    const rows: Row[] = []
    const walk = (nodes: ReturnType<typeof storyTree>, depth: number) => {
      for (const node of nodes) {
        rows.push({ label: node.name, path: node.path, depth, isStory: node.isLeaf })
        walk(node.children, depth + 1)
      }
    }
    walk(storyTree(names, this.filter), 0)
    return rows
  }

  get story(): Story {
    return this.stories.find(story => story.name === this.selected)!
  }

  get mounted() {
    return [{ key: `${this.selected}-${this.round}`, Template: this.story.Template }]
  }

  get fields(): Field[] {
    return Object.entries(this.story.controls).map(([name, control]) => ({
      name,
      control,
      label: control.label ?? capital(name),
    }))
  }

  valueOf = (name: string): unknown => this.story.props[name]
  isType = (field: Field, type: string): boolean => field.control.type === type
  range = (field: Field) => {
    const { min = 0, max = 100 } = field.control as { min?: number; max?: number }
    return { min, max }
  }
  options = (field: Field) => (field.control as { options?: readonly string[] }).options ?? []

  canvas = modifier((element: HTMLElement) => {
    this.#canvas = element
  })

  /** Runs after each new render of the story: its play function, then the check. */
  start = modifier((_: HTMLElement) => {
    queueMicrotask(() => void this.#play())
  })

  async #play(): Promise<void> {
    const run = ++this.#run
    const fast = this.#isFirst || calm.matches
    this.#isFirst = false
    const steps = this.story.play?.() ?? []
    this.log = []
    this.steps = steps.map(({ label }) => ({ label, status: 'waits', error: '' }))
    this.isPlaying = steps.length > 0
    for (const [i, step] of steps.entries()) {
      // One turn, so that the page shows the change before the next step reads it.
      await (fast ? Promise.resolve() : wait(450))
      if (fast) await new Promise(requestAnimationFrame)
      if (run !== this.#run || !this.#canvas || this.isDestroying) return
      let status: Played['status'] = 'passed'
      let error = ''
      try {
        step.run(this.#canvas)
      } catch (cause) {
        status = 'failed'
        error = cause instanceof Error ? cause.message : String(cause)
      }
      this.steps = this.steps.map((old, n) => (n === i ? { ...old, status, error } : old))
      if (status === 'failed') break
    }
    this.isPlaying = false
    await this.#check(run)
  }

  async #check(run: number): Promise<void> {
    await wait(250)
    if (!this.#canvas || run !== this.#run || this.isDestroying) return
    // Reset can take the canvas away while axe loads. Then there is nothing to check.
    const canvas = this.#canvas
    const problems = await checkA11y(canvas).catch((error: unknown) => {
      if (canvas.isConnected) throw error
      return []
    })
    if (run === this.#run && !this.isDestroying) this.problems = problems
  }

  select = (row: Row): void => {
    if (!row.isStory) return
    this.problems = []
    this.selected = row.path
  }

  replay = (): void => {
    this.round++
  }

  set = (name: string, value: unknown): void => {
    this.story.props[name] = value
    if (this.story.play) this.round++
    else void this.#check(this.#run)
  }

  setNumber = (field: Field, value: string | number): void => {
    const { min, max } = this.range(field)
    const next = Math.round(Number(value))
    if (Number.isFinite(next) && next >= min && next <= max) this.set(field.name, next)
  }

  setFilter = (value: string): void => {
    this.filter = value
  }

  setViewport = (value: string): void => {
    if (value) this.viewport = value
  }

  toggleTheme = (): void => {
    this.theme = this.theme === 'dark' ? 'light' : 'dark'
    void this.#check(this.#run)
  }

  <template>
    <Frame @a="#1590cf" @at="#7ec2e5" @label="A component workshop" class="jg">
      <nav class="f0 jg-side" aria-label="Stories">
        <Input
          type="search"
          placeholder="Find a story"
          aria-label="Find a story"
          @value={{this.filter}}
          @onValueChange={{this.setFilter}}
        />
        <ul>
          {{#each this.rows key="path" as |row|}}
            <li data-depth={{row.depth}}>
              {{#if row.isStory}}
                <button
                  type="button"
                  aria-current={{if (is row.path this.selected) "page"}}
                  {{on "click" (fn this.select row)}}
                >{{row.label}}</button>
              {{else}}<span class="q">{{row.label}}</span>{{/if}}
            </li>
          {{else}}
            <li class="m">No story has this name.</li>
          {{/each}}
        </ul>
      </nav>
      <div class="jg-stage">
        <div class="r sb lb jg-bar">
          <h2>{{this.selected}}</h2>
          <span class="r">
            <ToggleGroup
              class="jg-sizes"
              @type="single"
              @value={{this.viewport}}
              @onValueChange={{this.setViewport}}
              aria-label="Width of the canvas"
              as |g|
            >
              {{#each VIEWPORTS as |size|}}<g.Item @value={{size}}>{{size}}</g.Item>{{/each}}
            </ToggleGroup>
            <Button
              @size="sm"
              @variant="outline"
              aria-label="The canvas is {{this.theme}}. Change it."
              {{on "click" this.toggleTheme}}
            >{{if (is this.theme "dark") "Dark" "Light"}}</Button>
          </span>
        </div>
        <div class="dots f0 jg-canvas" data-theme={{this.theme}}>
          <div class="jg-window" data-size={{this.viewport}} {{this.canvas}}>
            {{#each this.mounted key="key" as |mounted|}}
              <div class="jg-story" {{this.start}}><mounted.Template /></div>
            {{/each}}
          </div>
        </div>
      </div>
      <section class="lt lr jg-panel" aria-label="Controls">
        <h3>Controls</h3>
        {{#each this.fields key="name" as |field|}}
          <div class="jg-field">
            {{#if (this.isType field "boolean")}}
              <label class="r">
                <Switch
                  @size="sm"
                  @checked={{if (this.valueOf field.name) true false}}
                  @onCheckedChange={{fn this.set field.name}}
                />{{field.label}}
              </label>
            {{else}}
              <label for="jg-{{field.name}}">{{field.label}}</label>
              {{#if (this.isType field "number")}}
                <Input
                  id="jg-{{field.name}}"
                  type="number"
                  @value={{text (this.valueOf field.name)}}
                  @onValueChange={{fn this.setNumber field}}
                />
                {{#let (this.range field) as |range|}}
                  <p class="s">From {{range.min}} to {{range.max}}</p>
                  <Slider
                    @min={{range.min}}
                    @max={{range.max}}
                    @value={{number (this.valueOf field.name)}}
                    @onValueChange={{fn this.setNumber field}}
                    aria-label={{field.label}}
                  />
                {{/let}}
              {{else if (this.isType field "select")}}
                <NativeSelect
                  id="jg-{{field.name}}"
                  @value={{text (this.valueOf field.name)}}
                  @onValueChange={{fn this.set field.name}}
                  as |s|
                >
                  {{#each (this.options field) as |option|}}
                    <s.Option @value={{option}}>{{option}}</s.Option>
                  {{/each}}
                </NativeSelect>
              {{else}}
                <Input
                  id="jg-{{field.name}}"
                  autocomplete="off"
                  @value={{text (this.valueOf field.name)}}
                  @onValueChange={{fn this.set field.name}}
                />
              {{/if}}
            {{/if}}
          </div>
        {{/each}}
      </section>
      <section class="lt lr jg-panel" aria-label="Interactions">
        <div class="r sb">
          <h3>Interactions</h3>
          {{#if this.steps.length}}
            <Button
              @size="xs"
              @variant="ghost"
              disabled={{this.isPlaying}}
              {{on "click" this.replay}}
            >Play again</Button>
          {{/if}}
        </div>
        <ol class="mo jg-steps">
          {{#each this.steps as |step|}}
            <li class="lb" data-status={{step.status}}>
              <svg
                width="15"
                height="15"
                viewBox="0 0 16 16"
                fill="none"
                stroke="currentColor"
                stroke-width="2"
                stroke-linecap="round"
                stroke-linejoin="round"
                role="img"
                aria-label={{step.status}}
              ><path
                  d={{if (is step.status "failed") "M4 4l8 8M12 4l-8 8" "M3 8.6 6.4 12 13 4.6"}}
                /></svg>
              <span>{{step.label}}
                {{#if step.error}}<span class="no">{{step.error}}</span>{{/if}}</span>
            </li>
          {{else}}
            <li class="m jg-none">This story has no play function.</li>
          {{/each}}
        </ol>
      </section>
      <section class="lt jg-panel" aria-label="Accessibility and actions">
        <h3>Accessibility</h3>
        {{#if this.problems.length}}
          <p class="r no jg-a11y" role="status">✕
            {{this.problems.length}}
            {{if (is this.problems.length 1) "problem" "problems"}}</p>
          {{#each this.problems as |problem|}}<p class="s jg-axe">{{problem.help}}</p>{{/each}}
        {{else}}
          <p class="r ok jg-a11y" role="status">
            <svg
              width="18"
              height="18"
              viewBox="0 0 16 16"
              fill="none"
              stroke="currentColor"
              stroke-width="2"
              stroke-linecap="round"
              stroke-linejoin="round"
              aria-hidden="true"
            ><path d="M3 8.6 6.4 12 13 4.6" /></svg>0 problems</p>
          <p class="s jg-axe">axe ran on this story.</p>
        {{/if}}
        <h3 class="jg-actions">Actions</h3>
        <pre class="s">{{#each this.log as |entry|}}<span>{{line entry}}</span>{{else}}<span
              class="m"
            >No action yet</span>{{/each}}</pre>
      </section>
    </Frame>
  </template>
}

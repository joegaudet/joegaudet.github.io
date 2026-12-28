// The frame of the guide around the card of its Card page: Preview, Template and Test, and the switches
// for the style, the base colour, the radius and the width.
import Component from '@glimmer/component'
import { tracked } from '@glimmer/tracking'
import type Owner from '@ember/owner'
import { fn } from '@ember/helper'
import { NativeSelect, Tabs, Toaster, Toggle } from '@ember-joinery/ember'
import { CodeBlock, highlightedCode } from '@ember-joinery/code-block'
import nova from '@ember-joinery/ember/joinery.css?inline'
import neutral from '@ember-joinery/ember/themes/neutral.css?inline'
import LoginCard from '../card/login-card.gts'
import templateSource from '../card/login-card.gts?raw'
import testSource from './card-demo-test.txt?raw'
import utilities from '../_kit/utilities.css?inline'
import { ownToasts, quiet } from '../_kit/quiet.ts'

import Preview, { type Look } from './preview.gts'
import './style.css'

type Css = Promise<{ default: string }>

const STYLES: Record<string, () => Css> = {
  Nova: () => Promise.resolve({ default: nova }),
  Vega: () => import('@ember-joinery/ember/styles/vega.css?inline'),
  Lyra: () => import('@ember-joinery/ember/styles/lyra.css?inline'),
  Maia: () => import('@ember-joinery/ember/styles/maia.css?inline'),
  Mira: () => import('@ember-joinery/ember/styles/mira.css?inline'),
  Luma: () => import('@ember-joinery/ember/styles/luma.css?inline'),
  Sera: () => import('@ember-joinery/ember/styles/sera.css?inline'),
  Rhea: () => import('@ember-joinery/ember/styles/rhea.css?inline'),
}
const COLOURS: Record<string, () => Css> = {
  Neutral: () => Promise.resolve({ default: neutral }),
  Stone: () => import('@ember-joinery/ember/themes/stone.css?inline'),
  Zinc: () => import('@ember-joinery/ember/themes/zinc.css?inline'),
  Mauve: () => import('@ember-joinery/ember/themes/mauve.css?inline'),
  Olive: () => import('@ember-joinery/ember/themes/olive.css?inline'),
  Mist: () => import('@ember-joinery/ember/themes/mist.css?inline'),
  Taupe: () => import('@ember-joinery/ember/themes/taupe.css?inline'),
}
const RADII = ['0', '0.3', '0.5', '0.625', '0.75', '1']
const WIDTHS = [375, 768, 1440]
const NAMES = { styles: Object.keys(STYLES), colours: Object.keys(COLOURS) }

const STAGE = `
  body { margin: 0; }
  .stage {
    box-sizing: border-box; display: flex; justify-content: center; align-items: center;
    min-height: 100vh; padding: 2.5rem; background: var(--background); color: var(--foreground);
    font: 400 1rem/1.5 Geist, system-ui, sans-serif; -webkit-font-smoothing: antialiased;
    text-rendering: optimizeLegibility;
  }
  @media (max-width: 480px) { .stage { padding: 1.5rem 1rem; } }`

const radiusName = (radius: string) => (radius === '0.625' ? '0.625 (default)' : radius)
const eq = (a: unknown, b: unknown) => a === b

export default class GuideExample extends Component {
  styles = NAMES.styles
  colours = NAMES.colours
  @tracked style = 'Nova'
  @tracked colour = 'Neutral'
  @tracked radius = '0.625'
  @tracked styleCss = nova
  @tracked colourCss = neutral
  @tracked dark = true
  @tracked rtl = false
  @tracked glass = false
  @tracked width: number | undefined

  constructor(owner: Owner, args: object) {
    super(owner, args)
    ownToasts(this, owner)
    quiet(this)
  }

  get look(): Look {
    const { dark, rtl, glass, styleCss, colourCss, radius } = this
    const tokens = `:root, .dark { --radius: ${radius}rem }`
    return { css: [styleCss, colourCss, utilities, tokens, STAGE].join('\n'), dark, rtl, glass }
  }

  setStyle = async (style: string): Promise<void> => {
    this.style = style
    const { default: css } = await STYLES[style]!()
    // A person can choose again before the file is here.
    if (this.style === style) this.styleCss = css
  }
  setColour = async (colour: string): Promise<void> => {
    this.colour = colour
    const { default: css } = await COLOURS[colour]!()
    if (this.colour === colour) this.colourCss = css
  }
  setRadius = (radius: string) => (this.radius = radius)
  setDark = (dark: boolean) => (this.dark = dark)
  setRtl = (rtl: boolean) => (this.rtl = rtl)
  setGlass = (glass: boolean) => (this.glass = glass)
  setWidth = (width: number | undefined) => (this.width = width)

  <template>
    <main aria-label="An example in the guide">
      <Tabs @defaultValue="preview" class="jg" as |t|>
        <div class="jg-bar">
          <b>Card</b>
          <t.List aria-label="Example views">
            <t.Trigger @value="preview">Preview</t.Trigger>
            <t.Trigger @value="template">Template</t.Trigger>
            <t.Trigger @value="test">Test</t.Trigger>
          </t.List>
        </div>
        <t.Content @value="preview" class="jg-panel">
          <div class="jg-tools">
            <label>
              Style
              <NativeSelect
                @size="sm"
                @value={{this.style}}
                @onValueChange={{this.setStyle}}
                as |s|
              >
                {{#each this.styles as |name|}}<s.Option
                    @value={{name}}
                  >{{name}}</s.Option>{{/each}}
              </NativeSelect>
            </label>
            <label>
              Base colour
              <NativeSelect
                @size="sm"
                @value={{this.colour}}
                @onValueChange={{this.setColour}}
                as |s|
              >
                {{#each this.colours as |name|}}<s.Option
                    @value={{name}}
                  >{{name}}</s.Option>{{/each}}
              </NativeSelect>
            </label>
            <label>
              Radius
              <NativeSelect
                @size="sm"
                @value={{this.radius}}
                @onValueChange={{this.setRadius}}
                as |s|
              >
                {{#each RADII as |radius|}}
                  <s.Option @value={{radius}}>{{radiusName radius}}</s.Option>
                {{/each}}
              </NativeSelect>
            </label>
            <Toggle
              @variant="outline"
              @size="sm"
              @pressed={{this.dark}}
              @onPressedChange={{this.setDark}}
            >Dark</Toggle>
            <Toggle
              @variant="outline"
              @size="sm"
              @pressed={{this.rtl}}
              @onPressedChange={{this.setRtl}}
            >RTL</Toggle>
            <Toggle
              @variant="outline"
              @size="sm"
              @pressed={{this.glass}}
              @onPressedChange={{this.setGlass}}
            >Glass</Toggle>
            <div class="jg-widths" role="group" aria-label="Width">
              <Toggle
                @variant="outline"
                @size="sm"
                @pressed={{eq this.width undefined}}
                @onPressedChange={{fn this.setWidth undefined}}
              >Fit</Toggle>
              {{#each WIDTHS as |width|}}
                <Toggle
                  @variant="outline"
                  @size="sm"
                  @pressed={{eq this.width width}}
                  @onPressedChange={{fn this.setWidth width}}
                >{{width}}</Toggle>
              {{/each}}
            </div>
          </div>
          <div class="jg-view">
            <Preview @look={{this.look}} @width={{this.width}} @title="The card">
              <LoginCard />
            </Preview>
          </div>
        </t.Content>
        <t.Content @value="template" class="jg-panel jg-code">
          <CodeBlock as |b|>
            <b.CopyButton @value={{templateSource}} class="jg-copy" />
            <b.Content>
              {{#each (highlightedCode templateSource "tsx") as |line|}}<b.Line
                  @code={{line}}
                />{{/each}}
            </b.Content>
          </CodeBlock>
        </t.Content>
        <t.Content @value="test" class="jg-panel jg-code">
          <CodeBlock as |b|>
            <b.CopyButton @value={{testSource}} class="jg-copy" />
            <b.Content>
              {{#each (highlightedCode testSource "tsx") as |line|}}<b.Line
                  @code={{line}}
                />{{/each}}
            </b.Content>
          </CodeBlock>
        </t.Content>
      </Tabs>
      <Toaster @position="bottom-center" />
    </main>
  </template>
}

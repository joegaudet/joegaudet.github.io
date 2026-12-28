// A card that the scripted agent asked for: one element of a Marquetry spec, with the catalog of
// Biscuit. The card reads its record from the API.
import type { TOC } from '@ember/component/template-only'
import { biscuitCatalog, biscuitRegistry } from '@biscuit-ts/marquetry'
import type { Spec } from '@ember-marquetry/core'
import { Render } from '@ember-marquetry/ember'

export const specOf = (type: string, props: Record<string, unknown>): Spec => ({
  root: 'main',
  elements: { main: { type, props } },
  state: {},
})

export const Card: TOC<{ Args: { spec: Spec } }> = <template>
  <Render @spec={{@spec}} @catalog={{biscuitCatalog}} @registry={{biscuitRegistry}} />
</template>

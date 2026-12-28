// Two people on one document in one page: each one has a copy of the document, and the copies send
// each other the changes and the presence, as a relay does. Nothing goes to the network.
import type { DocHandle } from '@dovetail-ts/crdt'
import { yjsEngine } from '@dovetail-ts/crdt-yjs'

/** The map of each demo document with the name of its file (`title`). */
export const DEMO_MAP = 'demo'

/** The origin of a change that comes from a different copy: it does not go back. */
const REMOTE = 'demo:remote'

export interface Person {
  id: string
  name: string
  color: string
}

export const ANA: Person = { id: 'ana', name: 'Ana', color: '#1d4ed8' }
export const BEN: Person = { id: 'ben', name: 'Ben', color: '#b91c1c' }

/** A new empty document of a person. */
export function documentOf(person: Person): DocHandle {
  const handle = yjsEngine().create()
  handle.awareness.setLocalStateField('user', { ...person })
  handle.awareness.setLocalStateField('person', person.id)
  return handle
}

/** Sends the changes and the presence of `from` to `to`. Returns the stop. */
function pipe(from: DocHandle, to: DocHandle): () => void {
  to.applyUpdate(from.encodeUpdate(to.encodeStateVector()), REMOTE)
  const send = () =>
    to.awareness.applyRemoteState(from.awareness.clientId, from.awareness.getLocalState())
  send()
  const stops = [
    from.onUpdate((update, origin) => {
      if (origin !== REMOTE) to.applyUpdate(update, REMOTE)
    }),
    from.awareness.onChange(change => change.local && send()),
  ]
  return () => stops.forEach(stop => stop())
}

/** Links each document to each other one. Returns the stop. */
export function link(...handles: DocHandle[]): () => void {
  const stops = handles.flatMap(from => handles.filter(to => to !== from).map(to => pipe(from, to)))
  return () => stops.forEach(stop => stop())
}

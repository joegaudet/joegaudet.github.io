// The sample of the board: six cards in three lanes.
import type { DocHandle } from '@dovetail-ts/crdt'
import { createDoc, openDoc } from '@inlay-ts/core'
import { board } from '@inlay-ts/lattice'
import { tagsOn } from './board-data.ts'
import { DEMO_MAP } from './pair.ts'

export function seedBoard(handle: DocHandle): void {
  createDoc(handle, 'board')
  handle.map(DEMO_MAP).set('title', 'Release board')
  const cards = board(openDoc(handle, 'board'), { lane: 'status' })
  cards.add({
    id: 'c1',
    title: 'Write the PRD',
    status: 'done',
    ...tagsOn('Docs'),
    assignee: 'Jo Grant',
    due: '2026-12-18',
  })
  cards.add({
    id: 'c2',
    title: 'Build the relay',
    status: 'doing',
    ...tagsOn('Relay'),
    assignee: 'Mara Kim',
    due: '2026-12-29',
  })
  cards.add({
    id: 'c3',
    title: 'Ship the demos',
    status: 'todo',
    ...tagsOn('Site', 'Q/A'),
    assignee: 'Ali Ono',
    due: '2027-01-08',
  })
  cards.add({
    id: 'c4',
    title: 'Record the demo video',
    status: 'todo',
    ...tagsOn('Site'),
    assignee: 'Rui Tan',
  })
  cards.add({
    id: 'c5',
    title: 'Write the release notes',
    status: 'todo',
    ...tagsOn('Docs'),
    assignee: 'Jo Grant',
    due: '2027-01-12',
  })
  cards.add({ id: 'c6', title: 'Choose the engines', status: 'done', assignee: 'Mara Kim' })
}

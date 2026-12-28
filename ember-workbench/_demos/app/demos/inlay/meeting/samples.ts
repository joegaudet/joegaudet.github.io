// The other documents of order 1042. They load when a person opens one, because their editors do.
import type { DocHandle } from '@dovetail-ts/crdt'
import { createDoc, openDoc } from '@inlay-ts/core'
import { board } from '@inlay-ts/lattice'
import { writeSheetOps } from '@inlay-ts/lattice/sheet'
import { BoardAppPane } from '../office/board-app.gts'
import { tagsOn } from '../office/board-data.ts'
import { DocsPane } from '../office/docs.gts'
import { DEMO_MAP } from '../office/pair.ts'
import { bullets, paragraph, writeRichText } from '../office/rich-text-state.ts'
import { SheetPane, budgetOps, budgetValues, type SheetItem } from '../office/sheet-pane.gts'
import { SlidesPane, seedSlides } from '../office/slides.gts'
import { WhiteboardPane } from '../office/whiteboard.gts'

const COSTS: readonly SheetItem[] = [
  ['White oak, per board', 212, 7],
  ['Hardwax oil, per can', 58, 2],
  ['Shop hours', 85, 26],
]

const named = (handle: DocHandle, title: string) => handle.map(DEMO_MAP).set('title', title)

const SEEDS: Record<string, (handle: DocHandle) => void> = {
  costs: handle => {
    createDoc(handle, 'sheet')
    named(handle, 'Costs')
    writeSheetOps(handle, budgetOps(COSTS, 'Costs'))
  },
  review: handle =>
    seedSlides(
      handle,
      [
        {
          id: 'table',
          title: 'Oak dining table',
          body: [
            paragraph('For Harlow and Reyes. Order 1042.'),
            bullets('2.2 m long, 1 m wide', 'Seats eight', 'Quartersawn white oak'),
          ],
        },
        {
          id: 'finish',
          title: 'The finish',
          body: [paragraph('Hardwax oil, two coats. It is safe for food.')],
        },
        {
          id: 'dates',
          title: 'The dates',
          body: [bullets('Mill on Monday', 'Glue on Wednesday', 'Ship on Friday 15 January')],
        },
      ],
      'Client review',
    ),
  sprint: handle => {
    createDoc(handle, 'board')
    named(handle, 'Sprint')
    const cards = board(openDoc(handle, 'board'), { lane: 'status' })
    cards.add({
      id: 'k1',
      title: 'Drill the draw bores',
      status: 'todo',
      ...tagsOn('Table'),
      assignee: 'Jo Gray',
      due: '2027-01-05',
    })
    cards.add({ id: 'k2', title: 'Shape the edge', status: 'todo', ...tagsOn('Table') })
    cards.add({
      id: 'k3',
      title: 'Cut the tenons',
      status: 'doing',
      ...tagsOn('Table'),
      assignee: 'Mina Okafor',
      due: '2026-12-30',
    })
    cards.add({
      id: 'k4',
      title: 'Buy the oak',
      status: 'done',
      ...tagsOn('Stock'),
      assignee: 'Jo Gray',
    })
  },
  text: handle => {
    named(handle, 'Notes')
    writeRichText(handle, 'default', { type: 'doc', content: [{ type: 'paragraph' }] })
  },
  whiteboard: handle => {
    createDoc(handle, 'whiteboard')
    named(handle, 'Whiteboard')
  },
}

export const seedOf = (id: string) => SEEDS[id] ?? SEEDS['text']!
export const costValues = budgetValues(COSTS)
export { BoardAppPane, DocsPane, SheetPane, SlidesPane, WhiteboardPane }

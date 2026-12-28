// The icons of the meeting: the ones of the drawing, in the form that the Joinery `<Icon>` takes.
import type { IconElement, IconNode } from '@ember-joinery/ember'

const path = (d: string): IconElement => ['path', { d }]
const rect = (x: number, y: number, width: number, height: number, rx: number): IconElement => [
  'rect',
  { x, y, width, height, rx },
]

export const MIC: IconNode = [rect(9, 3, 6, 11, 3), path('M5 11a7 7 0 0 0 14 0M12 18v3')]
export const MIC_OFF: IconNode = [...MIC, path('M4 3l16 18')]
export const CAMERA: IconNode = [rect(2, 6, 13, 12, 2), path('M15 11l6-4v10l-6-4')]
export const CAMERA_OFF: IconNode = [...CAMERA, path('M3 3l18 18')]
export const PRESENT: IconNode = [
  rect(3, 4, 18, 12, 2),
  path('M12 13V7M9.5 9.5 12 7l2.5 2.5M8 20h8'),
]
export const HAND: IconNode = [
  path(
    'M7 12V6.5a1.5 1.5 0 0 1 3 0V11V4.5a1.5 1.5 0 0 1 3 0V11V5.5a1.5 1.5 0 0 1 3 0V12V8a1.5 1.5 0 0 1 3 0v6a7 7 0 0 1-13 3.5L4 14.5a1.6 1.6 0 0 1 2.6-1.9L7 13',
  ),
]
export const PANEL: IconNode = [path('M4 5h16v11H9l-5 4Z')]
export const LEAVE: IconNode = [path('M9 4H5v16h4M10 12h10M16 8l4 4-4 4')]
export const KIND_ICONS: Record<string, IconNode> = {
  text: [path('M6 3h8l4 4v14H6ZM9 12h6M9 16h6')],
  sheet: [rect(4, 4, 16, 16, 1.5), path('M4 10h16M4 15h16M10 4v16')],
  slides: [path('M4 4h16v11H4ZM12 15v5M8 20h8')],
  board: [path('M6 5v13M12 5v8M18 5v11')],
  whiteboard: [path('M4 4h16v10l-6 6H4zM14 20v-6h6')],
}

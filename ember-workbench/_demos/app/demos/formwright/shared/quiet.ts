// Work that a person would do with a click, done for the first paint: it must not take the focus.
import { modifier } from 'ember-modifier'

/**
 * Runs `work` after the first render, while the element cannot get the focus. So a submit shows its
 * errors and a calendar opens, and the page that shows the demo keeps the focus.
 */
export const quietly = modifier(
  (element: HTMLElement, [work]: [(element: HTMLElement) => unknown]) => {
    let gone = false
    void Promise.resolve().then(async () => {
      if (gone) return
      element.inert = true
      await work(element)
      // The form and the calendar move the focus after their render.
      await new Promise(resolve => setTimeout(resolve, 400))
      element.inert = false
    })
    return () => {
      gone = true
    }
  },
)

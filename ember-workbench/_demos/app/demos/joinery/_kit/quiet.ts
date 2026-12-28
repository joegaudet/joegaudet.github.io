// What each demo of Joinery does before a person uses it: nothing that the page can feel.
import { destroy, registerDestructor } from '@ember/destroyable'
import type Owner from '@ember/owner'

/**
 * Makes the owner that `renderComponent` gives a demo good enough for Joinery. The toasts are a service,
 * and Joinery keeps one for each owner. It must have a `lookup`, and these demos register nothing.
 */
export function ownToasts(demo: object, owner: Owner): void {
  Object.assign(owner, { lookup: () => undefined, factoryFor: () => undefined })
  registerDestructor(demo, () => destroy(owner))
}

const full = (): boolean => document.documentElement.hasAttribute('data-full')

/**
 * Keeps a demo quiet in its page until a person uses it. A dialog or a menu that is open at the start
 * takes the focus and stops the wheel. In a frame, that takes them from the page.
 */
export function quiet(demo: object): void {
  const keepFocus = (event: Event): void => {
    event.preventDefault()
    event.stopImmediatePropagation()
  }
  const passWheel = (event: Event): void => {
    if (!full()) event.stopPropagation()
  }
  const wake = (): void => {
    document.removeEventListener('focusScope.autoFocusOnMount', keepFocus, true)
  }
  document.addEventListener('focusScope.autoFocusOnMount', keepFocus, true)
  document.addEventListener('pointerdown', wake, true)
  document.addEventListener('keydown', wake, true)
  document.body.addEventListener('wheel', passWheel, { passive: true })
  registerDestructor(demo, () => {
    wake()
    document.removeEventListener('pointerdown', wake, true)
    document.removeEventListener('keydown', wake, true)
    document.body.removeEventListener('wheel', passWheel)
  })
}

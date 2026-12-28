// The messages between a demo and the page that shows it (live-demos/embed.js of the hub).
//
//   demo to page: { wb: 'ready' }   the first paint is done, so the page can show the demo
//                 { wb: 'used' }    a person used the demo: the page hides the tags and shows Reset
//                 { wb: 'failed' }  the demo did not start: the page keeps its drawing
//                 { wb: 'close' }   Escape, when nothing in the demo used the key
//   page to demo: { wb: 'reset' }   render the demo again from the start
//                 { wb: 'full', on } the demo is open at the full size, or it is in the page again

export const send = (wb: string): void => {
  if (window.parent !== window) window.parent.postMessage({ wb }, '*')
}

const setFull = (on: boolean): void => {
  document.documentElement.toggleAttribute('data-full', on)
}

export function connect(render: () => void): void {
  // On its own page (not in a frame) a demo has the full size.
  setFull(window.parent === window)
  window.addEventListener('message', event => {
    if (event.source !== window.parent) return
    const data = event.data as { wb?: string; on?: boolean } | null
    if (data?.wb === 'reset') render()
    if (data?.wb === 'full') setFull(Boolean(data.on))
  })
  const used = (): void => send('used')
  window.addEventListener('pointerdown', used, { capture: true })
  window.addEventListener('keydown', event => {
    if (event.key === 'Escape') {
      // A menu or a dialog of the demo gets the key first.
      setTimeout(() => event.defaultPrevented || send('close'))
    } else if (event.key !== 'Tab' && event.key !== 'Shift') used()
  })
  void document.fonts.ready.then(() =>
    requestAnimationFrame(() => requestAnimationFrame(() => send('ready'))),
  )
}

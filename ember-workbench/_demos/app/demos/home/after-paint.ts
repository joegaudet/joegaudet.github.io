/** Ends when the first paint is done and the page can show the demo. The large parts load after it. */
export const afterPaint = async (): Promise<void> => {
  await document.fonts.ready
  for (let i = 0; i < 4; i++) await new Promise(requestAnimationFrame)
  await new Promise(done => setTimeout(done, 100))
}

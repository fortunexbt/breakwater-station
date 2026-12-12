// Let the browser paint the menu and handle input between asset and GPU batches.
export function yieldToUI(): Promise<void> {
  return new Promise((resolve) => {
    if (!document.hidden && 'requestIdleCallback' in window) {
      window.requestIdleCallback(() => resolve(), { timeout: 48 })
    } else {
      setTimeout(resolve, 0)
    }
  })
}

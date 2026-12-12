import { $, required } from './dom'

export function sharing() {
  if (!['https:', 'http:'].includes(location.protocol)) return
  const area = $('shareArea')
  const share = $('share')
  const status = required(share.querySelector('span'))
  const url = location.origin + location.pathname
  const link = $('link') as HTMLInputElement
  let timer = 0
  area.hidden = false
  share.onclick = async () => {
    clearTimeout(timer)
    if (navigator.share) {
      try {
        await navigator.share({ title: document.title, url })
        return
      } catch (error) {
        if (error instanceof Error && error.name === 'AbortError') return
      }
    }
    try {
      await navigator.clipboard.writeText(url)
      status.textContent = 'Link copied'
      timer = window.setTimeout(() => {
        status.textContent = 'Share'
      }, 2400)
    } catch {
      link.value = url
      link.hidden = false
      link.focus()
      link.select()
      link.onblur = () => {
        link.hidden = true
      }
    }
  }
}

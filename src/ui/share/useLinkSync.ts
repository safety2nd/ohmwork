import { useEffect } from 'react'
import { decodeCircuit, encodeCircuit } from '../../core'
import { strings } from '../../i18n'
import { editorStore } from '../store'
import { readLinkText, shareUrl } from './location'

/**
 * Keep the address bar's link in step with the circuit (so a reload keeps the work and the link
 * is always ready to share), and open a circuit when a different link is pasted into this tab.
 */
export function useLinkSync(): void {
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined
    const unsubscribe = editorStore.subscribe((state, previous) => {
      if (state.circuit === previous.circuit) return
      clearTimeout(timer)
      timer = setTimeout(() => {
        history.replaceState(history.state, '', `#${encodeCircuit(editorStore.getState().circuit)}`)
      }, 250)
    })
    const onHashChange = () => {
      const text = readLinkText()
      const store = editorStore.getState()
      if (!text || text === encodeCircuit(store.circuit)) return
      const circuit = decodeCircuit(text)
      if (circuit) store.loadCircuit(circuit)
      else store.showToast(strings.share.badLink)
    }
    window.addEventListener('hashchange', onHashChange)
    return () => {
      unsubscribe()
      clearTimeout(timer)
      window.removeEventListener('hashchange', onHashChange)
    }
  }, [])
}

/** The phone's share sheet on touch devices; otherwise copy the link. */
export async function shareCurrentCircuit(): Promise<void> {
  const { circuit, showToast } = editorStore.getState()
  const url = shareUrl(circuit)
  const touch = window.matchMedia?.('(pointer: coarse)').matches ?? false
  if (touch && typeof navigator.share === 'function') {
    try {
      await navigator.share({ title: strings.share.title, url })
      return
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') return
    }
  }
  try {
    await navigator.clipboard.writeText(url)
    showToast(strings.share.copied)
  } catch {
    window.prompt(strings.share.copyPrompt, url)
  }
}

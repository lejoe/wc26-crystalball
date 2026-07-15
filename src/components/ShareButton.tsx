import { useRef, useState } from 'react'
import { useStore } from '../store'
import { buildShareUrl } from '../share'

/** Copies a link encoding the current predictions (see src/share.ts). */
export function ShareButton({ enabled }: { enabled: boolean }) {
  const [copied, setCopied] = useState(false)
  const timer = useRef<number>()

  const share = async () => {
    const url = buildShareUrl(useStore.getState())
    try {
      await navigator.clipboard.writeText(url)
      setCopied(true)
      window.clearTimeout(timer.current)
      timer.current = window.setTimeout(() => setCopied(false), 2000)
    } catch {
      // Clipboard unavailable (e.g. insecure context) — offer the share
      // sheet, or as a last resort show the link for manual copying.
      if (navigator.share) navigator.share({ url }).catch(() => {})
      else prompt('Copy this link to share your predictions:', url)
    }
  }

  return (
    <button
      className="share-btn"
      disabled={!enabled}
      onClick={share}
      title={enabled ? 'Copy a link to your current predictions' : 'Make a prediction first'}
    >
      {copied ? 'Link copied ✓' : 'Share my predictions'}
    </button>
  )
}

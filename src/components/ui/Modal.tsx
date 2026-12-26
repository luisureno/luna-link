'use client'

import { useEffect, useId, useRef } from 'react'
import { createPortal } from 'react-dom'
import { X } from 'lucide-react'

interface ModalProps {
  title: string
  onClose: () => void
  children: React.ReactNode
}

/**
 * A form that opens over the page. Slides up from the bottom on phones, centered on bigger screens.
 * It is drawn at the end of <body>, so the menu can never cover it. Tapping outside does not close it,
 * so typed answers are not lost by accident.
 */
export function Modal({ title, onClose, children }: ModalProps) {
  const titleId = useId()
  const panelRef = useRef<HTMLDivElement>(null)
  const closeRef = useRef(onClose)
  useEffect(() => { closeRef.current = onClose })

  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null
    const previousOverflow = document.body.style.overflow
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') closeRef.current() }
    document.body.style.overflow = 'hidden'
    document.addEventListener('keydown', onKey)
    panelRef.current?.focus()
    return () => {
      document.body.style.overflow = previousOverflow
      document.removeEventListener('keydown', onKey)
      opener?.focus()
    }
  }, [])

  return createPortal(
    <div className="fixed inset-0 z-[3000] flex items-end justify-center bg-black/50 sm:items-center sm:p-4">
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        className="flex max-h-[92dvh] w-full flex-col overflow-hidden rounded-t-sheet bg-white outline-none sm:max-w-lg sm:rounded-sheet"
      >
        <div className="flex shrink-0 items-center justify-between border-b border-line py-1 pl-5 pr-2">
          <h2 id={titleId} className="text-xl font-bold tracking-[-0.3px] text-ink">{title}</h2>
          <button type="button" onClick={onClose} aria-label="Close" className="flex h-12 w-12 items-center justify-center text-ink">
            <X size={22} />
          </button>
        </div>
        <div className="overflow-y-auto overscroll-contain pb-[env(safe-area-inset-bottom)]">{children}</div>
      </div>
    </div>,
    document.body
  )
}

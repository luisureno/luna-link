'use client'

import { useEffect, useRef, useState } from 'react'
import { MapPin } from 'lucide-react'
import { field } from '@/components/trucks/styles'
import { useLanguage } from '@/context/LanguageContext'

/** Long enough that a fast typer asks once, not for every letter. */
const WAIT = 350

interface Idea {
  address: string
  /** This company has been there. */
  used: boolean
}

interface StreetBoxProps {
  id: string
  street: string
  /** City and state typed so far, to look there. */
  town: string
  onType: (street: string) => void
  /** The whole address, picked from the list. */
  onPick: (address: string) => void
}

/** The street box. While someone types, it lists whole addresses to tap. Typing on without picking one is always fine. */
export function StreetBox({ id, street, town, onType, onPick }: StreetBoxProps) {
  const { t } = useLanguage()
  const [ideas, setIdeas] = useState<Idea[]>([])
  const [at, setAt] = useState(-1)
  /** What was typed last. Null when the text came from somewhere else, so opening a form or picking does not start a search. */
  const [typed, setTyped] = useState<string | null>(null)
  const townRef = useRef(town)
  useEffect(() => { townRef.current = town })

  useEffect(() => {
    if (typed === null || typed.trim().length < 3) return
    const stop = new AbortController()
    const timer = setTimeout(() => {
      fetch('/api/address-ideas', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ text: typed, town: townRef.current }), signal: stop.signal })
        .then(response => (response.ok ? response.json() : { ideas: [] }))
        .then(({ ideas }: { ideas: Idea[] }) => { if (!stop.signal.aborted) { setIdeas(ideas); setAt(-1) } })
        // No signal: they can type the rest
        .catch(() => {})
    }, WAIT)
    return () => { clearTimeout(timer); stop.abort() }
  }, [typed])

  function close() {
    setTyped(null)
    setIdeas([])
    setAt(-1)
  }

  function pick(idea: Idea) {
    onPick(idea.address)
    close()
  }

  function onKeyDown(e: React.KeyboardEvent) {
    if (ideas.length === 0) return
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault()
      setAt(now => (now + (e.key === 'ArrowDown' ? 1 : now < 0 ? 0 : -1) + ideas.length) % ideas.length)
    } else if (e.key === 'Enter' && at >= 0) {
      e.preventDefault()
      pick(ideas[at])
    } else if (e.key === 'Escape') {
      // Only the list, not the form around it
      e.preventDefault()
      e.nativeEvent.stopImmediatePropagation()
      close()
    }
  }

  const open = ideas.length > 0
  return (
    <>
      <input
        id={id} autoComplete="off" maxLength={200} placeholder={t('address.street')} className={field} value={street}
        role="combobox" aria-autocomplete="list" aria-expanded={open} aria-controls={`${id}-ideas`} aria-activedescendant={at >= 0 ? `${id}-idea-${at}` : undefined}
        onChange={e => {
          onType(e.target.value)
          setTyped(e.target.value)
          if (e.target.value.trim().length < 3) setIdeas([])
        }}
        onKeyDown={onKeyDown} onBlur={close}
      />
      {open && (
        <div className="mt-1.5 overflow-hidden rounded-control border border-line bg-white shadow-sm">
          <ul id={`${id}-ideas`} role="listbox" aria-label={t('address.ideas')}>
            {ideas.map((idea, i) => (
              <li
                key={idea.address} id={`${id}-idea-${i}`} role="option" aria-selected={i === at}
                // Keeps the box focused, so the list is still there when the tap lands
                onMouseDown={e => e.preventDefault()} onClick={() => pick(idea)}
                className={`flex min-h-12 cursor-pointer items-center gap-2.5 border-b border-line px-3.5 py-2 text-base text-ink hover:bg-fill ${i === at ? 'bg-fill' : ''}`}
              >
                <MapPin size={18} aria-hidden className="shrink-0 text-muted" />
                <span className="min-w-0 flex-1 break-words">{idea.address}</span>
                {idea.used && <span className="shrink-0 text-[13px] text-muted">{t('address.used')}</span>}
              </li>
            ))}
          </ul>
          <p className="px-3.5 py-1.5 text-[12px] text-muted">© OpenStreetMap</p>
        </div>
      )}
    </>
  )
}

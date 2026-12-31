import type { Metadata } from 'next'
import Link from 'next/link'
import { Demo } from '@/components/home/Demo'
import { DemoTabs } from '@/components/home/DemoTabs'
import { Waitlist } from '@/components/home/Waitlist'
import { BrandMark } from '@/components/ui/BrandMark'
import { Logo } from '@/components/ui/Logo'
import { ACCEPTS_REQUESTS, BRAND } from '@/lib/brand'

export const metadata: Metadata = { title: `${BRAND.name} · ${BRAND.tagline}`, description: `${BRAND.fullName}. Simple software for porta potty rentals: your units, jobs, routes and clients in one place.` }

// Everything on this page must already work in the app. No made-up reviews, customers or numbers.

const QUESTIONS = [
  { ask: 'What happens when I join the waitlist?', answer: 'You get a spot in line. When it’s your turn we email you a link to set up your business, and you start for free.' },
  { ask: 'Do I need to download anything?', answer: 'No. It opens in the browser on your phone, tablet or computer.' },
  { ask: 'What if it’s just me?', answer: 'Then it’s all in one place for you: the office and the driving, with one login.' },
  { ask: 'What does a stranger see if they scan a unit?', answer: 'Only its number, your business name, and when it was last serviced, with a photo if there is one. Never the client or the address.' },
  { ask: 'Can I send invoices with it?', answer: 'Not yet. That’s what we’re building next.' },
]

const wrap = 'mx-auto max-w-6xl px-5 md:px-8'
const heading = 'text-[26px] font-extrabold leading-[1.15] tracking-[-0.02em] text-balance md:text-[34px]'
const button = 'inline-flex min-h-12 items-center justify-center rounded-control px-7 text-base font-bold'
const ring = 'focus:outline-none focus-visible:ring-4 focus-visible:ring-accent'

// /dashboard sends signed-out visitors to login, and everyone else to their own start screen.
const APP_HREF = '/dashboard'

export default function HomePage() {
  return (
    <div className="min-h-screen bg-page text-[17px] leading-normal text-ink">
      {/* No bar of its own: it is part of the black top and scrolls away with it */}
      <header className="bg-black text-white">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-3 px-6 pt-5 md:px-8 md:pt-8 lg:px-12">
          <Link href="/" className={`flex items-center rounded-control ${ring}`}>
            {/* The mark has black space around it, so pull it back to line up with the page edge */}
            <BrandMark className="-ml-[7px] h-16 w-16 shrink-0" />
            <Logo className="text-[24px] sm:text-[26px]" />
          </Link>
          <nav className="flex shrink-0 items-center gap-1 text-base font-semibold">
            <a href="#demos" className={`hidden min-h-11 items-center rounded-control px-4 hover:bg-white/15 md:inline-flex ${ring}`}>See it work</a>
            {ACCEPTS_REQUESTS && <a href="#waitlist" className={`hidden min-h-11 items-center rounded-control px-4 hover:bg-white/15 md:inline-flex ${ring}`}>Join the waitlist</a>}
            <a href="#questions" className={`hidden min-h-11 items-center rounded-control px-4 hover:bg-white/15 md:inline-flex ${ring}`}>Questions</a>
            <Link href={APP_HREF} className={`ml-2 inline-flex min-h-11 items-center rounded-control border-2 border-white/40 px-5 hover:border-white hover:bg-white/15 ${ring}`}>Log in</Link>
          </nav>
        </div>
      </header>

      <main>
        {/* The demo sits half on the black and half on the page. Pulled up 1px so no line shows under the menu. */}
        <section className="-mt-px bg-[linear-gradient(#000_calc(100%-140px),var(--color-page)_calc(100%-140px))] pt-10 text-white md:pt-14">
          <div className={`${wrap} flex flex-col items-center text-center`}>
            <p className="mb-3 text-base font-semibold text-balance text-white/80">{BRAND.fullName}</p>
            <h1 className="max-w-4xl text-[36px] font-extrabold leading-[1.05] tracking-[-0.03em] text-balance md:text-[52px]">{BRAND.tagline}</h1>
            <p className="mt-4 max-w-xl text-lg text-balance text-white/80">Simple software for porta potty rentals. Know where every unit is, and which one needs you next.</p>
            <div className="mt-6 flex w-full flex-col sm:w-auto">
              {ACCEPTS_REQUESTS
                ? <a href="#waitlist" className={`${button} bg-accent text-ink hover:bg-[#E9773F] ${ring}`}>Join the waitlist</a>
                : <Link href={APP_HREF} className={`${button} bg-accent text-ink hover:bg-[#E9773F] ${ring}`}>Open the app</Link>}
            </div>
            <Demo wide clip="office" about="The Today page on a computer: a day of the week, then a map of every unit" className="grow-in mt-10 max-w-4xl !border-[#3A3A38]" />
          </div>
        </section>

        <section id="demos" className={`${wrap} rise-in py-16 md:py-20`}>
          <h2 className={`${heading} text-center`}>Software shouldn’t be hard to figure out</h2>
          <p className="mx-auto mt-3 max-w-xl text-center text-muted">So we kept it simple: big buttons, plain words, and only what you need. This is the real app, so see for yourself.</p>
          <DemoTabs />
          <p className="mx-auto mt-14 max-w-2xl text-center text-muted"><strong className="text-ink">Also inside:</strong> repeat service, photos of the work, truck checks, directions, and everything in English and Spanish.</p>
        </section>

        <section className="bg-sand">
          <div className={`${wrap} rise-in grid items-center gap-12 py-16 md:grid-cols-2 md:py-20`}>
            <div className="text-center md:text-left">
              <h2 className={heading}>Drivers see their stops. That’s it.</h2>
              <p className="mt-3 text-ink/75">Where to go, what to do, and a button when it’s done. Your client list, jobs and billing stay in the office.</p>
            </div>
            <Demo clip="driver" about="A driver’s phone: opening today’s stop, then finishing it" className="mx-auto" />
          </div>
        </section>

        {ACCEPTS_REQUESTS && <section id="waitlist" className="bg-black text-white"><div className={`${wrap} rise-in py-16 md:py-20`}><Waitlist /></div></section>}

        <section id="questions">
          <div className="rise-in mx-auto max-w-3xl px-5 py-16 md:px-8 md:py-20">
            <h2 className={`${heading} text-center`}>Questions</h2>
            <div className="mt-8 divide-y divide-line rounded-card border border-line bg-white px-5 md:px-6">
              {QUESTIONS.map(({ ask, answer }) => (
                <details key={ask} className="group">
                  <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-4 py-4 text-base font-bold [&::-webkit-details-marker]:hidden">
                    {ask}<span aria-hidden className="text-2xl font-normal text-muted transition-transform group-open:rotate-45">+</span>
                  </summary>
                  <p className="pb-5 text-muted">{answer}</p>
                </details>
              ))}
            </div>
          </div>
        </section>
      </main>

      <footer className="bg-black px-5 py-8 text-center text-base text-white/75">
        © {new Date().getFullYear()} {BRAND.name} · Maps © OpenStreetMap
      </footer>
    </div>
  )
}

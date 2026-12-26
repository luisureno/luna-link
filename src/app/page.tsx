import Link from 'next/link'
import { Inter } from 'next/font/google'
import { ACCEPTS_REQUESTS, BRAND } from '@/lib/brand'
import { Plans } from '@/components/home/Plans'
import { Logo } from '@/components/ui/Logo'

const inter = Inter({ subsets: ['latin'] })

const FEATURES = [
  { title: 'Know where every unit is', text: 'See which units are out, which are in the yard, and which need a repair.' },
  { title: 'Give drivers a clear list', text: 'Today’s stops in order, with directions, a call button and a photo when the work is done.' },
  { title: 'Scan a unit to log it', text: 'Point a phone at the sticker. The service date and location save themselves.' },
  { title: 'Bill for the work you did', text: 'Rentals and finished services go straight onto the invoice.' },
]

const STOPS = [
  { name: 'Sample Event Rentals', job: 'Drop off · 6 units', status: 'On site', chip: 'bg-[#111111] text-white' },
  { name: 'Sample Builders', job: 'Service · 8 units', status: 'Next', chip: 'bg-[#FBE3D6] text-[#7A2E0E]' },
  { name: 'Sample Farm Supply', job: 'Pick up · 4 units', status: 'Later', chip: 'bg-[#EFEFEB] text-[#111111]' },
]

// /dashboard sends signed-out visitors to login, and everyone else to their own start screen.
const APP_HREF = '/dashboard'

export default function HomePage() {
  return (
    <div className={`${inter.className} min-h-screen bg-[#F6F6F4] text-[17px] leading-normal text-[#111111]`}>
      <header className="mx-auto flex max-w-6xl items-center justify-between px-5 py-5 md:px-8">
        <div>
          <Logo className="text-[34px]" />
          <p className="mt-1 text-sm text-[#555555]">{BRAND.tagline}</p>
        </div>
        <div className="flex items-center gap-1">
          {ACCEPTS_REQUESTS && <a href="#plans" className="inline-flex min-h-11 items-center px-3 text-base font-semibold sm:px-4">Plans</a>}
          <Link href={APP_HREF} className="inline-flex min-h-11 items-center rounded-control border border-[#D0D0CB] bg-white px-5 text-base font-semibold">
            Log in
          </Link>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-5 pb-20 md:px-8">
        <section className="grid items-center gap-10 py-10 md:grid-cols-2 md:py-20">
          <div>
            <span aria-hidden className="mb-6 block h-[5px] w-7 rounded-full bg-[#DB6230]" />
            <h1 className="text-[42px] font-extrabold leading-[1.05] tracking-[-0.03em] md:text-[60px]">
              Porta potty rentals, kept simple.
            </h1>
            <p className="mt-5 max-w-md text-xl text-[#555555]">
              One place for your units, your stops and your invoices. Big buttons, plain words, nothing extra.
            </p>
            <Link href={APP_HREF} className="mt-8 flex min-h-12 w-full items-center justify-center rounded-control bg-[#111111] px-8 text-lg font-semibold text-white sm:inline-flex sm:w-auto">
              Open the app
            </Link>
          </div>

          <div className="rounded-card border border-[#E4E4E0] bg-white p-5 md:p-7">
            <h2 className="text-2xl font-bold tracking-tight">Next stops</h2>
            <p className="text-base text-[#555555]">Example</p>
            <ul className="mt-4 space-y-3">
              {STOPS.map(stop => (
                <li key={stop.name} className="flex items-center justify-between gap-3 rounded-control border border-[#E4E4E0] px-4 py-3.5">
                  <div>
                    <p className="text-lg font-bold leading-snug">{stop.name}</p>
                    <p className="text-base text-[#555555]">{stop.job}</p>
                  </div>
                  <span className={`shrink-0 rounded-full px-3 py-1.5 text-sm font-bold ${stop.chip}`}>{stop.status}</span>
                </li>
              ))}
            </ul>
          </div>
        </section>

        <section>
          <h2 className="text-[32px] font-extrabold tracking-[-0.02em]">What we’re building</h2>
          <dl className="mt-6 divide-y divide-[#E4E4E0] rounded-card border border-[#E4E4E0] bg-white px-5 md:px-8">
            {FEATURES.map(feature => (
              <div key={feature.title} className="grid gap-1 py-6 md:grid-cols-2 md:gap-8">
                <dt className="text-xl font-bold">{feature.title}</dt>
                <dd className="text-lg text-[#555555]">{feature.text}</dd>
              </div>
            ))}
          </dl>
        </section>

        {ACCEPTS_REQUESTS && <div className="mt-16"><Plans /></div>}
      </main>

      <footer className="border-t border-[#E4E4E0] px-5 py-8 text-center text-base text-[#555555]">
        © {new Date().getFullYear()} {BRAND.name}
      </footer>
    </div>
  )
}

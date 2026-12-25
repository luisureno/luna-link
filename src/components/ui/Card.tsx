interface CardProps {
  title?: string
  aside?: React.ReactNode
  className?: string
  children: React.ReactNode
}

/** White rounded box used for every section on a page. */
export function Card({ title, aside, className = '', children }: CardProps) {
  return (
    <section className={`bg-white border border-line rounded-[24px] p-5 md:p-6 min-w-0 ${className}`}>
      {title && (
        <div className="flex items-baseline justify-between gap-3 mb-4">
          <h2 className="text-2xl font-extrabold tracking-[-0.5px] text-ink">{title}</h2>
          {aside}
        </div>
      )}
      {children}
    </section>
  )
}

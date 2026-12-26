interface CardProps {
  title?: string
  aside?: React.ReactNode
  className?: string
  children: React.ReactNode
}

/** White rounded box used for every section on a page. */
export function Card({ title, aside, className = '', children }: CardProps) {
  return (
    <section className={`bg-white border border-line rounded-card p-5 min-w-0 ${className}`}>
      {title && (
        <div className="flex items-baseline justify-between gap-3 mb-4">
          <h2 className="text-lg font-bold tracking-[-0.2px] text-ink">{title}</h2>
          {aside}
        </div>
      )}
      {children}
    </section>
  )
}

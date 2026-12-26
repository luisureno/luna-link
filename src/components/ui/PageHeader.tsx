interface PageHeaderProps {
  title: string
  subtitle?: string
  action?: React.ReactNode
}

export function PageHeader({ title, subtitle, action }: PageHeaderProps) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-4 mb-6">
      <div>
        <h1 className="text-[28px] md:text-[32px] font-bold tracking-[-0.6px] leading-[1.05] text-ink">{title}</h1>
        {subtitle && (
          <div className="flex items-center gap-2.5 mt-1.5">
            <span aria-hidden className="w-5 h-1 rounded-full bg-accent shrink-0" />
            <p className="text-base text-muted">{subtitle}</p>
          </div>
        )}
      </div>
      {action}
    </div>
  )
}

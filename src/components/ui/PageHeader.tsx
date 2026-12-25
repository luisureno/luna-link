interface PageHeaderProps {
  title: string
  subtitle?: string
  action?: React.ReactNode
}

export function PageHeader({ title, subtitle, action }: PageHeaderProps) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-5 mb-7">
      <div>
        <h1 className="text-[36px] md:text-[44px] font-extrabold tracking-[-1px] leading-[1.05] text-ink">{title}</h1>
        {subtitle && (
          <div className="flex items-center gap-2.5 mt-1.5">
            <span aria-hidden className="w-7 h-[5px] rounded-[3px] bg-accent shrink-0" />
            <p className="text-[17px] text-muted">{subtitle}</p>
          </div>
        )}
      </div>
      {action}
    </div>
  )
}

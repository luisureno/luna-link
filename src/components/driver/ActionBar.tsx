/** Buttons that stay in view just above the bottom menu. Use at the end of a page with p-4 padding. */
export function ActionBar({ children }: { children: React.ReactNode }) {
  return (
    <div className="sticky bottom-[calc(65px+env(safe-area-inset-bottom))] z-10 -mx-4 mt-4 flex gap-3 border-t border-line bg-white p-4">
      {children}
    </div>
  )
}

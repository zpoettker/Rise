export function Card({ className = '', children, ...props }) {
  return (
    <section
      className={`rounded-3xl border border-line bg-white/70 p-5 shadow-soft sm:p-6 backdrop-blur-sm ${className}`}
      {...props}
    >
      {children}
    </section>
  )
}

export function CardLabel({ children }) {
  return (
    <p className="text-xs font-bold tracking-[0.08em] text-ink-soft uppercase sm:tracking-[0.14em]">
      {children}
    </p>
  )
}

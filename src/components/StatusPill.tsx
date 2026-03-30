interface StatusPillProps {
  tone: 'neutral' | 'good' | 'warn' | 'bad'
  children: string
}

export function StatusPill({ tone, children }: StatusPillProps) {
  return <span className={`pill ${tone}`}>{children}</span>
}

import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { LifeBuoy } from 'lucide-react'

// Layout próprio da Central de Ajuda: não usa a sidebar do Painel Admin nem a do Painel do
// Cliente, porque a ajuda é vista pelos dois públicos. Fica autocontido, com um link de volta
// pra ajuda e outro pro sistema em si.
export function HelpShell({
  title,
  subtitle,
  actions,
  children,
}: {
  title: string
  subtitle?: string
  actions?: ReactNode
  children: ReactNode
}) {
  return (
    <div className="min-h-screen bg-background">
      <header className="sticky top-0 z-30 flex h-14 shrink-0 items-center gap-2 border-b bg-background/95 px-4 backdrop-blur">
        <Link to="/ajuda" className="flex items-center gap-2 text-sm font-semibold">
          <LifeBuoy className="size-4 text-primary" aria-hidden /> Central de Ajuda
        </Link>
        <span className="text-muted-foreground">·</span>
        <div className="min-w-0">
          <h1 className="truncate text-sm font-semibold leading-none">{title}</h1>
          {subtitle && <p className="mt-1 truncate text-xs text-muted-foreground">{subtitle}</p>}
        </div>
        <div className="ml-auto flex items-center gap-2">
          {actions}
          <Link to="/" className="rounded-md border px-2.5 py-1.5 text-xs hover:bg-muted">Voltar ao sistema</Link>
        </div>
      </header>
      <main className="mx-auto max-w-screen-2xl p-6">{children}</main>
    </div>
  )
}

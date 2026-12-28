import { Flame, Snowflake, ThermometerSun } from "lucide-react"
import { SPIN_ROTULOS, type ResumoSpin } from "@/lib/comercial/reunioes"
import { cn } from "@/lib/utils"

const TEMPERATURA = {
  quente: { rotulo: 'Quente', icone: Flame, cor: 'border-rose-200 text-rose-700 bg-rose-50' },
  morna: { rotulo: 'Morna', icone: ThermometerSun, cor: 'border-amber-200 text-amber-700 bg-amber-50' },
  fria: { rotulo: 'Fria', icone: Snowflake, cor: 'border-sky-200 text-sky-700 bg-sky-50' },
} as const

export function SeloTemperatura({ t, className }: { t?: ResumoSpin['temperatura']; className?: string }) {
  if (!t || !TEMPERATURA[t]) return null
  const d = TEMPERATURA[t]
  const Icone = d.icone
  return (
    <span className={cn("inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 text-[9px] font-black uppercase tracking-wider", d.cor, className)}>
      <Icone className="w-2.5 h-2.5" /> {d.rotulo}
    </span>
  )
}

/**
 * O resumo SPIN de uma reunião de venda — o mesmo desenho no módulo de
 * Reuniões comerciais e dentro do diagnóstico.
 */
export function SpinResumo({ r, compacto }: { r: ResumoSpin; compacto?: boolean }) {
  const blocos = SPIN_ROTULOS.filter((s) => (r.spin?.[s.id] || []).length)
  return (
    <div className="space-y-4">
      {r.resumo && <p className="text-sm text-slate-700 leading-relaxed">{r.resumo}</p>}
      {r.temperatura && r.temperaturaMotivo && (
        <p className="text-xs text-slate-500 flex items-center gap-2">
          <SeloTemperatura t={r.temperatura} /> {r.temperaturaMotivo}
        </p>
      )}

      {blocos.length > 0 && (
        <div className={cn("grid gap-3", compacto ? "sm:grid-cols-2" : "md:grid-cols-2")}>
          {blocos.map((s) => (
            <div key={s.id} className="rounded-2xl border border-slate-100 bg-slate-50/50 p-4">
              <p className="text-[10px] font-black uppercase tracking-widest text-primary">
                {s.rotulo} <span className="text-slate-300 normal-case tracking-normal font-bold">· {s.ajuda}</span>
              </p>
              <ul className="mt-2 space-y-1">
                {(r.spin?.[s.id] || []).map((i, k) => <li key={k} className="text-xs text-slate-700 leading-relaxed">— {i}</li>)}
              </ul>
            </div>
          ))}
        </div>
      )}

      {(r.numeros?.length || r.objecoes?.length || r.proximosPassos?.length) ? (
        <div className={cn("grid gap-3", compacto ? "sm:grid-cols-3" : "md:grid-cols-3")}>
          {!!r.numeros?.length && (
            <div>
              <p className="text-[10px] font-black uppercase tracking-widest text-slate-400 mb-1.5">Números citados</p>
              <dl className="space-y-1">
                {r.numeros.map((n, k) => (
                  <div key={k} className="flex justify-between gap-3 text-xs border-b border-slate-50 pb-1">
                    <dt className="text-slate-500">{n.rotulo}</dt><dd className="font-bold text-slate-800 text-right">{n.valor}</dd>
                  </div>
                ))}
              </dl>
            </div>
          )}
          {!!r.objecoes?.length && (
            <div>
              <p className="text-[10px] font-black uppercase tracking-widest text-slate-400 mb-1.5">Objeções</p>
              <ul className="space-y-1">{r.objecoes.map((o, k) => <li key={k} className="text-xs text-slate-700">— {o}</li>)}</ul>
            </div>
          )}
          {!!r.proximosPassos?.length && (
            <div>
              <p className="text-[10px] font-black uppercase tracking-widest text-slate-400 mb-1.5">Próximos passos</p>
              <ul className="space-y-1">{r.proximosPassos.map((p, k) => <li key={k} className="text-xs text-slate-700">— {p}</li>)}</ul>
            </div>
          )}
        </div>
      ) : null}
    </div>
  )
}

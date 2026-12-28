
import { useMemo, useState } from "react"
import {
  ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Tooltip, CartesianGrid, Cell, LabelList,
} from "recharts"
import { evalMetric } from "@/lib/comercial/funil/metrics"
import { fmtMetric } from "@/lib/comercial/funil/format"
import type { MetricDef } from "@/lib/comercial/funil/registry"
import type { RawMetrics } from "@/lib/comercial/funil/types"
import { cn } from "@/lib/utils"

const compacto = new Intl.NumberFormat('pt-BR', { notation: 'compact', maximumFractionDigits: 1 })

export interface PontoTendencia {
  /** "Jan", "S1"… — o rótulo do eixo. */
  rotulo: string
  bruto: RawMetrics
  /** Destaca a coluna (mês corrente, semana selecionada). */
  destaque?: boolean
}

/**
 * Tendência com seletor de métrica (veio do Agência Hub).
 *
 * Serve mês E semana com o mesmo componente: o que muda é a lista de pontos.
 * Cada métrica é recalculada a partir do bruto do período pelo mesmo
 * `evalMetric` do resto do sistema, então uma taxa (CAC, ROAS) é derivada do
 * agregado do mês — nunca a média das semanas, que daria outro número.
 */
export function Tendencia({ pontos, metricas, titulo, idInicial }: {
  pontos: PontoTendencia[]
  /** As métricas oferecidas nas pílulas, na ordem da configuração. */
  metricas: MetricDef[]
  titulo: string
  idInicial?: string
}) {
  const [metricaId, setMetricaId] = useState(idInicial || metricas[0]?.id || '')
  const def = metricas.find((m) => m.id === metricaId) || metricas[0]

  const dados = useMemo(() => pontos.map((p) => ({
    rotulo: p.rotulo,
    valor: def ? evalMetric(def, p.bruto) : null,
    destaque: !!p.destaque,
  })), [pontos, def])

  const temAlgum = dados.some((d) => d.valor != null && d.valor !== 0)

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <p className="text-sm font-bold text-slate-800">{titulo}</p>
      </div>

      <div className="flex flex-wrap gap-1.5">
        {metricas.map((m) => (
          <button key={m.id} type="button" onClick={() => setMetricaId(m.id)}
            className={cn(
              "text-[11px] font-bold px-3 py-1.5 rounded-full border transition-colors",
              m.id === def?.id
                ? "bg-primary text-white border-primary"
                : "border-slate-200 text-slate-500 hover:border-slate-300 hover:text-slate-700",
            )}>
            {m.shortLabel ?? m.label}
          </button>
        ))}
      </div>

      {!temAlgum ? (
        <p className="text-xs text-slate-400 bg-slate-50 rounded-2xl px-4 py-8 text-center">
          Sem dados de {def?.label?.toLowerCase() || 'nesta métrica'} no período.
        </p>
      ) : (
        <div className="h-72">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={dados} margin={{ top: 24, right: 8, bottom: 0, left: 8 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" vertical={false} />
              <XAxis dataKey="rotulo" tick={{ fontSize: 11, fill: '#94a3b8' }}
                axisLine={false} tickLine={false} />
              <YAxis tick={{ fontSize: 10, fill: '#94a3b8' }} axisLine={false} tickLine={false}
                width={56} tickFormatter={(v: number) => compacto.format(v)} />
              <Tooltip
                cursor={{ fill: 'hsl(var(--primary) / 0.05)' }}
                formatter={(v: number) => [def ? fmtMetric(def.format, v) : String(v), def?.label || '']}
                contentStyle={{
                  borderRadius: 12, border: 'none',
                  boxShadow: '0 8px 24px rgba(15,23,42,.12)', fontSize: 12,
                }} />
              <Bar dataKey="valor" radius={[10, 10, 0, 0]} maxBarSize={64}>
                {dados.map((d, i) => (
                  <Cell key={i} fill={d.destaque ? 'hsl(var(--primary))' : 'hsl(var(--primary) / 0.35)'} />
                ))}
                <LabelList dataKey="valor" position="top"
                  formatter={(v: number) => (v == null ? '' : compacto.format(v))}
                  style={{ fontSize: 11, fontWeight: 700, fill: '#64748b' }} />
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      )}
    </div>
  )
}

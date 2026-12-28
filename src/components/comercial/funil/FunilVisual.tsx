
import { AlertTriangle } from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { fmtMetric, fmtNumber, fmtPct } from "@/lib/comercial/funil/format"
import type { FunnelView } from "@/lib/comercial/funil/view"
import { cn } from "@/lib/utils"

/**
 * O funil — e a razão de a largura NÃO ser proporcional ao valor.
 *
 * O topo tem centenas de milhares de impressões e a base tem unidades de
 * venda. Escala proporcional achata tudo: a primeira barra ocupa a tela e as
 * outras oito viram traços idênticos, que foi exatamente o que aconteceu na
 * primeira versão desta tela.
 *
 * A forma de funil vem da POSIÇÃO (largura decrescente fixa, como no
 * dashboard original), e a informação vem do número e da porta de conversão
 * entre as etapas — que é onde o gargalo aparece.
 */
export function FunilVisual({ funil }: { funil: FunnelView }) {
  const total = Math.max(funil.stages.length - 1, 1)
  return (
    <div className="space-y-0.5">
      {funil.stages.map((etapa, i) => {
        const porta = i > 0 ? funil.gates[i - 1] : null
        const largura = 100 - i * (55 / total)
        const gargalo = porta && porta.id === funil.bottleneckId
        const bateuMeta = porta && porta.target !== null && (porta.ratioToTarget ?? 0) >= 1
        return (
          <div key={etapa.id}>
            {porta && (
              <div className="flex items-center gap-2 py-1.5 pl-5">
                <span className="text-slate-300 text-xs">↓</span>
                <span className={cn(
                  "text-[11px] font-bold px-2.5 py-1 rounded-full",
                  porta.target === null ? "bg-slate-100 text-slate-500"
                    : bateuMeta ? "bg-emerald-50 text-emerald-700"
                    : "bg-rose-50 text-rose-600",
                )}>
                  {porta.label} {fmtMetric(porta.format, porta.rate)}
                </span>
                {porta.target !== null && (
                  <span className="text-[10px] text-slate-400">
                    meta {porta.format.startsWith('pct')
                      ? fmtPct(porta.target, porta.format === 'pct2' ? 2 : 0)
                      : fmtMetric(porta.format, porta.target)}
                  </span>
                )}
                {gargalo && (
                  <Badge className="text-[9px] font-black uppercase bg-amber-500 hover:bg-amber-500 shrink-0">
                    <AlertTriangle className="w-2.5 h-2.5 mr-1" /> Gargalo
                  </Badge>
                )}
              </div>
            )}
            <div
              className="h-12 rounded-xl flex items-center justify-between px-4 gap-4 min-w-[16rem] transition-[width] duration-300"
              style={{
                width: `${largura}%`,
                // Do primário sólido no topo ao claro na base: a cor conta a
                // mesma história do afunilamento, sem falsear a escala.
                background: `linear-gradient(90deg, hsl(var(--primary) / ${1 - i * 0.07}) 0%, hsl(var(--primary) / ${0.75 - i * 0.06}) 100%)`,
              }}>
              <span className="text-base font-bold text-white tabular-nums drop-shadow-sm">
                {fmtNumber(etapa.value)}
              </span>
              <span className="text-xs font-bold text-white/90 text-right truncate">{etapa.label}</span>
            </div>
          </div>
        )
      })}
    </div>
  )
}

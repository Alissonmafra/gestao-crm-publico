import { useMemo, useState } from "react"
import { Info, Loader2, Trophy } from "lucide-react"
import { fmtCurrency, fmtNumber } from "@/lib/comercial/funil/format"
import { useFunilOrigem, type LinhaOrigem, type NivelOrigem } from "@/hooks/useCommercialFunnel"
import { cn } from "@/lib/utils"

const NIVEIS: { id: NivelOrigem; rotulo: string }[] = [
  { id: 'campaign', rotulo: 'Campanhas' },
  { id: 'adset', rotulo: 'Conjuntos' },
  { id: 'ad', rotulo: 'Anúncios' },
]

/**
 * Criativos — qual campanha, conjunto ou anúncio traz reunião, não só clique.
 *
 * No Agência Hub a ligação com o Meta era pelo NOME do anúncio guardado no CRM.
 * Aqui vem pronta do relatório do Funil Agência (funnel_agencia_report), que já
 * liga cada lead ao anúncio pelo id: investimento e funil na mesma linha.
 * Ordenado por reunião agendada de propósito — o clique mais barato costuma
 * ser o que menos agenda.
 */
export function Criativos({ inicio, fim, versao, rotuloPeriodo }: {
  inicio: string
  fim: string
  versao: number
  rotuloPeriodo: string
}) {
  const [nivel, setNivel] = useState<NivelOrigem>('ad')
  const [mostrarTudo, setMostrarTudo] = useState(false)
  const { data, isLoading, error } = useFunilOrigem(inicio, fim, nivel, versao)

  const linhas = useMemo(
    () => [...(data || [])].sort((a, b) => b.agendadas - a.agendadas || b.leads - a.leads || b.spend - a.spend),
    [data],
  )
  const total = useMemo(() => linhas.reduce((t, l) => ({
    spend: t.spend + l.spend, leads: t.leads + l.leads, agendadas: t.agendadas + l.agendadas,
    vendas: t.vendas + l.vendas, faturamento: t.faturamento + l.faturamento,
  }), { spend: 0, leads: 0, agendadas: 0, vendas: 0, faturamento: 0 }), [linhas])

  const visiveis = mostrarTudo ? linhas : linhas.slice(0, 12)
  const maiorR1 = Math.max(...linhas.map((l) => l.agendadas), 1)

  return (
    <div className="space-y-4">
      <div className="flex items-start justify-between gap-3 flex-wrap">
        <div>
          <p className="text-sm font-bold text-slate-800">Criativos · {rotuloPeriodo}</p>
          <p className="text-xs text-slate-400 mt-0.5">
            Ordenado por reunião agendada — o clique barato nem sempre é o que agenda.
          </p>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {NIVEIS.map((n) => (
            <button key={n.id} type="button" onClick={() => { setNivel(n.id); setMostrarTudo(false) }}
              className={cn(
                "text-[11px] font-bold px-3 py-1.5 rounded-full border transition-colors",
                n.id === nivel
                  ? "bg-primary text-white border-primary"
                  : "border-slate-200 text-slate-500 hover:border-slate-300 hover:text-slate-700",
              )}>
              {n.rotulo}
            </button>
          ))}
        </div>
      </div>

      {isLoading ? (
        <div className="py-10 flex justify-center"><Loader2 className="w-5 h-5 animate-spin text-slate-300" /></div>
      ) : error ? (
        <p className="text-xs text-rose-600 bg-rose-50 rounded-2xl px-4 py-6 text-center">
          {error instanceof Error ? error.message : 'Não deu para ler a Central de Ads.'}
        </p>
      ) : !linhas.length ? (
        <p className="text-xs text-slate-400 bg-slate-50 rounded-2xl px-4 py-8 text-center">
          Nenhum investimento nem lead neste período.
        </p>
      ) : (
        <>
          <div className="flex flex-wrap gap-x-6 gap-y-1 text-[11px] text-slate-400">
            <span>Investimento <strong className="text-slate-600">{fmtCurrency(total.spend, 0)}</strong></span>
            <span>Leads <strong className="text-slate-600">{fmtNumber(total.leads)}</strong></span>
            <span>R1 <strong className="text-slate-600">{fmtNumber(total.agendadas)}</strong></span>
            <span>Vendas <strong className="text-slate-600">{fmtNumber(total.vendas)}</strong></span>
            <span>Faturamento <strong className="text-slate-600">{fmtCurrency(total.faturamento, 0)}</strong></span>
          </div>

          <div className="space-y-1.5">
            {visiveis.map((l, i) => <LinhaCriativo key={`${l.entity_id ?? 'sem'}-${i}`} l={l} primeiro={i === 0} maiorR1={maiorR1} nivel={nivel} />)}
          </div>

          {linhas.length > 12 && (
            <button type="button" onClick={() => setMostrarTudo((v) => !v)}
              className="text-xs font-bold text-primary hover:underline">
              {mostrarTudo ? 'Mostrar menos' : `Ver todos os ${linhas.length}`}
            </button>
          )}
        </>
      )}

      <p className="text-[11px] text-slate-400 flex items-start gap-1.5 leading-relaxed">
        <Info className="w-3.5 h-3.5 shrink-0 mt-px" />
        Os mesmos números das abas Campanhas, Conjuntos e Anúncios do Funil Agência na Central
        de Ads: só campanhas de lead da Sua Agência, leads contados pela data de entrada e sem os
        excluídos. "Sem anúncio identificado" são leads sem UTM do anúncio.
      </p>
    </div>
  )
}

function LinhaCriativo({ l, primeiro, maiorR1, nivel }: {
  l: LinhaOrigem; primeiro: boolean; maiorR1: number; nivel: NivelOrigem
}) {
  const semAnuncio = l.entity_id === null
  const custoPorR1 = l.spend > 0 && l.agendadas > 0 ? l.spend / l.agendadas : null
  const contexto = nivel === 'ad'
    ? [l.campaign_name, l.adset_name].filter(Boolean).join(' › ')
    : nivel === 'adset' ? (l.campaign_name || '') : ''
  return (
    <div className={cn(
      "rounded-xl border px-3.5 py-2.5 flex items-center gap-3 flex-wrap",
      semAnuncio ? "border-dashed border-slate-200 bg-slate-50/50" : "border-slate-100",
    )}>
      {primeiro && l.agendadas > 0 && <Trophy className="w-3.5 h-3.5 text-amber-500 shrink-0" />}
      <div className="min-w-0 flex-1">
        <p className={cn("text-xs font-bold truncate", semAnuncio ? "text-slate-500" : "text-slate-700")}>
          {l.name || '(sem nome)'}
          {l.status && l.status !== 'ACTIVE' && (
            <span className="ml-2 text-[9px] font-black uppercase text-slate-300">{l.status === 'PAUSED' ? 'pausado' : l.status.toLowerCase()}</span>
          )}
        </p>
        {contexto && <p className="text-[10px] text-slate-400 truncate">{contexto}</p>}
        <div className="h-1 rounded-full bg-slate-100 mt-1.5 overflow-hidden max-w-xs">
          <div className="h-full rounded-full bg-primary/60"
            style={{ width: `${Math.max((l.agendadas / maiorR1) * 100, 2)}%` }} />
        </div>
      </div>
      <div className="flex items-center gap-4 shrink-0">
        <Numero rotulo="Invest." valor={l.spend ? fmtCurrency(l.spend, 0) : '—'} />
        <Numero rotulo="Leads" valor={fmtNumber(l.leads)} />
        <Numero rotulo="MQL" valor={fmtNumber(l.mql)} />
        <Numero rotulo="R1" valor={fmtNumber(l.agendadas)} destaque={l.agendadas > 0} />
        <Numero rotulo="Realizadas" valor={fmtNumber(l.realizadas)} />
        <Numero rotulo="Vendas" valor={fmtNumber(l.vendas)} destaque={l.vendas > 0} />
        <Numero rotulo="Custo/R1" valor={custoPorR1 != null ? fmtCurrency(custoPorR1, 0) : '—'} />
        <Numero rotulo="Valor" valor={l.faturamento ? fmtCurrency(l.faturamento, 0) : '—'} />
      </div>
    </div>
  )
}

function Numero({ rotulo, valor, destaque }: { rotulo: string; valor: string; destaque?: boolean }) {
  return (
    <div className="text-right">
      <p className="text-[9px] uppercase font-black tracking-widest text-slate-300">{rotulo}</p>
      <p className={cn("text-sm font-bold tabular-nums", destaque ? "text-emerald-600" : "text-slate-700")}>
        {valor}
      </p>
    </div>
  )
}

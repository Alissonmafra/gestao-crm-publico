import { useMemo } from "react"
import { Check, ChevronsUpDown, X } from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem,
  DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { fmtCurrency, fmtNumber, fmtPct } from "@/lib/comercial/funil/format"
import {
  CAMPOS_FONTE, fontesDisponiveis, ranking, semSinal,
  type CampoFonte, type FatoLead, type FiltroFonte,
} from "@/lib/comercial/funil/fontes"
import { cn } from "@/lib/utils"

/**
 * O filtro de fonte, no topo da tela.
 *
 * Lista os valores CRUS dos leads (campanha, conjunto, anúncio, UTMs) com a
 * contagem ao lado — nada de categoria inventada. Escolher um valor faz a
 * tela inteira falar só daquela fonte.
 */
export function FiltroFonteSeletor({ fatos, semanasDoPeriodo, filtro, onFiltro }: {
  fatos: FatoLead[]
  semanasDoPeriodo: Set<string>
  filtro: FiltroFonte | null
  onFiltro: (f: FiltroFonte | null) => void
}) {
  const disponiveis = useMemo(
    () => fontesDisponiveis(fatos, semanasDoPeriodo),
    [fatos, semanasDoPeriodo],
  )
  const rotuloCampo = useMemo(
    () => new Map(CAMPOS_FONTE.map((c) => [c.campo, c.rotulo])),
    [],
  )

  return (
    <div className="flex items-center gap-1.5">
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="outline" className="h-10 rounded-xl font-bold text-xs gap-2">
            {filtro ? (
              <>
                <span className="text-slate-400 font-medium">{rotuloCampo.get(filtro.campo)}:</span>
                <span className="max-w-[14rem] truncate">{filtro.valor}</span>
              </>
            ) : 'Todas as fontes'}
            <ChevronsUpDown className="w-3.5 h-3.5 text-slate-400" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="max-h-[28rem] overflow-y-auto w-80">
          <DropdownMenuItem onClick={() => onFiltro(null)}
            className="text-xs font-bold">
            {!filtro && <Check className="w-3.5 h-3.5 mr-1.5" />}
            Todas as fontes
          </DropdownMenuItem>
          {CAMPOS_FONTE.map(({ campo, rotulo }) => {
            const valores = disponiveis[campo]
            if (!valores?.length) return null
            return (
              <div key={campo}>
                <DropdownMenuSeparator />
                <DropdownMenuLabel className="text-[10px] uppercase font-black tracking-widest text-slate-400">
                  {rotulo}
                </DropdownMenuLabel>
                {valores.slice(0, 25).map((v) => (
                  <DropdownMenuItem key={`${campo}-${v.valor}`}
                    onClick={() => onFiltro({ campo, valor: v.valor })}
                    className="text-xs gap-2">
                    {filtro?.campo === campo && filtro.valor === v.valor && (
                      <Check className="w-3.5 h-3.5 shrink-0" />
                    )}
                    <span className="truncate flex-1">{v.valor}</span>
                    <span className="text-slate-400 tabular-nums shrink-0">{v.leads}</span>
                  </DropdownMenuItem>
                ))}
              </div>
            )
          })}
        </DropdownMenuContent>
      </DropdownMenu>

      {filtro && (
        <Button variant="ghost" onClick={() => onFiltro(null)} title="Limpar filtro"
          className="h-10 w-10 rounded-xl p-0 text-slate-400 hover:text-slate-600">
          <X className="w-4 h-4" />
        </Button>
      )}
    </div>
  )
}

/**
 * As fontes, cruas, na própria visão geral — com um clique para filtrar.
 *
 * O seletor de campo em cima troca a dimensão (campanha, conjunto, anúncio,
 * utm…). É a mesma pergunta feita por ângulos diferentes, e nenhum deles é
 * "o certo": depende do que se quer saber.
 */
export function FontesCruas({ fatos, semanasDoPeriodo, campo, onCampo, filtro, onFiltro }: {
  fatos: FatoLead[]
  semanasDoPeriodo: Set<string>
  campo: CampoFonte
  onCampo: (c: CampoFonte) => void
  filtro: FiltroFonte | null
  onFiltro: (f: FiltroFonte | null) => void
}) {
  const linhas = useMemo(
    () => ranking(fatos, semanasDoPeriodo, campo),
    [fatos, semanasDoPeriodo, campo],
  )
  const sem = useMemo(
    () => semSinal(fatos, semanasDoPeriodo, campo),
    [fatos, semanasDoPeriodo, campo],
  )
  const maior = Math.max(...linhas.map((l) => l.leads), 1)

  return (
    <div className="space-y-4">
      <div className="flex items-start justify-between gap-3 flex-wrap">
        <div>
          <p className="text-sm font-bold text-slate-800">De onde vieram</p>
          <p className="text-xs text-slate-400 mt-0.5">
            Direto do Funil Agência, sem agrupar. Toque numa linha para filtrar a tela inteira.
          </p>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {CAMPOS_FONTE.map((c) => (
            <button key={c.campo} type="button" onClick={() => onCampo(c.campo)}
              className={cn(
                "text-[11px] font-bold px-2.5 py-1 rounded-full border transition-colors",
                c.campo === campo
                  ? "bg-slate-800 text-white border-slate-800"
                  : "border-slate-200 text-slate-500 hover:border-slate-300",
              )}>
              {c.rotulo}
            </button>
          ))}
        </div>
      </div>

      {!linhas.length ? (
        <p className="text-xs text-slate-400 bg-slate-50 rounded-2xl px-4 py-8 text-center">
          Nenhum lead com este campo preenchido no período.
        </p>
      ) : (
        <div className="space-y-1">
          {linhas.slice(0, 20).map((l) => {
            const ativo = filtro?.campo === campo && filtro.valor === l.valor
            const taxa = l.leads > 0 ? l.reuAg / l.leads : null
            return (
              <button key={l.valor} type="button"
                onClick={() => onFiltro(ativo ? null : { campo, valor: l.valor })}
                className={cn(
                  "w-full text-left rounded-xl border px-3.5 py-2.5 transition-colors",
                  ativo ? "border-primary bg-primary/5" : "border-slate-100 hover:border-slate-200 hover:bg-slate-50/60",
                )}>
                <div className="flex items-center justify-between gap-3 flex-wrap">
                  <p className={cn("text-xs font-bold truncate min-w-0 flex-1",
                    ativo ? "text-primary" : "text-slate-700")}>
                    {l.valor}
                  </p>
                  <div className="flex items-center gap-4 shrink-0 text-right">
                    <Celula rotulo="Leads" valor={fmtNumber(l.leads)} />
                    <Celula rotulo="MQL" valor={fmtNumber(l.mql)} />
                    <Celula rotulo="R1" valor={fmtNumber(l.reuAg)} />
                    <Celula rotulo="Realizadas" valor={fmtNumber(l.reuReal)} />
                    <Celula rotulo="Vendas" valor={fmtNumber(l.vendas)} destaque={l.vendas > 0} />
                    <Celula rotulo="Valor" valor={l.mrr ? fmtCurrency(l.mrr, 0) : '—'} />
                  </div>
                </div>
                <div className="mt-1.5 flex items-center gap-3">
                  <div className="h-1 flex-1 rounded-full bg-slate-100 overflow-hidden">
                    <div className={cn("h-full rounded-full", ativo ? "bg-primary" : "bg-primary/40")}
                      style={{ width: `${Math.max((l.leads / maior) * 100, 2)}%` }} />
                  </div>
                  {taxa != null && l.leads >= 5 && (
                    <span className="text-[10px] font-bold text-slate-400 shrink-0 tabular-nums">
                      {fmtPct(taxa, 1)} viram R1
                    </span>
                  )}
                </div>
              </button>
            )
          })}
        </div>
      )}

      {sem > 0 && (
        <p className="text-[11px] text-slate-400">
          {fmtNumber(sem)} {sem === 1 ? 'lead do período não tem' : 'leads do período não têm'} este
          campo preenchido — ficam de fora desta lista, mas seguem no total.
        </p>
      )}
    </div>
  )
}

function Celula({ rotulo, valor, destaque }: { rotulo: string; valor: string; destaque?: boolean }) {
  return (
    <div>
      <p className="text-[9px] uppercase font-black tracking-widest text-slate-300">{rotulo}</p>
      <p className={cn("text-xs font-bold tabular-nums", destaque ? "text-emerald-600" : "text-slate-700")}>
        {valor}
      </p>
    </div>
  )
}

/** Aviso honesto: com filtro de fonte, os números de mídia não se aplicam. */
export function AvisoFiltro({ filtro }: { filtro: FiltroFonte | null }) {
  if (!filtro) return null
  return (
    <Badge variant="outline" className="text-[10px] font-bold border-amber-200 text-amber-700 bg-amber-50">
      Filtrado por fonte — investimento, impressões e cliques são de todas as campanhas e ficam de fora
    </Badge>
  )
}

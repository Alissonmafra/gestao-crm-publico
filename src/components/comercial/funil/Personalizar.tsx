
import { useMemo, useState } from "react"
import { GripVertical, Plus, X, Save, Loader2, RotateCcw } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { InputNumero } from "@/components/comercial/InputNumero"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { toast } from "sonner"
import { agora, useDocsComercial } from "@/lib/comercial/docs"
import { DEFAULT_CONFIG, availableMetrics, resolveMetric, validateConfig, type DashboardConfig } from "@/lib/comercial/funil/config"
import type { MetricDef } from "@/lib/comercial/funil/registry"
import { cn } from "@/lib/utils"

/**
 * Personalização do painel — o que aparece, em que ordem, com que rótulo.
 *
 * A `DashboardConfig` já previa tudo isto desde o dashboard antigo; o que
 * faltava era a tela. Cada bloco edita uma lista de ids de métrica, e a lista
 * é a ordem de exibição.
 *
 * As metas das portas do funil ficam aqui também: é o número que decide onde
 * o selo de GARGALO aparece, e ele muda conforme a operação amadurece.
 */
export function Personalizar({ config, podeEditar, onSalvo }: {
  config: DashboardConfig
  /** Só gestor do Comercial salva; os outros veem a configuração atual. */
  podeEditar: boolean
  onSalvo?: () => void
}) {
  const { salvar: salvarDoc } = useDocsComercial()
  const [edit, setEdit] = useState<DashboardConfig>(config)
  // A config salva chega depois da primeira renderização: recarrega o
  // formulário quando ela muda (e não há edição em andamento).
  const [base, setBase] = useState(config)
  if (base !== config) {
    setBase(config)
    setEdit(config)
  }
  const [salvando, setSalvando] = useState(false)

  const disponiveis = useMemo(() => availableMetrics(edit), [edit])
  const porId = useMemo(() => new Map(disponiveis.map((m) => [m.id, m])), [disponiveis])

  const salvar = async () => {
    const validada = validateConfig(edit)
    if (typeof validada === 'string') {
      toast.error("Não dá para salvar assim", { description: validada })
      return
    }
    setSalvando(true)
    try {
      await salvarDoc('funil-config', 'atual', { ...validada, atualizadoEm: agora() })
      toast.success("Painel atualizado", { description: "As mudanças já valem para todo mundo." })
      onSalvo?.()
    } catch (e) {
      toast.error("Erro ao salvar", { description: e instanceof Error ? e.message : undefined })
    } finally { setSalvando(false) }
  }

  const restaurar = () => {
    setEdit(DEFAULT_CONFIG)
    toast("Padrão restaurado", { description: "Toque em Salvar para valer." })
  }

  return (
    <div className="space-y-6">
      <div className="flex items-start justify-between gap-3 flex-wrap">
        <div>
          <p className="text-sm font-bold text-slate-800">O que aparece no painel</p>
          <p className="text-xs text-slate-400 mt-0.5 max-w-2xl">
            Escolha as métricas de cada bloco e a ordem. Vale para todo mundo que abre
            esta tela — e nada aqui muda os números, só o que é exibido.
          </p>
        </div>
        {podeEditar ? <div className="flex items-center gap-2">
          <Button variant="ghost" onClick={restaurar}
            className="h-9 rounded-xl text-xs font-bold text-slate-400">
            <RotateCcw className="w-3.5 h-3.5 mr-1.5" /> Voltar ao padrão
          </Button>
          <Button onClick={salvar} disabled={salvando} className="h-9 rounded-xl text-xs font-bold px-5">
            {salvando ? <Loader2 className="w-3.5 h-3.5 mr-1.5 animate-spin" /> : <Save className="w-3.5 h-3.5 mr-1.5" />}
            Salvar
          </Button>
        </div> : (
          <p className="text-[11px] font-bold text-slate-400 bg-slate-50 rounded-xl px-3 py-2">
            Só Owner e Admin mudam o painel.
          </p>
        )}
      </div>

      <fieldset disabled={!podeEditar} className={cn("space-y-6", !podeEditar && "opacity-70")}>

      <ListaDeMetricas
        titulo="Cartões do topo"
        ajuda="Os números grandes da visão geral, com a variação contra o período anterior."
        ids={edit.kpis} disponiveis={disponiveis} porId={porId}
        onMudar={(ids) => setEdit((e) => ({ ...e, kpis: ids }))} />

      <ListaDeMetricas
        titulo="Métricas da tendência"
        ajuda="As pílulas que dá para alternar nos gráficos mensal e semanal."
        ids={edit.trend} disponiveis={disponiveis} porId={porId}
        onMudar={(ids) => setEdit((e) => ({ ...e, trend: ids }))} />

      <ListaDeMetricas
        titulo="Linhas do detalhamento"
        ajuda="O que aparece na leitura semana a semana."
        ids={edit.tableRows} disponiveis={disponiveis} porId={porId}
        onMudar={(ids) => setEdit((e) => ({ ...e, tableRows: ids }))} />

      <EtapasDoFunil
        etapas={edit.funnel} config={edit}
        onMudar={(funnel) => setEdit((e) => ({ ...e, funnel }))} />
      </fieldset>
    </div>
  )
}

function ListaDeMetricas({ titulo, ajuda, ids, disponiveis, porId, onMudar }: {
  titulo: string
  ajuda: string
  ids: string[]
  disponiveis: MetricDef[]
  porId: Map<string, MetricDef>
  onMudar: (ids: string[]) => void
}) {
  const fora = disponiveis.filter((m) => !ids.includes(m.id))
  const mover = (de: number, para: number) => {
    if (para < 0 || para >= ids.length) return
    const novo = [...ids]
    const [item] = novo.splice(de, 1)
    novo.splice(para, 0, item)
    onMudar(novo)
  }
  return (
    <div className="rounded-2xl border border-slate-100 p-5 space-y-3">
      <div>
        <p className="text-sm font-bold text-slate-700">{titulo}</p>
        <p className="text-xs text-slate-400 mt-0.5">{ajuda}</p>
      </div>

      <div className="flex flex-wrap gap-1.5">
        {ids.map((id, i) => {
          const def = porId.get(id)
          return (
            <span key={id}
              className="group inline-flex items-center gap-1 rounded-full border border-slate-200 bg-white pl-2 pr-1 py-1 text-[11px] font-bold text-slate-600">
              <button type="button" onClick={() => mover(i, i - 1)} title="Mover para a esquerda"
                className="text-slate-300 hover:text-slate-500 disabled:opacity-30" disabled={i === 0}>
                <GripVertical className="w-3 h-3" />
              </button>
              {def?.label || id}
              {!def && <span className="text-rose-400" title="Métrica não existe mais">?</span>}
              <button type="button" onClick={() => onMudar(ids.filter((x) => x !== id))}
                title="Remover" className="rounded-full p-0.5 text-slate-300 hover:bg-rose-50 hover:text-rose-500">
                <X className="w-3 h-3" />
              </button>
            </span>
          )
        })}
        {!ids.length && <span className="text-xs text-slate-300">Nenhuma métrica — o bloco fica vazio.</span>}
      </div>

      {!!fora.length && (
        <div className="flex flex-wrap items-center gap-1.5 pt-1 border-t border-slate-50">
          <span className="text-[10px] uppercase font-black tracking-widest text-slate-300 mr-1">Adicionar</span>
          {fora.slice(0, 24).map((m) => (
            <button key={m.id} type="button" onClick={() => onMudar([...ids, m.id])}
              className="inline-flex items-center gap-1 rounded-full border border-dashed border-slate-200 px-2 py-1 text-[11px] font-bold text-slate-400 hover:border-primary hover:text-primary">
              <Plus className="w-3 h-3" /> {m.label}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}

/**
 * As etapas do funil e as METAS de cada porta.
 *
 * A meta não é enfeite: é ela que decide onde o selo de gargalo aparece, e
 * mudá-la é a forma de dizer "esta conversão já é boa o suficiente".
 */
function EtapasDoFunil({ etapas, config, onMudar }: {
  etapas: DashboardConfig['funnel']
  config: DashboardConfig
  onMudar: (f: DashboardConfig['funnel']) => void
}) {
  const trocar = (i: number, patch: Partial<DashboardConfig['funnel'][number]>) => {
    const novo = [...etapas]
    novo[i] = { ...novo[i], ...patch }
    onMudar(novo)
  }
  return (
    <div className="rounded-2xl border border-slate-100 p-5 space-y-3">
      <div>
        <p className="text-sm font-bold text-slate-700">Etapas do funil</p>
        <p className="text-xs text-slate-400 mt-0.5">
          A meta de cada porta é o que define o gargalo — a porta mais distante da
          meta ganha o selo.
        </p>
      </div>
      <div className="space-y-2">
        {etapas.map((etapa, i) => {
          const def = resolveMetric(etapa.field, config)
          const porta = etapa.gate ? resolveMetric(etapa.gate.metric, config) : null
          const ehPct = porta?.format?.startsWith('pct')
          return (
            <div key={`${etapa.field}-${i}`}
              className="rounded-xl border border-slate-100 bg-slate-50/60 px-3.5 py-2.5 flex items-center gap-3 flex-wrap">
              <span className="text-[10px] font-black text-slate-300 w-4">{i + 1}</span>
              <Input
                value={etapa.label ?? def?.label ?? etapa.field}
                onChange={(e) => trocar(i, { label: e.target.value })}
                className="h-8 rounded-lg text-xs font-bold flex-1 min-w-[10rem] bg-white" />
              {etapa.gate && porta && (
                <div className="flex items-center gap-2">
                  <span className="text-[10px] uppercase font-black tracking-widest text-slate-400">
                    {porta.shortLabel ?? porta.label} · meta
                  </span>
                  <div className="flex items-center gap-1">
                    <InputNumero
                      value={etapa.gate.target == null ? null : (ehPct ? etapa.gate.target * 100 : etapa.gate.target)}
                      decimais={1}
                      placeholder="sem meta"
                      className="h-8 w-24 rounded-lg text-xs bg-white"
                      onValor={(v) => trocar(i, {
                        gate: {
                          metric: etapa.gate!.metric,
                          target: v == null ? null : (ehPct ? v / 100 : v),
                        },
                      })} />
                    {ehPct && <span className="text-xs font-bold text-slate-400">%</span>}
                  </div>
                </div>
              )}
              <button type="button" onClick={() => onMudar(etapas.filter((_, x) => x !== i))}
                title="Remover etapa"
                className="rounded-lg p-1.5 text-slate-300 hover:bg-rose-50 hover:text-rose-500">
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )
        })}
      </div>
    </div>
  )
}

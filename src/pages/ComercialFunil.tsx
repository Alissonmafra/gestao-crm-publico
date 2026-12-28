import { useMemo, useState } from "react"
import { Link } from "react-router-dom"
import { toast } from "sonner"
import {
  ArrowLeft, RefreshCw, Loader2, TrendingUp, TrendingDown, Minus,
  AlertTriangle, CheckCircle2, Filter, PencilLine, Save, Lock, ExternalLink, Trash2,
} from "lucide-react"
import { AdminLayout } from "@/components/layout/AdminLayout"
import { Card, CardContent } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { InputNumero } from "@/components/comercial/InputNumero"
import { FunilVisual } from "@/components/comercial/funil/FunilVisual"
import { Tendencia, type PontoTendencia } from "@/components/comercial/funil/Tendencia"
import { Personalizar } from "@/components/comercial/funil/Personalizar"
import { Criativos } from "@/components/comercial/funil/PorOrigem"
import { FiltroFonteSeletor, FontesCruas, AvisoFiltro } from "@/components/comercial/funil/FiltroFonte"
import { useAccessProfile } from "@/hooks/useAccessProfile"
import { useAuth } from "@/hooks/useAuth"
import { useFunilLeads, useFunilSemanas, useVersaoFunil } from "@/hooks/useCommercialFunnel"
import { agora, useColecao, useDocsComercial, useDocumento } from "@/lib/comercial/docs"
import { cn } from "@/lib/utils"
import { derive, evalMetric } from "@/lib/comercial/funil/metrics"
import {
  MONTH_LABELS, buildDiagnostics, buildFunnel, buildKpis,
  monthsWithData, periodRaw, weekRaw, type Period,
} from "@/lib/comercial/funil/view"
import { DEFAULT_CONFIG, resolveMetric, validateConfig, type DashboardConfig } from "@/lib/comercial/funil/config"
import {
  CAMPOS_DO_CRM, brutoFiltrado, paraFatos,
  type CampoFonte, type FiltroFonte,
} from "@/lib/comercial/funil/fontes"
import { WEEK_FIELDS, type RawMetrics, type WeekIndex, type WeekRecord } from "@/lib/comercial/funil/types"
import { fmtMetric } from "@/lib/comercial/funil/format"
import {
  semanasDoAno, resumoDasFontes, partesDaChave, limparBruto, type LancamentoManual,
} from "@/lib/comercial/funil/dados"

const SEMANAS: WeekIndex[] = [1, 2, 3, 4, 5]
const URL_FUNIL_AGÊNCIA = 'https://ads.example.com/funil-agencia'
const pad = (n: number) => String(n).padStart(2, '0')
const chaveSemana = (w: WeekRecord) => `${w.year}-${pad(w.month)}-S${w.week}`

/** Hoje em São Paulo, AAAA-MM-DD. */
function hojeSP() {
  const d = new Date(Date.now() - 3 * 3_600_000)
  return { ano: d.getUTCFullYear(), mes: d.getUTCMonth() + 1, iso: d.toISOString().slice(0, 10) }
}

/**
 * Funil Comercial (Fase 5 do Comercial, veio do Agência Hub): o funil inbound
 * da Sua Agência, do investimento à venda, semana a semana. Os números vêm do
 * Funil Agência da Central de Ads (edge function commercial-funnel); o que a
 * Central não tem (pageview, pitch, caixa…) entra por lançamento manual.
 */
export default function ComercialFunil() {
  const { canCommercial, loading } = useAccessProfile()
  return (
    <AdminLayout>
      {loading ? (
        <div className="py-16 flex justify-center"><Loader2 className="w-6 h-6 animate-spin text-primary" /></div>
      ) : !canCommercial ? (
        <div className="p-4 md:p-8 max-w-2xl">
          <div className="rounded-2xl border bg-card p-8 text-center text-sm text-muted-foreground">
            <Lock className="w-6 h-6 mx-auto mb-2" />
            Você não tem acesso ao Comercial. Peça a um administrador para liberar em Equipe da Agência.
          </div>
        </div>
      ) : (
        <Conteudo />
      )}
    </AdminLayout>
  )
}

function Conteudo() {
  const { isCommercialManager } = useAccessProfile()
  const hoje = useMemo(() => hojeSP(), [])
  const [ano, setAno] = useState(hoje.ano)
  const [periodo, setPeriodo] = useState<Period>({ kind: 'ytd' })
  /** O filtro de fonte vale para a tela inteira. */
  const [filtro, setFiltro] = useState<FiltroFonte | null>(null)
  const [campoFonte, setCampoFonte] = useState<CampoFonte>('campaign_name')
  const { versao, atualizar } = useVersaoFunil()

  const qSemanas = useFunilSemanas(ano, versao)
  const qLeads = useFunilLeads(ano, versao)
  const dadosAno = qSemanas.data
  const { data: manuaisTodos, isLoading: carregandoManuais } = useColecao<LancamentoManual>('funil-manual')
  const manuais = useMemo(
    () => (manuaisTodos || []).filter((m) => m.id?.startsWith(`${ano}-`)),
    [manuaisTodos, ano],
  )

  // A personalização é do painel inteiro, não de cada pessoa: um doc só.
  // Config inválida (campo apagado, versão antiga) cai no padrão.
  const { data: configDoc } = useDocumento<DashboardConfig>('funil-config', 'atual')
  const config = useMemo(() => {
    if (!configDoc) return DEFAULT_CONFIG
    const validada = validateConfig(configDoc)
    return typeof validada === 'string' ? DEFAULT_CONFIG : validada
  }, [configDoc])

  const semanas = useMemo(() => semanasDoAno(dadosAno, manuais), [dadosAno, manuais])
  const meses = useMemo(() => monthsWithData(semanas, ano), [semanas, ano])
  const brutoTotal = useMemo(() => periodRaw(semanas, ano, periodo), [semanas, ano, periodo])
  const fontes = useMemo(() => resumoDasFontes(dadosAno), [dadosAno])
  const fatos = useMemo(() => paraFatos(qLeads.data), [qLeads.data])

  /** As semanas que o período cobre — o filtro de fonte recorta por elas. */
  const semanasDoPeriodo = useMemo(() => {
    const chaves = new Set<string>()
    const ultimoMes = ano === hoje.ano ? hoje.mes : 12
    for (let m = 1; m <= 12; m++) {
      if (periodo.kind === 'month' ? m !== periodo.month : m > ultimoMes) continue
      for (const s of SEMANAS) chaves.add(`${ano}-${pad(m)}-S${s}`)
    }
    return chaves
  }, [ano, periodo, hoje])

  /** Datas do período, para o relatório de criativos. */
  const intervalo = useMemo(() => {
    if (periodo.kind === 'month') {
      const ultimo = new Date(Date.UTC(ano, periodo.month, 0)).getUTCDate()
      return { inicio: `${ano}-${pad(periodo.month)}-01`, fim: `${ano}-${pad(periodo.month)}-${pad(ultimo)}` }
    }
    return { inicio: `${ano}-01-01`, fim: ano === hoje.ano ? hoje.iso : `${ano}-12-31` }
  }, [ano, periodo, hoje])

  /**
   * Com filtro de fonte, os campos de lead são recontados só com os leads
   * daquela fonte — e os de mídia (investimento, impressões, cliques) SAEM:
   * mostrá-los ao lado de um recorte diria que aquela verba foi só dele.
   */
  const bruto = useMemo(() => {
    if (!filtro) return brutoTotal
    const doFiltro = brutoFiltrado(fatos, semanasDoPeriodo, filtro)
    const saida: RawMetrics = {}
    for (const campo of CAMPOS_DO_CRM) {
      if (doFiltro[campo] !== undefined) saida[campo] = doFiltro[campo]
    }
    return saida
  }, [filtro, brutoTotal, fatos, semanasDoPeriodo])

  const funil = useMemo(() => buildFunnel(bruto, config), [bruto, config])
  // O delta compara com o período anterior: mês anterior, ou nada no ano todo.
  const brutoAnterior = useMemo(() => {
    if (periodo.kind !== 'month' || periodo.month <= 1) return null
    const anterior = periodRaw(semanas, ano, { kind: 'month', month: periodo.month - 1 })
    if (!filtro) return anterior
    // Com filtro, o anterior tem de ser o mesmo recorte.
    const chaves = new Set(SEMANAS.map((s) => `${ano}-${pad(periodo.month - 1)}-S${s}`))
    return brutoFiltrado(fatos, chaves, filtro)
  }, [semanas, ano, periodo, filtro, fatos])
  const kpis = useMemo(() => buildKpis(bruto, brutoAnterior, config), [bruto, brutoAnterior, config])
  const derivadas = useMemo(() => derive(bruto), [bruto])
  const diagnosticos = useMemo(() => buildDiagnostics(bruto, derivadas, config), [bruto, derivadas, config])

  /** Métricas oferecidas nas pílulas — vêm da configuração. */
  const metricasTendencia = useMemo(
    () => config.trend.map((id) => resolveMetric(id, config)).filter(Boolean) as NonNullable<ReturnType<typeof resolveMetric>>[],
    [config],
  )

  const pontosMes = useMemo<PontoTendencia[]>(() => meses.map((m) => ({
    rotulo: MONTH_LABELS[m - 1].slice(0, 3),
    bruto: periodRaw(semanas, ano, { kind: 'month', month: m }),
    destaque: periodo.kind === 'month' ? periodo.month === m : m === meses[meses.length - 1],
  })), [meses, semanas, ano, periodo])

  /** No ano todo a leitura semanal seria ilegível — a semana é sempre de um mês. */
  const mesDasSemanas = periodo.kind === 'month'
    ? periodo.month
    : (meses[meses.length - 1] || (ano === hoje.ano ? hoje.mes : 12))
  const pontosSemana = useMemo<PontoTendencia[]>(() => SEMANAS.map((s) => ({
    rotulo: `S${s}`,
    bruto: weekRaw(semanas, ano, mesDasSemanas, s),
  })), [semanas, ano, mesDasSemanas])

  const atualizando = qSemanas.isFetching || qLeads.isFetching
  const carregando = qSemanas.isLoading || carregandoManuais
  const erroCentral = qSemanas.error instanceof Error ? qSemanas.error.message : qSemanas.error ? 'Não deu para ler a Central de Ads.' : null
  const rotuloPeriodo = periodo.kind === 'ytd' ? 'Ano até agora' : MONTH_LABELS[periodo.month - 1]
  const anos = [hoje.ano, hoje.ano - 1]

  return (
    <div className="p-4 md:p-8 space-y-6 max-w-[1600px]">
      {/* cabeçalho */}
      <div className="flex items-start justify-between gap-4 flex-wrap">
        <div className="min-w-0">
          <Link to="/admin/comercial"
            className="text-[11px] font-bold text-slate-400 hover:text-primary inline-flex items-center gap-1 mb-2">
            <ArrowLeft className="w-3.5 h-3.5" /> Comercial
          </Link>
          <h1 className="text-2xl md:text-3xl font-bold text-slate-800 flex items-center gap-2.5">
            <Filter className="w-6 h-6 text-primary" /> Funil Comercial
          </h1>
          <p className="text-sm text-slate-400 mt-1">
            O funil inbound da Sua Agência — do investimento no Meta Ads à venda.
          </p>
          <a href={URL_FUNIL_AGÊNCIA} target="_blank" rel="noreferrer"
            className="text-[11px] font-bold text-slate-400 hover:text-primary inline-flex items-center gap-1 mt-1">
            Dados do Funil Agência (Central de Ads) <ExternalLink className="w-3 h-3" />
          </a>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          <Select value={String(ano)} onValueChange={(v) => { setAno(Number(v)); setPeriodo({ kind: 'ytd' }); setFiltro(null) }}>
            <SelectTrigger className="h-10 w-auto gap-2 rounded-xl text-xs font-bold"><SelectValue /></SelectTrigger>
            <SelectContent>
              {anos.map((a) => <SelectItem key={a} value={String(a)} className="text-xs">{a}</SelectItem>)}
            </SelectContent>
          </Select>
          <Select
            value={periodo.kind === 'ytd' ? 'ytd' : String(periodo.month)}
            onValueChange={(v) => setPeriodo(v === 'ytd' ? { kind: 'ytd' } : { kind: 'month', month: Number(v) })}>
            <SelectTrigger className="h-10 w-auto gap-2 rounded-xl text-xs font-bold">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="ytd" className="text-xs">{ano === hoje.ano ? 'Ano até agora' : `Ano de ${ano}`}</SelectItem>
              {meses.map((m) => (
                <SelectItem key={m} value={String(m)} className="text-xs">{MONTH_LABELS[m - 1]}</SelectItem>
              ))}
            </SelectContent>
          </Select>
          <FiltroFonteSeletor
            fatos={fatos}
            semanasDoPeriodo={semanasDoPeriodo}
            filtro={filtro}
            onFiltro={setFiltro} />
          <Button onClick={atualizar} disabled={atualizando} variant="outline"
            className="h-10 rounded-xl font-bold text-xs">
            {atualizando
              ? <Loader2 className="w-3.5 h-3.5 mr-1.5 animate-spin" />
              : <RefreshCw className="w-3.5 h-3.5 mr-1.5" />}
            Atualizar
          </Button>
        </div>
      </div>

      {erroCentral && !carregando && (
        <div className="rounded-2xl border-2 border-rose-200 bg-rose-50/60 px-4 py-3 text-xs text-rose-700 flex items-start gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0 mt-px" />
          <span>
            {erroCentral}
            {semanas.length > 0 && ' Mostrando só os lançamentos manuais.'}
          </span>
        </div>
      )}

      {carregando ? (
        <Card className="border-none shadow-xl shadow-slate-200/40 bg-white rounded-[2rem]">
          <CardContent className="p-16 flex flex-col items-center justify-center gap-3">
            <Loader2 className="w-5 h-5 animate-spin text-slate-300" />
            <p className="text-xs text-slate-400">Lendo o Funil Agência na Central de Ads…</p>
          </CardContent>
        </Card>
      ) : (
        <Tabs defaultValue="visao" className="space-y-6">
          <TabsList className="bg-white rounded-2xl p-1.5 h-auto shadow-lg shadow-slate-200/40 border-none flex-wrap">
            {[['visao', 'Visão geral'], ['criativos', 'Criativos'], ['tendencia', 'Tendência'],
              ['semana', 'Por semana'], ['lancamentos', 'Lançamentos'],
              ['config', 'Personalizar']].map(([v, r]) => (
              <TabsTrigger key={v} value={v}
                className="rounded-xl font-bold text-xs px-6 h-full data-[state=active]:bg-primary data-[state=active]:text-white">
                {r}
              </TabsTrigger>
            ))}
          </TabsList>

          {/* ---------------- VISÃO GERAL ---------------- */}
          <TabsContent value="visao" className="space-y-6 mt-6">
            {!semanas.length ? (
              <Card className="border-none shadow-xl shadow-slate-200/40 bg-white rounded-[2rem]">
                <CardContent className="p-10 text-center space-y-3">
                  <p className="text-sm font-bold text-slate-700">Ainda sem dados de {ano}</p>
                  <p className="text-xs text-slate-400">
                    {erroCentral
                      ? <>Toque em <strong>Atualizar</strong> para tentar a Central de novo, ou lance os números à mão em Lançamentos.</>
                      : <>O Funil Agência ainda não tem investimento nem lead neste ano. Números de antes podem ser lançados à mão em Lançamentos.</>}
                  </p>
                </CardContent>
              </Card>
            ) : (
              <>
                <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-3">
                  {kpis.map((k) => <CartaoKpi key={k.id} kpi={k} />)}
                </div>

                <Card className="border-none shadow-xl shadow-slate-200/40 bg-white rounded-[2rem]">
                  <CardContent className="p-6 md:p-8 space-y-5">
                    <div className="flex items-center justify-between gap-3 flex-wrap">
                      <div>
                        <p className="text-sm font-bold text-slate-800">
                          O funil
                          {filtro && <span className="ml-2 text-primary">· {filtro.valor}</span>}
                        </p>
                        <p className="text-xs text-slate-400 mt-0.5">
                          {rotuloPeriodo} · cada porta mostra a conversão e a meta
                        </p>
                      </div>
                      <AvisoFiltro filtro={filtro} />
                    </div>
                    <FunilVisual funil={funil} />
                  </CardContent>
                </Card>

                <Card className="border-none shadow-xl shadow-slate-200/40 bg-white rounded-[2rem]">
                  <CardContent className="p-6 md:p-8">
                    {qLeads.isLoading ? (
                      <div className="py-6 flex justify-center"><Loader2 className="w-5 h-5 animate-spin text-slate-300" /></div>
                    ) : qLeads.error ? (
                      <p className="text-xs text-rose-600">
                        {qLeads.error instanceof Error ? qLeads.error.message : 'Não deu para ler os leads da Central.'}
                      </p>
                    ) : (
                      <FontesCruas
                        fatos={fatos}
                        semanasDoPeriodo={semanasDoPeriodo}
                        campo={campoFonte}
                        onCampo={setCampoFonte}
                        filtro={filtro}
                        onFiltro={setFiltro} />
                    )}
                  </CardContent>
                </Card>

                {!!diagnosticos.length && (
                  <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
                    {diagnosticos.map((d, i) => <CartaoDiagnostico key={i} d={d} />)}
                  </div>
                )}
              </>
            )}

            <p className="text-[11px] text-slate-400 flex flex-wrap items-center gap-x-4 gap-y-1">
              {fontes.map((f) => (
                <span key={f.nome} className="flex items-center gap-1.5">
                  <span className={cn("w-1.5 h-1.5 rounded-full", f.ok ? "bg-emerald-400" : "bg-rose-400")} />
                  {f.nome}: {f.ok ? 'lido' : (f.erro || 'falhou')}
                  {f.em ? ` · ${new Date(f.em).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })}` : ''}
                </span>
              ))}
              <span>Leads, MQL, reuniões e vendas contam na semana em que o lead entrou (como na Central).</span>
            </p>
          </TabsContent>

          {/* ---------------- CRIATIVOS ---------------- */}
          <TabsContent value="criativos" className="mt-6">
            <Card className="border-none shadow-xl shadow-slate-200/40 bg-white rounded-[2rem]">
              <CardContent className="p-6 md:p-8">
                <Criativos inicio={intervalo.inicio} fim={intervalo.fim} versao={versao} rotuloPeriodo={rotuloPeriodo} />
              </CardContent>
            </Card>
          </TabsContent>

          {/* ---------------- TENDÊNCIA ---------------- */}
          <TabsContent value="tendencia" className="mt-6">
            <Card className="border-none shadow-xl shadow-slate-200/40 bg-white rounded-[2rem]">
              <CardContent className="p-6 md:p-8">
                <Tendencia
                  titulo="Tendência mensal"
                  pontos={pontosMes}
                  metricas={metricasTendencia}
                  idInicial={config.trend[0]} />
              </CardContent>
            </Card>
          </TabsContent>

          {/* ---------------- POR SEMANA ---------------- */}
          <TabsContent value="semana" className="mt-6 space-y-6">
            <Card className="border-none shadow-xl shadow-slate-200/40 bg-white rounded-[2rem]">
              <CardContent className="p-6 md:p-8">
                <Tendencia
                  titulo={`Semana a semana · ${MONTH_LABELS[mesDasSemanas - 1]}`}
                  pontos={pontosSemana}
                  metricas={metricasTendencia}
                  idInicial={config.trend[0]} />
                {periodo.kind === 'ytd' && (
                  <p className="text-[11px] text-slate-400 mt-3">
                    Semana pertence a um mês — mostrando {MONTH_LABELS[mesDasSemanas - 1]}.
                    Troque o período no topo para ver outro.
                  </p>
                )}
              </CardContent>
            </Card>
            <DetalheSemanas semanas={semanas} ano={ano} mes={mesDasSemanas} config={config} />
          </TabsContent>

          {/* ---------------- LANÇAMENTOS ---------------- */}
          <TabsContent value="lancamentos" className="mt-6">
            <Lancamentos ano={ano} manuais={manuais} semanas={semanas} config={config}
              podeEditar={isCommercialManager} mesInicial={ano === hoje.ano ? hoje.mes : 12} />
          </TabsContent>

          {/* ---------------- PERSONALIZAR ---------------- */}
          <TabsContent value="config" className="mt-6">
            <Card className="border-none shadow-xl shadow-slate-200/40 bg-white rounded-[2rem]">
              <CardContent className="p-6 md:p-8">
                <Personalizar config={config} podeEditar={isCommercialManager} />
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>
      )}
    </div>
  )
}

function CartaoKpi({ kpi }: { kpi: ReturnType<typeof buildKpis>[number] }) {
  // 'neutral' não tem lado bom: variar não é bom nem ruim (ex.: investimento).
  const bom = kpi.delta == null || kpi.direction === 'neutral' ? null
    : kpi.direction === 'up-good' ? kpi.delta > 0 : kpi.delta < 0
  const Icone = kpi.delta == null ? Minus : kpi.delta > 0 ? TrendingUp : TrendingDown
  return (
    <div className="rounded-2xl bg-white border border-slate-100 shadow-lg shadow-slate-200/30 px-4 py-3.5">
      <p className="text-[10px] uppercase font-black tracking-widest text-slate-400 truncate">{kpi.label}</p>
      <p className="text-xl font-bold text-slate-800 mt-1 tabular-nums">{fmtMetric(kpi.format, kpi.value)}</p>
      {kpi.delta != null && (
        <p className={cn(
          "text-[11px] font-bold mt-0.5 flex items-center gap-1",
          bom === null ? "text-slate-400" : bom ? "text-emerald-600" : "text-rose-500",
        )}>
          <Icone className="w-3 h-3" />
          {kpi.delta > 0 ? '+' : ''}{Math.round(kpi.delta * 100)}%
          <span className="text-slate-300 font-medium">vs. anterior</span>
        </p>
      )}
    </div>
  )
}

function CartaoDiagnostico({ d }: { d: ReturnType<typeof buildDiagnostics>[number] }) {
  const cor = {
    good: "border-emerald-200 bg-emerald-50/60",
    bad: "border-rose-200 bg-rose-50/60",
    warn: "border-amber-200 bg-amber-50/60",
    neutral: "border-slate-200 bg-slate-50",
  }[d.tone]
  const Icone = d.tone === 'good' ? CheckCircle2 : d.tone === 'neutral' ? Minus : AlertTriangle
  const corIcone = {
    good: "text-emerald-600", bad: "text-rose-500", warn: "text-amber-600", neutral: "text-slate-400",
  }[d.tone]
  return (
    <div className={cn("rounded-2xl border-2 px-4 py-3.5 space-y-1", cor)}>
      <p className="text-xs font-bold text-slate-700 flex items-center gap-1.5">
        <Icone className={cn("w-3.5 h-3.5 shrink-0", corIcone)} /> {d.title}
      </p>
      <p className="text-xs text-slate-500 leading-relaxed">{d.text}</p>
    </div>
  )
}

/**
 * Detalhamento semana a semana do mês: as cinco semanas de UM mês, e cada
 * linha mostra a barra proporcional ao maior valor dela.
 */
function DetalheSemanas({ semanas, ano, mes, config }: {
  semanas: WeekRecord[]
  ano: number
  mes: number
  config: DashboardConfig
}) {
  const linhas = useMemo(() => {
    const defs = config.tableRows
      .map((id) => resolveMetric(id, config))
      .filter((d): d is NonNullable<typeof d> => !!d)
    return defs.map((def) => {
      const valores = SEMANAS.map((s) => evalMetric(def, weekRaw(semanas, ano, mes, s)))
      const maior = Math.max(...valores.map((v) => v ?? 0), 0)
      return { def, valores, maior }
    })
  }, [semanas, ano, mes, config])

  return (
    <Card className="border-none shadow-xl shadow-slate-200/40 bg-white rounded-[2rem]">
      <CardContent className="p-6 md:p-8 space-y-4">
        <div>
          <p className="text-sm font-bold text-slate-800">Detalhamento · {MONTH_LABELS[mes - 1]}</p>
          <p className="text-xs text-slate-400 mt-0.5">
            A barra compara as semanas entre si — o que escolher em Personalizar aparece aqui.
          </p>
        </div>
        <div className="space-y-2.5">
          {linhas.map(({ def, valores, maior }) => (
            <div key={def.id} className="grid grid-cols-[minmax(8rem,1.4fr)_repeat(5,1fr)] gap-2 items-center">
              <p className="text-xs font-bold text-slate-600 truncate pr-2">{def.label}</p>
              {valores.map((v, i) => (
                <div key={i} className="min-w-0">
                  <div className="h-7 rounded-lg bg-slate-50 relative overflow-hidden">
                    {v != null && maior > 0 && (
                      <div className="absolute inset-y-0 left-0 bg-primary/15 rounded-lg transition-all"
                        style={{ width: `${Math.max((v / maior) * 100, 3)}%` }} />
                    )}
                    <span className="absolute inset-0 flex items-center justify-center text-[11px] font-bold text-slate-600 tabular-nums">
                      {v == null ? <span className="text-slate-300">—</span> : fmtMetric(def.format, v)}
                    </span>
                  </div>
                  <p className="text-[9px] text-center text-slate-300 font-bold mt-0.5">S{i + 1}</p>
                </div>
              ))}
            </div>
          ))}
        </div>
      </CardContent>
    </Card>
  )
}

/**
 * Lançamento manual — o que a Central não sabe (pageview, pitch, caixa,
 * histórico antigo, correções). Vence o automático campo a campo e nunca é
 * sobrescrito: mora em commercial_docs ('funil-manual'), separado.
 */
function Lancamentos({ ano, manuais, semanas, config, podeEditar, mesInicial }: {
  ano: number
  manuais: LancamentoManual[]
  semanas: WeekRecord[]
  config: DashboardConfig
  podeEditar: boolean
  mesInicial: number
}) {
  const { user } = useAuth()
  const { salvar: salvarDoc, apagar } = useDocsComercial()
  const [mes, setMes] = useState(mesInicial)
  const [semana, setSemana] = useState<WeekIndex>(1)
  const [salvando, setSalvando] = useState(false)

  const chave = `${ano}-${pad(mes)}-S${semana}`
  const atual = manuais.find((m) => m.id === chave)
  const auto = semanas.find((w) => chaveSemana(w) === chave)?.auto || {}
  const [edit, setEdit] = useState<RawMetrics>({})
  const [carregado, setCarregado] = useState('')
  // Trocar de semana (ou chegar o que está gravado) recarrega o formulário.
  const marca = `${chave}|${String(atual?.atualizadoEm ?? '')}`
  if (carregado !== marca) {
    setCarregado(marca)
    setEdit(limparBruto(atual?.valores))
  }

  const salvar = async () => {
    const p = partesDaChave(chave)
    if (!p) return
    setSalvando(true)
    try {
      await salvarDoc('funil-manual', chave, {
        ano: p.ano, mes: p.mes, semana: p.semana,
        valores: limparBruto(edit), atualizadoPor: user?.id || null, atualizadoEm: agora(),
      })
      toast.success("Lançamento salvo", { description: `${MONTH_LABELS[mes - 1]} · S${semana}` })
    } catch (e) {
      toast.error("Erro ao salvar", { description: e instanceof Error ? e.message : undefined })
    } finally { setSalvando(false) }
  }

  const remover = async () => {
    if (!atual || !window.confirm(`Apagar o lançamento manual de ${MONTH_LABELS[mes - 1]} · S${semana}? Os números voltam a ser só os da Central.`)) return
    setSalvando(true)
    try {
      await apagar('funil-manual', chave)
      toast.success("Lançamento apagado")
    } catch (e) {
      toast.error("Erro ao apagar", { description: e instanceof Error ? e.message : undefined })
    } finally { setSalvando(false) }
  }

  return (
    <Card className="border-none shadow-xl shadow-slate-200/40 bg-white rounded-[2rem]">
      <CardContent className="p-6 md:p-8 space-y-5">
        <div className="flex items-start justify-between gap-3 flex-wrap">
          <div>
            <p className="text-sm font-bold text-slate-800 flex items-center gap-2">
              <PencilLine className="w-4 h-4 text-primary" /> Lançamento manual
            </p>
            <p className="text-xs text-slate-400 mt-0.5 max-w-xl">
              O que for lançado aqui vence o número automático, campo a campo. Deixe em
              branco o que deve continuar vindo do Funil Agência. Pageview, pitch, caixa,
              R2+, perdas, implementação e contatos do CRM só existem por aqui.
            </p>
            {!podeEditar && (
              <p className="text-[11px] font-bold text-slate-400 mt-2">Só Owner e Admin lançam números. Você vê o que está gravado.</p>
            )}
          </div>
          <div className="flex items-center gap-2">
            <Select value={String(mes)} onValueChange={(v) => setMes(Number(v))}>
              <SelectTrigger className="h-9 w-auto gap-2 rounded-xl text-xs font-bold"><SelectValue /></SelectTrigger>
              <SelectContent>
                {MONTH_LABELS.map((r, i) => (
                  <SelectItem key={r} value={String(i + 1)} className="text-xs">{r}</SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Select value={String(semana)} onValueChange={(v) => setSemana(Number(v) as WeekIndex)}>
              <SelectTrigger className="h-9 w-auto gap-2 rounded-xl text-xs font-bold"><SelectValue /></SelectTrigger>
              <SelectContent>
                {SEMANAS.map((s) => <SelectItem key={s} value={String(s)} className="text-xs">Semana {s}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {WEEK_FIELDS.map((campo) => {
            const def = resolveMetric(campo, config)
            const ehDinheiro = !!def?.format?.startsWith('currency')
            const automatico = auto[campo]
            return (
              <div key={campo} className="space-y-1.5">
                <p className="text-[10px] uppercase font-black tracking-widest text-slate-400 truncate">
                  {def?.label || campo}
                </p>
                <InputNumero
                  value={edit[campo] ?? null}
                  decimais={ehDinheiro ? 2 : 0}
                  prefixo={ehDinheiro ? 'R$' : undefined}
                  placeholder={automatico !== undefined ? `Central: ${def ? fmtMetric(def.format, automatico) : automatico}` : '—'}
                  disabled={!podeEditar}
                  className="rounded-xl h-10"
                  onValor={(v) => setEdit((e) => {
                    const novo = { ...e }
                    if (v == null) delete novo[campo]
                    else novo[campo] = v
                    return novo
                  })} />
              </div>
            )
          })}
        </div>

        {podeEditar && (
          <div className="flex justify-end gap-2">
            {atual && (
              <Button variant="ghost" onClick={remover} disabled={salvando}
                className="rounded-xl font-bold text-xs h-10 text-slate-400 hover:text-rose-600">
                <Trash2 className="w-4 h-4 mr-2" /> Apagar lançamento
              </Button>
            )}
            <Button onClick={salvar} disabled={salvando} className="rounded-xl font-bold text-xs h-10 px-6">
              {salvando ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <Save className="w-4 h-4 mr-2" />}
              Salvar {MONTH_LABELS[mes - 1]} · S{semana}
            </Button>
          </div>
        )}
      </CardContent>
    </Card>
  )
}

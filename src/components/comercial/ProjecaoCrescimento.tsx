import { memo, useMemo, useRef, useState } from "react"
import {
  ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Tooltip, CartesianGrid, Cell,
} from "recharts"
import {
  TrendingUp, Target, Receipt, RefreshCw, Users, Sparkles, CheckCircle2, XCircle,
  Zap, Wand2, Compass, Store, Check,
} from "lucide-react"
import { Input } from "@/components/ui/input"
import { InputNumero } from "@/components/comercial/InputNumero"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Slider } from "@/components/ui/slider"
import { Checkbox } from "@/components/ui/checkbox"
import { Textarea } from "@/components/ui/textarea"
import {
  Accordion, AccordionContent, AccordionItem, AccordionTrigger,
} from "@/components/ui/accordion"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import {
  brl, estadoPadraoAlavancas, servicosAtivos,
  CREDENCIAL_ESTRATEGICA, DIRECAO_ESTRATEGICA,
  type LinhaServico, type Servico,
} from "@/lib/comercial/comercial"
import {
  ALAVANCAS_INFO, PROJECAO_VAZIA, SERVICOS_QUADRO, numeroBr,
  analiseIsolada, alavancasDasFerramentas, ferramentaVisivel, ferramentasPorAlavanca,
  impactoFerramentas, metricasAtuais, projecaoInicial, resultadoProjecao,
  type AlavancaId, type EntradasProjecao, type EstadoFerramenta, type ProjecaoDiagnostico,
} from "@/lib/comercial/diagnostico"
import { cn } from "@/lib/utils"

const ICONE_ALAVANCA: Record<AlavancaId, typeof TrendingUp> = {
  ticket: TrendingUp, clientes: Users, recorrencia: RefreshCw,
}

const COR_ALAVANCA: Record<AlavancaId, { texto: string; fundo: string; borda: string }> = {
  ticket: { texto: 'text-primary', fundo: 'bg-primary/10', borda: 'border-primary/30' },
  clientes: { texto: 'text-emerald-600', fundo: 'bg-emerald-50', borda: 'border-emerald-200' },
  recorrencia: { texto: 'text-sky-600', fundo: 'bg-sky-50', borda: 'border-sky-200' },
}

const num = numeroBr

/** O Select do Radix não aceita value="" — sentinela para "todas". */
const SEM_LINHA = '__todas'

/**
 * O Sua Agência Projection nativo: faturamento = ticket × clientes × recorrência.
 * As ferramentas pré-estipuladas sugerem o impacto de cada alavanca — e um
 * clique aplica a sugestão nos sliders (a integração que o Lovable não tinha).
 * Memoizado: a ficha re-renderiza a cada tecla das notas e este bloco
 * (recharts + accordion) não pode pagar esse preço.
 */
export const ProjecaoCrescimento = memo(function ProjecaoCrescimento({
  projecao, onMudar, linhas = [], servicos = [], apresentando,
}: {
  projecao?: ProjecaoDiagnostico | null
  onMudar: (p: ProjecaoDiagnostico) => void
  /** Linhas vendáveis do catálogo — a lente da apresentação. */
  linhas?: LinhaServico[]
  /** Catálogo de serviços, para o chip de quem entrega cada ferramenta. */
  servicos?: Servico[]
  /** Na apresentação some o que é controle interno: o cliente está olhando. */
  apresentando?: boolean
}) {
  const proj = projecao || PROJECAO_VAZIA
  const entradas = proj.entradas
  const alavancas = proj.alavancas
  const [gerando, setGerando] = useState(false)
  // o timeout teatral do "Gerar projeção" não pode espalhar um proj velho
  const projRef = useRef(proj); projRef.current = proj

  const atuais = useMemo(() => metricasAtuais(entradas), [entradas])
  const resultado = useMemo(() => resultadoProjecao(entradas, alavancas), [entradas, alavancas])
  const isolada = useMemo(() => analiseIsolada(entradas), [entradas])

  const linha = useMemo(
    () => (proj.linhaId ? linhas.find((l) => l.id === proj.linhaId) || null : null),
    [proj.linhaId, linhas],
  )
  /** Os serviços que ESTA linha entrega, pelo escopo padrão dela. */
  const servicosDaLinha = useMemo(() => {
    if (!linha) return null
    return new Set(servicosAtivos(linha, estadoPadraoAlavancas(linha)).map((s) => s.servicoId))
  }, [linha])
  const idsDoCatalogo = useMemo(() => new Set(servicos.map((s) => s.id)), [servicos])
  const rotuloServico = useMemo(() => {
    const m = new Map<string, string>()
    for (const s of servicos) m.set(s.id, s.resumo || s.nome)
    return m
  }, [servicos])

  const marcada = (id: string) => !!proj.ferramentas?.[id]?.marcada || !!proj.ferramentas?.[id]?.nota?.trim()

  /** Por alavanca: o que a Sua Agência executa nesta linha × o que a casa executa. */
  const grupos = useMemo(() => {
    const saida = {} as Record<AlavancaId, { agencia: ReturnType<typeof ferramentasPorAlavanca>; casa: ReturnType<typeof ferramentasPorAlavanca> }>
    for (const info of ALAVANCAS_INFO) {
      const visiveis = ferramentasPorAlavanca(info.id)
        .filter((f) => ferramentaVisivel(f, servicosDaLinha, idsDoCatalogo, marcada(f.id)))
      saida[info.id] = {
        agencia: visiveis.filter((f) => !SERVICOS_QUADRO.includes(f.servicoId)),
        casa: visiveis.filter((f) => SERVICOS_QUADRO.includes(f.servicoId)),
      }
    }
    return saida
  }, [servicosDaLinha, idsDoCatalogo, proj.ferramentas])   // eslint-disable-line react-hooks/exhaustive-deps

  const idsVisiveis = useMemo(() => {
    const s = new Set<string>()
    for (const info of ALAVANCAS_INFO) {
      for (const f of [...grupos[info.id].agencia, ...grupos[info.id].casa]) s.add(f.id)
    }
    return s
  }, [grupos])

  const impacto = useMemo(
    () => impactoFerramentas(proj.ferramentas, undefined, idsVisiveis),
    [proj.ferramentas, idsVisiveis],
  )

  /** Marca as da linha que ainda não têm decisão — nunca reativa um "não". */
  const marcarDaLinha = () => {
    const estado = { ...(proj.ferramentas || {}) }
    for (const info of ALAVANCAS_INFO) {
      for (const f of grupos[info.id].agencia) {
        if (estado[f.id]?.marcada === undefined) estado[f.id] = { ...(estado[f.id] || {}), marcada: true }
      }
    }
    onMudar({ ...proj, ferramentas: estado })
  }

  const setEntrada = (patch: Partial<EntradasProjecao>) => (
    onMudar({ ...proj, entradas: { ...entradas, ...patch } })
  )
  const setAlavanca = (id: AlavancaId, v: number) => (
    onMudar({ ...proj, alavancas: { ...alavancas, [id]: v } })
  )
  const setFerramenta = (id: string, patch: EstadoFerramenta) => (
    onMudar({
      ...proj,
      ferramentas: { ...(proj.ferramentas || {}), [id]: { ...(proj.ferramentas?.[id] || {}), ...patch } },
    })
  )

  const gerarInicial = () => {
    setGerando(true)
    // a pequena espera é teatral de propósito (mesmos 800ms do original) —
    // e recalcula sobre o proj ATUAL via ref, não o do clique
    setTimeout(() => {
      const atual = projRef.current
      const sugestao = projecaoInicial(atual.entradas)
      if (sugestao) onMudar({ ...atual, alavancas: sugestao })
      setGerando(false)
    }, 800)
  }

  const aplicarFerramentas = () => {
    onMudar({ ...proj, alavancas: alavancasDasFerramentas(proj.ferramentas) })
  }

  return (
    <div className="space-y-6">
      {/* 1 · HOJE */}
      <Bloco icone={<TrendingUp className="w-4 h-4 text-primary" />} titulo="Hoje"
        descricao="Os números do restaurante agora">
        {apresentando && atuais ? (
          /* Na frente do cliente, os campos de entrada viram uma leitura só —
             ninguém apresenta uma proposta digitando dentro dela. */
          <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
            <LeituraGrande rotulo="Faturamento" valor={brl(entradas.faturamentoAtual!)} />
            <LeituraGrande rotulo="Ticket médio" valor={brl(entradas.ticketMedio!)} />
            <LeituraGrande rotulo="Recorrência" valor={`${num(entradas.recorrencia!)}x`} />
            <LeituraGrande rotulo="Clientes únicos/mês" valor={num(atuais.clientesUnicosMes)} />
            {entradas.faturamentoMeta != null && entradas.faturamentoMeta > 0 && (
              <LeituraGrande rotulo="Objetivo" valor={brl(entradas.faturamentoMeta)} destaque />
            )}
          </div>
        ) : (
          <>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <CampoMoeda rotulo="Faturamento atual" icone={<TrendingUp className="w-3.5 h-3.5" />}
                valor={entradas.faturamentoAtual} onMudar={(v) => setEntrada({ faturamentoAtual: v })} />
              <CampoMoeda rotulo="Faturamento objetivo" icone={<Target className="w-3.5 h-3.5" />}
                valor={entradas.faturamentoMeta} onMudar={(v) => setEntrada({ faturamentoMeta: v })} />
              <CampoMoeda rotulo="Ticket médio" icone={<Receipt className="w-3.5 h-3.5" />}
                valor={entradas.ticketMedio} onMudar={(v) => setEntrada({ ticketMedio: v })} />
              <div className="space-y-1.5">
                <Rotulo icone={<RefreshCw className="w-3.5 h-3.5" />} texto="Recorrência média/mês" />
                <InputNumero value={entradas.recorrencia} decimais={1} placeholder="Ex.: 1,2"
                  className="rounded-xl h-10"
                  onValor={(v) => setEntrada({ recorrencia: v })} />
                <p className="text-[10px] text-slate-400">Quantas vezes o cliente volta por mês</p>
              </div>
            </div>
            <div className="flex items-end gap-3 flex-wrap pt-1">
              <Calculado rotulo="Pedidos/mês" valor={atuais ? num(atuais.pedidosMes) : '—'} />
              <Calculado rotulo="Clientes únicos/mês" valor={atuais ? num(atuais.clientesUnicosMes) : '—'} />
              <Button onClick={gerarInicial} size="sm" disabled={gerando || !projecaoInicial(entradas)}
                className="ml-auto h-9 rounded-xl font-bold text-xs">
                <Sparkles className={cn("w-3.5 h-3.5 mr-1.5", gerando && "animate-pulse")} />
                {gerando ? 'Gerando…' : 'Gerar projeção'}
              </Button>
            </div>
          </>
        )}
      </Bloco>

      {/* 2 · AS TRÊS FORMAS DE CRESCER */}
      <Bloco titulo="As três formas de crescer"
        descricao="Vender melhor, vender mais e vender mais vezes — o método ataca as três ao mesmo tempo">
        <div className="space-y-6">
          {ALAVANCAS_INFO.map((info) => {
            const Icone = ICONE_ALAVANCA[info.id]
            const cor = COR_ALAVANCA[info.id]
            return (
              <div key={info.id} className="space-y-2">
                <div className="flex items-center justify-between gap-3">
                  <p className="text-sm font-bold text-slate-700 flex items-center gap-2">
                    <span className={cn("w-8 h-8 rounded-lg flex items-center justify-center", cor.fundo)}>
                      <Icone className={cn("w-4 h-4", cor.texto)} />
                    </span>
                    {info.rotulo}
                    <span className="text-[10px] uppercase font-black tracking-widest text-slate-300">{info.subtitulo}</span>
                  </p>
                  <p className={cn("text-2xl font-bold", cor.texto)}>+{Math.round(alavancas[info.id])}%</p>
                </div>
                <Slider value={[alavancas[info.id]]} min={0} max={100} step={1}
                  onValueChange={([v]) => setAlavanca(info.id, v)} className="cursor-pointer" />
                <p className="text-[10px] text-slate-400">{info.dica}</p>
              </div>
            )
          })}
        </div>
        {/* o que sobrou da análise isolada: a única frase que o vendedor usa */}
        {isolada && isolada.sozinha > 0 && (
          <p className="text-xs text-slate-500 bg-primary/5 border border-primary/20 rounded-2xl px-4 py-3">
            💡 Uma alavanca sozinha precisaria crescer <strong>+{num(isolada.sozinha)}%</strong> para
            chegar ao objetivo. Trabalhando as <strong>três juntas</strong>, cada uma precisa de só{' '}
            <strong className="text-primary">+{num(isolada.juntas)}%</strong>.
          </p>
        )}
      </Bloco>

      {/* 3 · O PLANO */}
      <Bloco icone={<Target className="w-4 h-4 text-primary" />} titulo="O plano"
        descricao="O que vai ser feito em cada frente"
        acao={linhas.length > 0 && (
          <Select value={proj.linhaId || SEM_LINHA}
            onValueChange={(v) => onMudar({ ...proj, linhaId: v === SEM_LINHA ? undefined : v })}>
            <SelectTrigger className="h-9 w-auto gap-2 rounded-xl border-slate-200 text-xs font-bold text-slate-600">
              <SelectValue placeholder="Todas as ferramentas" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={SEM_LINHA} className="text-xs">Todas as ferramentas</SelectItem>
              {linhas.map((l) => (
                <SelectItem key={l.id} value={l.id} className="text-xs">{l.nome}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        )}>

        {/* Faixa global da estratégia — ilustra, não calcula. É o que separa a
            proposta de uma lista de execução: antes das ferramentas, o que se
            vende é a capacidade de decidir o que fazer. */}
        <div className="rounded-2xl border border-orange-200 bg-orange-50/50 px-5 py-5 space-y-4">
          <div className="flex items-start gap-3.5">
            <span className="w-10 h-10 rounded-xl bg-orange-100 flex items-center justify-center shrink-0">
              <Compass className="w-5 h-5 text-orange-600" />
            </span>
            <div className="min-w-0">
              <p className="text-sm font-bold text-slate-800">
                Direção Estratégica
                <span className="ml-2 text-[10px] uppercase font-black tracking-widest text-orange-400">em todas as linhas</span>
              </p>
              <p className="text-xs text-slate-500 mt-0.5">
                Não é uma alavanca: é o que decide <strong>quais</strong> alavancas puxar, em que ordem e o
                que muda na operação. {linha ? <>Aqui, sob a linha <strong>{linha.nome}</strong>.</> : null}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-x-5 gap-y-4 sm:pl-[3.375rem]">
            {DIRECAO_ESTRATEGICA.map((grupo) => (
              <div key={grupo.titulo} className="space-y-1.5">
                <p className="text-[10px] uppercase font-black tracking-widest text-orange-500">
                  {grupo.titulo}
                </p>
                <ul className="space-y-1">
                  {grupo.itens.map((item) => (
                    <li key={item} className="text-xs text-slate-600 flex items-start gap-1.5 leading-snug">
                      <span className="mt-[0.3rem] w-1 h-1 rounded-full bg-orange-400 shrink-0" />
                      {item}
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-x-2 gap-y-1.5 pt-1 sm:pl-[3.375rem]">
            {CREDENCIAL_ESTRATEGICA.map((c, i) => (
              <span key={c} className="text-[11px] font-bold text-orange-700 flex items-center gap-2">
                {i > 0 && <span className="text-orange-300">·</span>}
                {c}
              </span>
            ))}
          </div>
        </div>

        <Accordion type="multiple" className="space-y-3">
          {ALAVANCAS_INFO.map((info) => {
            const Icone = ICONE_ALAVANCA[info.id]
            const cor = COR_ALAVANCA[info.id]
            const prog = impacto.porAlavanca[info.id]
            const g = grupos[info.id]
            return (
              <AccordionItem key={info.id} value={info.id}
                className={cn("border-2 rounded-2xl overflow-hidden", cor.borda)}>
                <AccordionTrigger className="px-4 py-3 hover:no-underline hover:bg-slate-50/60">
                  <div className="flex items-center justify-between w-full pr-3">
                    <p className="text-sm font-bold text-slate-700 flex items-center gap-2.5">
                      <span className={cn("w-8 h-8 rounded-lg flex items-center justify-center", cor.fundo)}>
                        <Icone className={cn("w-4 h-4", cor.texto)} />
                      </span>
                      {info.rotulo}
                      <span className="text-[10px] uppercase font-black tracking-widest text-slate-300">{info.subtitulo}</span>
                    </p>
                    <span className={cn("text-xs font-bold", cor.texto)}>
                      {prog.marcadas}/{prog.total}
                      {prog.marcadas > 0 && <span className="text-slate-400 font-medium"> · +{prog.min}% a +{prog.max}%</span>}
                    </span>
                  </div>
                </AccordionTrigger>
                <AccordionContent className="px-4 pb-4 space-y-4">
                  {g.agencia.length > 0 && (
                    <div className="space-y-2.5">
                      <p className="text-[10px] uppercase font-black tracking-widest text-slate-400">
                        A Sua Agência executa
                      </p>
                      {g.agencia.map((f) => (
                        <CartaoFerramenta key={f.id} f={f} cor={cor} apresentando={apresentando}
                          chip={rotuloServico.get(f.servicoId)}
                          foraDaLinha={!!servicosDaLinha && !servicosDaLinha.has(f.servicoId)
                            && !SERVICOS_QUADRO.includes(f.servicoId) && idsDoCatalogo.has(f.servicoId)}
                          estado={proj.ferramentas?.[f.id] || {}}
                          onEstado={(patch) => setFerramenta(f.id, patch)} />
                      ))}
                    </div>
                  )}
                  {g.casa.length > 0 && (
                    <div className="space-y-2.5">
                      <p className="text-[10px] uppercase font-black tracking-widest text-orange-400 flex items-center gap-1.5">
                        <Store className="w-3 h-3" /> O restaurante executa · dirigido pela Sua Agência
                      </p>
                      {g.casa.map((f) => (
                        <CartaoFerramenta key={f.id} f={f} cor={cor} apresentando={apresentando}
                          chip={undefined} foraDaLinha={false}
                          estado={proj.ferramentas?.[f.id] || {}}
                          onEstado={(patch) => setFerramenta(f.id, patch)} />
                      ))}
                    </div>
                  )}
                </AccordionContent>
              </AccordionItem>
            )
          })}
        </Accordion>

        {/* resumo do impacto + aplicar nos sliders */}
        <div className="rounded-2xl bg-gradient-to-r from-primary/5 via-emerald-50/60 to-sky-50/60 border border-primary/20 px-5 py-4 flex items-center gap-4 flex-wrap">
          <span className="w-10 h-10 rounded-full bg-primary/15 flex items-center justify-center shrink-0">
            <Zap className="w-5 h-5 text-primary" />
          </span>
          <div className="flex-1 min-w-[220px]">
            {impacto.totalMarcadas > 0 ? (
              <>
                <p className="text-sm font-bold text-slate-800">
                  Impacto esperado: +{impacto.totalMin}% a +{impacto.totalMax}%
                </p>
                <p className="text-xs text-slate-500">
                  {impacto.totalMarcadas} frente{impacto.totalMarcadas > 1 ? 's' : ''} no plano — a Sua Agência
                  executa o que é dela e dirige o que fica com a casa.
                </p>
              </>
            ) : (
              <>
                <p className="text-sm font-bold text-slate-800">Escolha as frentes deste plano</p>
                <p className="text-xs text-slate-500">Marque junto com o cliente — cada frente entra no impacto esperado.</p>
              </>
            )}
          </div>
          {!apresentando && linha && (
            <Button variant="ghost" size="sm" onClick={marcarDaLinha}
              className="h-9 rounded-xl font-bold text-xs text-slate-500">
              <Check className="w-3.5 h-3.5 mr-1.5" /> Marcar as da linha
            </Button>
          )}
          {impacto.totalMarcadas > 0 && !apresentando && (
            <Button variant="outline" size="sm" onClick={aplicarFerramentas}
              className="h-9 rounded-xl font-bold text-xs">
              <Wand2 className="w-3.5 h-3.5 mr-1.5" /> Aplicar nas alavancas
            </Button>
          )}
        </div>
      </Bloco>

      {/* 4 · ONDE VOCÊ CHEGA */}
      {!atuais ? (
        <p className="text-xs text-slate-400 bg-slate-50 rounded-2xl px-4 py-3">
          Preencha <strong>faturamento atual</strong>, <strong>ticket médio</strong> e{' '}
          <strong>recorrência</strong> para ver a projeção.
        </p>
      ) : resultado && (
        <Bloco icone={<Target className="w-4 h-4 text-primary" />} titulo="Onde você chega"
          descricao="O resultado das três alavancas trabalhando juntas"
          acao={resultado.metaAtingida != null && (
            <Badge className={cn(
              "text-[10px] font-black uppercase",
              resultado.metaAtingida
                ? "bg-emerald-100 text-emerald-700 hover:bg-emerald-100"
                : "bg-red-100 text-red-600 hover:bg-red-100",
            )}>
              {resultado.metaAtingida
                ? <><CheckCircle2 className="w-3 h-3 mr-1" /> Meta atingida</>
                : <><XCircle className="w-3 h-3 mr-1" /> Abaixo da meta</>}
            </Badge>
          )}>
          <div className="rounded-2xl bg-primary/5 border border-primary/20 px-5 py-4">
            <p className="text-[10px] uppercase font-black tracking-widest text-slate-400">Faturamento projetado</p>
            <p className="text-3xl font-bold text-primary mt-0.5">{brl(Math.round(resultado.faturamentoProjetado))}</p>
            {entradas.faturamentoAtual != null && entradas.faturamentoAtual > 0 && (
              <p className="text-xs text-slate-500 mt-1">
                de {brl(entradas.faturamentoAtual)} para {brl(Math.round(resultado.faturamentoProjetado))} por mês
                {' — '}<strong className="text-primary">
                  +{brl(Math.round(resultado.faturamentoProjetado - entradas.faturamentoAtual))}
                </strong>
                {' '}(+{num(((resultado.faturamentoProjetado / entradas.faturamentoAtual) - 1) * 100)}%)
              </p>
            )}
          </div>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <CartaoResultado rotulo="Ticket projetado" valor={brl(Math.round(resultado.ticketProjetado * 100) / 100)} />
            <CartaoResultado rotulo="Clientes projetados" valor={num(resultado.clientesProjetados)} />
            <CartaoResultado rotulo="Recorrência projetada" valor={`${num(resultado.recorrenciaProjetada)}x`} />
            <CartaoResultado rotulo="Pedidos projetados/mês" valor={num(resultado.pedidosProjetados)} />
          </div>
          <GraficoComparativo
            atual={entradas.faturamentoAtual!}
            projetado={resultado.faturamentoProjetado}
            meta={entradas.faturamentoMeta} />
          {resultado.gap != null && (
            <div className={cn(
              "rounded-2xl border-2 px-5 py-4",
              resultado.metaAtingida ? "bg-emerald-50/60 border-emerald-200" : "bg-red-50/60 border-red-200",
            )}>
              <p className="text-sm font-bold flex items-center gap-1.5">
                {resultado.metaAtingida
                  ? <><CheckCircle2 className="w-4 h-4 text-emerald-600" /> Meta superada</>
                  : <><TrendingUp className="w-4 h-4 text-red-500" /> Gap para a meta</>}
              </p>
              <p className={cn("text-2xl font-bold mt-1", resultado.metaAtingida ? "text-emerald-700" : "text-red-600")}>
                {resultado.metaAtingida
                  ? `+${brl(Math.round(Math.abs(resultado.gap)))} acima da meta`
                  : `Faltam ${brl(Math.round(Math.abs(resultado.gap)))}`}
              </p>
            </div>
          )}
          {/* corresponsabilidade: dita na tela e no PDF, sem tirar o corpo fora */}
          <p className="text-[11px] text-slate-400 leading-relaxed">
            A projeção considera as frentes marcadas acima. A Sua Agência executa as frentes de serviço e
            dirige, tática e estrategicamente, as ações que ficam com o restaurante.
          </p>
        </Bloco>
      )}
    </div>
  )
})

/** Um cartão de ferramenta — na apresentação, sem caixa de seleção nem nota. */
function CartaoFerramenta({ f, cor, estado, onEstado, chip, foraDaLinha, apresentando }: {
  f: { id: string; rotulo: string; descricao: string; impactoMin: number; impactoMax: number }
  cor: { texto: string; fundo: string; borda: string }
  estado: EstadoFerramenta
  onEstado: (patch: EstadoFerramenta) => void
  chip?: string
  foraDaLinha: boolean
  apresentando?: boolean
}) {
  if (apresentando && !estado.marcada) return null
  return (
    <div className={cn(
      "rounded-xl border px-4 py-3 transition-colors",
      estado.marcada ? "bg-slate-50 border-slate-200" : "bg-white border-slate-100",
    )}>
      <div className="flex items-start gap-3">
        {!apresentando && (
          <Checkbox checked={!!estado.marcada} className="mt-0.5"
            onCheckedChange={(v) => onEstado({ marcada: v === true })} />
        )}
        <div className="flex-1 min-w-0 space-y-1">
          <div className="flex items-start justify-between gap-2">
            <button type="button" disabled={apresentando}
              onClick={() => onEstado({ marcada: !estado.marcada })}
              className={cn("text-sm font-bold text-left",
                estado.marcada && !apresentando ? "text-slate-500" : "text-slate-700")}>
              {f.rotulo}
            </button>
            <div className="flex items-center gap-1.5 shrink-0">
              {chip && (
                <Badge variant="outline" className="text-[9px] font-black uppercase border-slate-200 text-slate-400">
                  {chip}
                </Badge>
              )}
              <Badge variant="outline" className={cn("text-[10px] font-bold", cor.borda, cor.texto)}>
                +{f.impactoMin}% a +{f.impactoMax}%
              </Badge>
            </div>
          </div>
          <p className="text-xs text-slate-400">{f.descricao}</p>
          {foraDaLinha && !apresentando && (
            <p className="text-[10px] text-amber-600">Fora do escopo da linha escolhida — marcada mesmo assim.</p>
          )}
          {estado.marcada && !apresentando && (
            <Textarea rows={1} value={estado.nota || ''}
              placeholder="Nota sobre como aplicar aqui…"
              className="rounded-lg text-xs mt-1.5"
              onChange={(e) => onEstado({ nota: e.target.value })} />
          )}
          {estado.nota?.trim() && apresentando && (
            <p className="text-xs text-slate-500 italic">{estado.nota.trim()}</p>
          )}
        </div>
      </div>
    </div>
  )
}

function LeituraGrande({ rotulo, valor, destaque }: { rotulo: string; valor: string; destaque?: boolean }) {
  return (
    <div>
      <p className="text-[10px] uppercase font-black tracking-widest text-slate-400">{rotulo}</p>
      <p className={cn("text-xl font-bold", destaque ? "text-emerald-600" : "text-slate-700")}>{valor}</p>
    </div>
  )
}

function GraficoComparativo({ atual, projetado, meta }: {
  atual: number
  projetado: number
  meta: number | null
}) {
  const dados = [
    { nome: 'Atual', valor: atual, cor: '#cbd5e1' },
    { nome: 'Projetado', valor: Math.round(projetado), cor: 'hsl(var(--primary))' },
    ...(meta != null && meta > 0 ? [{ nome: 'Meta', valor: meta, cor: '#10b981' }] : []),
  ]
  return (
    <div className="h-60">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={dados} margin={{ top: 8, right: 8, bottom: 0, left: 8 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" vertical={false} />
          <XAxis dataKey="nome" tick={{ fontSize: 11, fill: '#94a3b8' }} axisLine={false} tickLine={false} />
          <YAxis tick={{ fontSize: 10, fill: '#94a3b8' }} axisLine={false} tickLine={false}
            width={64} tickFormatter={(v: number) => `R$ ${(v / 1000).toFixed(0)}k`} />
          <Tooltip formatter={(v: number) => [brl(v), '']}
            contentStyle={{ borderRadius: 12, border: 'none', boxShadow: '0 8px 24px rgba(15,23,42,.12)', fontSize: 12 }} />
          <Bar dataKey="valor" radius={[10, 10, 0, 0]}>
            {dados.map((d) => <Cell key={d.nome} fill={d.cor} />)}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  )
}

function Bloco({ icone, titulo, descricao, acao, children }: {
  icone?: React.ReactNode
  titulo: string
  descricao?: string
  acao?: React.ReactNode
  children: React.ReactNode
}) {
  return (
    <div className="rounded-[1.5rem] border border-slate-100 p-5 md:p-6 space-y-4">
      <div className="flex items-start justify-between gap-3 flex-wrap">
        <div>
          <p className="text-sm font-bold text-slate-800 flex items-center gap-2">{icone} {titulo}</p>
          {descricao && <p className="text-xs text-slate-400 mt-0.5">{descricao}</p>}
        </div>
        {acao}
      </div>
      {children}
    </div>
  )
}

function Rotulo({ icone, texto }: { icone?: React.ReactNode; texto: string }) {
  return (
    <p className="text-[10px] uppercase font-black tracking-widest text-slate-400 flex items-center gap-1.5">
      {icone} {texto}
    </p>
  )
}

function CampoMoeda({ rotulo, icone, valor, onMudar }: {
  rotulo: string
  icone?: React.ReactNode
  valor: number | null
  onMudar: (v: number | null) => void
}) {
  return (
    <div className="space-y-1.5">
      <Rotulo icone={icone} texto={rotulo} />
      <InputNumero value={valor} onValor={onMudar} prefixo="R$" placeholder="—"
        className="rounded-xl h-10" />
    </div>
  )
}

function Calculado({ rotulo, valor }: { rotulo: string; valor: string }) {
  return (
    <div className="rounded-xl bg-slate-50 px-4 py-2.5">
      <p className="text-[10px] uppercase font-black tracking-widest text-slate-400">{rotulo}</p>
      <p className="text-lg font-bold text-primary">{valor}</p>
    </div>
  )
}

function CartaoResultado({ rotulo, valor }: { rotulo: string; valor: string }) {
  return (
    <div className="rounded-2xl bg-primary/5 border border-primary/15 px-4 py-3">
      <p className="text-[10px] uppercase font-black tracking-widest text-slate-400">{rotulo}</p>
      <p className="text-xl font-bold text-primary mt-0.5">{valor}</p>
    </div>
  )
}

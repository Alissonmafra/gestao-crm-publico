import { useState } from "react"
import { toast } from "sonner"
import {
  Sparkles, Loader2, AlertTriangle, Flame, Lightbulb, Compass, ShieldAlert,
  MessageSquareWarning, Handshake, ListChecks, Presentation, Lock,
} from "lucide-react"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Textarea } from "@/components/ui/textarea"
import { supabase } from "@/integrations/supabase/client"
import { brl, NIVEIS_DIAGNOSTICO, type LinhaServico, type Servico } from "@/lib/comercial/comercial"
import {
  catalogoParaPrompt, cenarioParaPrompt, projecaoParaPrompt, tempoAtras,
  URGENCIA_ROTULO,
  type Diagnostico, type DiagnosticoIA, type DiagnosticoIAGravado, type EntradaDiagnosticoIA,
} from "@/lib/comercial/diagnostico"
import { notasParaTexto } from "@/lib/comercial/notas"
import { spinDasReunioes, reunioesDoDiagnostico } from "@/lib/comercial/reunioes"
import { cn } from "@/lib/utils"

const COR_URGENCIA: Record<string, string> = {
  alta: "bg-red-50 border-red-100 text-red-700",
  media: "bg-amber-50 border-amber-100 text-amber-700",
  baixa: "bg-slate-50 border-slate-100 text-slate-500",
}

/**
 * O diagnóstico gerado pela IA a partir do cenário anotado: leitura SPIN,
 * nível na jornada, recomendação de linha e o guia interno do vendedor.
 * A geração roda na edge function commercial-diagnosis-ai (que lê o cérebro
 * comercial do banco); aqui só montamos o material e exibimos.
 */
export function DiagnosticoIASecao({
  diag, linhas, servicos, anotacoes, onAnotacoes, onGravar,
  onMontarProposta, montandoProposta,
}: {
  /** O diagnóstico com o estado ATUAL da edição (não o snapshot salvo). */
  diag: Diagnostico
  /** Linhas vendáveis vigentes (seed + Firestore). */
  linhas: LinhaServico[]
  servicos: Servico[]
  anotacoes: string
  onAnotacoes: (v: string) => void
  onGravar: (ia: DiagnosticoIAGravado, nivelRotulo: string) => void
  onMontarProposta: (linhaId: string) => void
  montandoProposta: boolean
}) {
  const [gerando, setGerando] = useState(false)
  const [erro, setErro] = useState<string | null>(null)

  const ia = diag.ia
  const linhaPorId = new Map(linhas.map((l) => [l.id, l]))

  const gerar = async () => {
    const notasTexto = notasParaTexto(diag.notas || '')
    const projecaoTexto = projecaoParaPrompt(diag.projecao)
    // notas, projeção OU reunião vinculada bastam — doc legado só-numérico continua gerando
    if (!notasTexto.trim() && !projecaoTexto && !diag.reuniao && !diag.reuniaoComercial && !diag.reunioesComerciais?.length) {
      toast.error("Ficha vazia", { description: "Anote a reunião ou preencha a projeção antes de pedir o diagnóstico." })
      return
    }
    setGerando(true)
    setErro(null)
    try {
      // O resumo SPIN das reuniões vinculadas (R1 primeiro, cada uma com o
      // papel). A transcrição crua (legado do Hub) não é enviada.
      const vinculadas = reunioesDoDiagnostico(diag)
      const resumoReuniao = vinculadas.length ? spinDasReunioes(vinculadas) : undefined
      const entrada: EntradaDiagnosticoIA = {
        restaurante: diag.restaurante || 'Restaurante sem nome',
        decisor: diag.decisor || undefined,
        cenarioTexto: cenarioParaPrompt(diag, notasTexto),
        projecaoTexto: projecaoTexto || undefined,
        catalogoTexto: catalogoParaPrompt(linhas, servicos),
        linhasIds: linhas.map((l) => l.id),
        anotacoes: anotacoes || undefined,
        resumoReuniao,
      }
      // o cérebro comercial NÃO vai daqui: a função lê do banco
      const { data, error } = await supabase.functions.invoke('commercial-diagnosis-ai', { body: entrada })
      if (error) {
        let msg = 'Erro ao falar com a IA. Tente novamente.'
        try {
          const corpo = await (error as any).context?.json?.()
          if (corpo?.error) msg = String(corpo.error)
        } catch { /* corpo não era JSON */ }
        setErro(msg)
        return
      }
      const resultado = data as { ok: true; data: DiagnosticoIA & { modelo: string } } | { ok: false; error: string } | null
      if (!resultado || !resultado.ok) { setErro((resultado as any)?.error || 'A IA não respondeu. Tente novamente.'); return }
      const { modelo, ...saida } = resultado.data
      onGravar(
        { ...saida, geradoEm: new Date().toISOString(), modelo },
        NIVEIS_DIAGNOSTICO[saida.nivel - 1] || '',
      )
      toast.success("Diagnóstico gerado")
    } catch {
      setErro('Erro inesperado ao falar com a IA. Tente novamente.')
    } finally {
      setGerando(false)
    }
  }

  const geradoEm = ia?.geradoEm ? new Date(ia.geradoEm) : null

  return (
    <div className="space-y-5">
      <div className="flex items-center gap-3 flex-wrap">
        <Button onClick={gerar} disabled={gerando}
          className="h-10 rounded-xl font-bold text-xs bg-primary shadow-lg shadow-primary/20">
          {gerando ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <Sparkles className="w-4 h-4 mr-2" />}
          {gerando ? 'Gerando…' : ia ? 'Gerar de novo' : 'Gerar diagnóstico com IA'}
        </Button>
        {geradoEm && (
          <p className="text-[11px] text-slate-400">
            Gerado {tempoAtras(geradoEm)} · o cenário mudou? Gere de novo.
          </p>
        )}
      </div>

      {gerando && (
        <p className="text-xs text-slate-400 bg-slate-50 rounded-2xl px-4 py-3">
          {diag.reuniaoComercial || diag.reunioesComerciais?.length || diag.reuniao
            ? 'Lendo as notas, a reunião, o método e o catálogo… isso leva um a dois minutos.'
            : 'Lendo o cenário, o método e o catálogo… isso leva por volta de um minuto.'}
        </p>
      )}

      {erro && (
        <p className="text-xs text-red-600 bg-red-50 rounded-2xl px-4 py-3 flex items-start gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" /> {erro}
        </p>
      )}

      {!ia && !gerando && (
        <p className="text-xs text-slate-400">
          A IA lê as notas da reunião (com os destaques em vermelho como dores centrais)
          e a projeção, aplica o método comercial da Sua Agência e devolve: leitura do cenário,
          dores com implicação, direcionamento, a linha recomendada e o guia do vendedor.
        </p>
      )}

      {ia && (
        <div className="space-y-6">
          {/* nível + leitura */}
          <div className="space-y-2">
            <Badge variant="outline" className="text-[9px] font-black uppercase border-primary/30 text-primary">
              {NIVEIS_DIAGNOSTICO[ia.nivel - 1] || `Nível ${ia.nivel}`}
            </Badge>
            <p className="text-sm text-slate-700 leading-relaxed whitespace-pre-wrap">{ia.leitura}</p>
          </div>

          {/* dores */}
          {!!ia.dores?.length && (
            <Secao icone={<Flame className="w-3.5 h-3.5" />} titulo="Dores e implicações">
              <div className="space-y-2">
                {ia.dores.map((d, i) => (
                  <div key={i} className={cn("rounded-2xl border px-4 py-3", COR_URGENCIA[d.urgencia] || COR_URGENCIA.baixa)}>
                    <p className="text-sm font-bold">{d.dor}</p>
                    <p className="text-xs mt-1 opacity-90">{d.implicacao}</p>
                    <p className="text-[9px] uppercase font-black tracking-widest mt-1.5 opacity-70">
                      {URGENCIA_ROTULO[d.urgencia] || d.urgencia}
                    </p>
                  </div>
                ))}
              </div>
            </Secao>
          )}

          {!!ia.oportunidades?.length && (
            <Secao icone={<Lightbulb className="w-3.5 h-3.5" />} titulo="Oportunidades">
              <Lista itens={ia.oportunidades} />
            </Secao>
          )}

          {/* direcionamento */}
          <Secao icone={<Compass className="w-3.5 h-3.5" />} titulo="Direcionamento (para falar ao cliente)">
            <p className="text-sm text-slate-700 leading-relaxed whitespace-pre-wrap">{ia.direcionamento}</p>
          </Secao>

          {/* recomendação */}
          <Recomendacao ia={ia} linhaPorId={linhaPorId}
            onMontarProposta={onMontarProposta} montandoProposta={montandoProposta}
            propostaJaCriada={!!diag.propostaId} />

          {/* guia do vendedor */}
          <div className="rounded-[1.5rem] tema-claro bg-slate-900 text-slate-100 p-5 md:p-6 space-y-5">
            <p className="text-[10px] uppercase font-black tracking-widest text-slate-400 flex items-center gap-1.5">
              <Lock className="w-3.5 h-3.5" /> Guia do vendedor — interno, não vai ao cliente
            </p>
            {!!ia.guiaVendedor.conducao?.length && (
              <Secao escura icone={<Handshake className="w-3.5 h-3.5" />} titulo="Como conduzir">
                <Lista itens={ia.guiaVendedor.conducao} escura />
              </Secao>
            )}
            {!!ia.guiaVendedor.cuidados?.length && (
              <Secao escura icone={<ShieldAlert className="w-3.5 h-3.5" />} titulo="Cuidados">
                <Lista itens={ia.guiaVendedor.cuidados} escura />
              </Secao>
            )}
            {!!ia.guiaVendedor.objecoes?.length && (
              <Secao escura icone={<MessageSquareWarning className="w-3.5 h-3.5" />} titulo="Objeções prováveis">
                <div className="space-y-2">
                  {ia.guiaVendedor.objecoes.map((o, i) => (
                    <div key={i} className="rounded-xl bg-white/5 px-4 py-3">
                      <p className="text-xs font-bold text-amber-300">“{o.objecao}”</p>
                      <p className="text-xs text-slate-300 mt-1">{o.resposta}</p>
                    </div>
                  ))}
                </div>
              </Secao>
            )}
            {!!ia.guiaVendedor.negociacao?.length && (
              <Secao escura icone={<Handshake className="w-3.5 h-3.5" />} titulo="Negociação">
                <Lista itens={ia.guiaVendedor.negociacao} escura />
              </Secao>
            )}
          </div>

          {!!ia.proximosPassos?.length && (
            <Secao icone={<ListChecks className="w-3.5 h-3.5" />} titulo="Próximos passos">
              <Lista itens={ia.proximosPassos} />
            </Secao>
          )}
        </div>
      )}

      {/* anotações do vendedor por cima da IA */}
      <div className="space-y-1.5">
        <p className="text-[10px] uppercase font-black tracking-widest text-slate-400">
          Anotações do vendedor (entram na próxima geração)
        </p>
        <Textarea rows={2} value={anotacoes} onChange={(e) => onAnotacoes(e.target.value)}
          placeholder="Ex.: o sócio é quem decide; ele reage mal a contrato longo — priorizar 6 meses."
          className="rounded-xl text-sm" />
      </div>
    </div>
  )
}

function Recomendacao({ ia, linhaPorId, onMontarProposta, montandoProposta, propostaJaCriada }: {
  ia: NonNullable<Diagnostico['ia']>
  linhaPorId: Map<string, LinhaServico>
  onMontarProposta: (linhaId: string) => void
  montandoProposta: boolean
  propostaJaCriada: boolean
}) {
  const linha = linhaPorId.get(ia.recomendacao.linhaId)
  const alternativa = ia.recomendacao.alternativaLinhaId
    ? linhaPorId.get(ia.recomendacao.alternativaLinhaId) : undefined
  return (
    <div className="rounded-[1.5rem] border border-primary/20 bg-primary/[0.04] p-5 md:p-6 space-y-3">
      <p className="text-[10px] uppercase font-black tracking-widest text-primary">Linha recomendada</p>
      <div className="flex items-baseline gap-3 flex-wrap">
        <p className="text-xl font-bold text-slate-900">{linha?.nome || ia.recomendacao.linhaId}</p>
        {linha && (
          <p className="text-sm text-slate-500">
            {brl(linha.base)}{linha.projeto ? ` · ${linha.duracaoTexto || 'projeto'}` : '/mês'}
          </p>
        )}
      </div>
      {linha?.promessa && <p className="text-xs text-slate-500 italic">“{linha.promessa}”</p>}
      <p className="text-sm text-slate-700 leading-relaxed">{ia.recomendacao.motivo}</p>
      {!!ia.recomendacao.escopo?.length && <Lista itens={ia.recomendacao.escopo} />}
      {alternativa && (
        <p className="text-xs text-slate-500 bg-white/70 rounded-xl px-3 py-2.5">
          <strong>Alternativa:</strong> {alternativa.nome} ({brl(alternativa.base)}{alternativa.projeto ? '' : '/mês'})
          — {ia.recomendacao.alternativaMotivo}
        </p>
      )}
      <div className="pt-1">
        <Button onClick={() => onMontarProposta(ia.recomendacao.linhaId)} disabled={montandoProposta}
          className="h-10 rounded-xl font-bold text-xs">
          {montandoProposta ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <Presentation className="w-4 h-4 mr-2" />}
          {propostaJaCriada ? 'Montar outra proposta no gerador' : 'Montar proposta no gerador'}
        </Button>
      </div>
    </div>
  )
}

function Secao({ icone, titulo, escura, children }: {
  icone: React.ReactNode; titulo: string; escura?: boolean; children: React.ReactNode
}) {
  return (
    <div className="space-y-2">
      <p className={cn(
        "text-[10px] uppercase font-black tracking-widest flex items-center gap-1.5",
        escura ? "text-slate-500" : "text-slate-400",
      )}>
        {icone} {titulo}
      </p>
      {children}
    </div>
  )
}

function Lista({ itens, escura }: { itens: string[]; escura?: boolean }) {
  return (
    <ul className="space-y-1.5">
      {itens.map((item, i) => (
        <li key={i} className={cn("text-sm flex items-start gap-2", escura ? "text-slate-300" : "text-slate-700")}>
          <span className={cn("mt-[7px] w-1.5 h-1.5 rounded-full shrink-0", escura ? "bg-slate-500" : "bg-primary/50")} />
          <span className="leading-relaxed">{item}</span>
        </li>
      ))}
    </ul>
  )
}

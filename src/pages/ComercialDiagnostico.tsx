import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import { Link, useNavigate, useParams } from "react-router-dom"
import { toast } from "sonner"
import {
  ArrowLeft, Loader2, Check, Stethoscope, TrendingUp, Sparkles, Presentation, NotebookPen,
  Maximize2, Minimize2, X, MonitorPlay, FileDown, FileSignature, Lock, Video,
} from "lucide-react"
import { AdminLayout } from "@/components/layout/AdminLayout"
import { Card, CardContent } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Campo } from "@/components/comercial/EditorCatalogo"
import { EditorNotas } from "@/components/comercial/EditorNotas"
import { ExportarProjecao } from "@/components/comercial/ExportarProjecao"
import { ProjecaoCrescimento } from "@/components/comercial/ProjecaoCrescimento"
import { DiagnosticoIASecao } from "@/components/comercial/DiagnosticoIA"
import { PropostasDoDiagnostico } from "@/components/comercial/PropostasDoDiagnostico"
import { ReuniaoDoDiagnostico, type CamposReunioesDiagnostico } from "@/components/comercial/ReuniaoDoDiagnostico"
import { BotaoRoteiro } from "@/components/comercial/RoteiroCloser"
import { useBonusComercial } from "@/components/comercial/EditorBonus"
import { useAccessProfile } from "@/hooks/useAccessProfile"
import { useAuth } from "@/hooks/useAuth"
import { agora, novoIdDoc, useColecao, useDocsComercial, useDocumento } from "@/lib/comercial/docs"
import {
  estadoPadraoAlavancas, financeiro, linhasParaProposta, mesclarComSeed, NIVEIS_DIAGNOSTICO,
  LINHAS_SEED, SERVICOS_SEED, type LinhaServico, type Servico,
} from "@/lib/comercial/comercial"
import {
  PROJECAO_VAZIA, STATUS_DIAGNOSTICO, avancarStatus, camposAlterados, semIndefinidos,
  type Diagnostico,
} from "@/lib/comercial/diagnostico"
import { notasDeCenarioLegado } from "@/lib/comercial/notas"
import { arquivoDasNotas, baixarArquivo, htmlDasNotas } from "@/lib/comercial/exportar"
import { cn } from "@/lib/utils"

/**
 * A ficha da reunião de diagnóstico — o bloco de notas estruturado que o
 * vendedor preenche AO VIVO, com salvamento automático. Daqui saem a
 * projeção, o diagnóstico com IA e a proposta pré-montada no gerador.
 *
 * Diferente do Hub (que mesclava as mudanças de outras pessoas em tempo
 * real), aqui o documento é lido UMA vez ao abrir; enquanto a ficha está
 * aberta, o estado local é a verdade e o autosave grava só o que mudou.
 */

/** Campos que a ficha edita — o diff do autosave olha só para eles. */
const CAMPOS_FICHA = [
  'restaurante', 'decisor', 'telefone', 'instagram', 'cidade', 'origem',
  'status', 'notas', 'nivel', 'projecao', 'ia', 'anotacoesVendedor', 'anotacoesQualificacao', 'propostaId',
  'cenarioMigrado', 'reunioesComerciais', 'reuniaoComercial',
] as const

const soCampos = (d: Diagnostico | null): Record<string, any> => {
  if (!d) return {}
  const r: Record<string, any> = {}
  for (const c of CAMPOS_FICHA) if (d[c] !== undefined) r[c] = d[c]
  return r
}

export default function ComercialDiagnostico() {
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
        <ConteudoDiagnostico />
      )}
    </AdminLayout>
  )
}

function ConteudoDiagnostico() {
  const { id = '' } = useParams<{ id: string }>()
  const { user } = useAuth()
  const navigate = useNavigate()
  const { salvar, atualizar } = useDocsComercial()

  const { data: docDiag, hasLoaded } = useDocumento<Diagnostico>('diagnosticos', id)

  // catálogo vigente (para a IA e a proposta)
  const { data: linhasDocs } = useColecao<LinhaServico>('linhas')
  const { bonus } = useBonusComercial()
  const linhas = useMemo(() => (
    linhasParaProposta(mesclarComSeed(LINHAS_SEED, linhasDocs), bonus).filter((l) => l.base > 0)
  ), [linhasDocs, bonus])

  const { data: servicosDocs } = useColecao<Servico>('servicos')
  const servicos = useMemo(() => mesclarComSeed(SERVICOS_SEED, servicosDocs), [servicosDocs])

  // ----- edição com autosave -----
  const [edit, setEdit] = useState<Diagnostico | null>(null)
  const [base, setBase] = useState<Diagnostico | null>(null)
  const [salvando, setSalvando] = useState(false)
  const [salvoEm, setSalvoEm] = useState<Date | null>(null)
  const [falhouSave, setFalhouSave] = useState(false)
  const [montandoProposta, setMontandoProposta] = useState(false)
  /** Modo apresentação: a ficha vira tela cheia focada numa seção só. */
  const [apresentando, setApresentando] = useState<'notas' | 'projecao' | null>(null)
  const [telaCheia, setTelaCheia] = useState(false)

  const editRef = useRef(edit); editRef.current = edit
  const baseRef = useRef(base); baseRef.current = base
  const atualizarRef = useRef(atualizar); atualizarRef.current = atualizar

  // Carrega UMA vez por ficha. Os refetches que as próprias gravações
  // disparam (invalidação do cache) não atropelam o que está sendo digitado.
  useEffect(() => {
    if (!docDiag) return
    if (baseRef.current?.id === docDiag.id) return
    setEdit(docDiag); setBase(docDiag)
  }, [docDiag])

  // Autosave: 900ms depois da última tecla, grava só o que mudou.
  useEffect(() => {
    if (!edit || !base || edit.id !== base.id) return
    const mudou = camposAlterados(soCampos(base), soCampos(edit))
    if (!Object.keys(mudou).length) return
    const timer = setTimeout(async () => {
      setSalvando(true)
      try {
        await atualizar('diagnosticos', edit.id, { ...semIndefinidos(mudou), atualizadoEm: agora() })
        // a base passa a ter o que foi gravado (e só isso: o que foi digitado
        // durante a gravação continua pendente para o próximo ciclo)
        setBase((b) => (b && b.id === edit.id ? { ...b, ...mudou } : b))
        setSalvoEm(new Date())
        setFalhouSave(false)
      } catch {
        setFalhouSave(true)
        toast.error("Erro ao salvar", { description: "A última alteração não foi gravada." })
      } finally {
        setSalvando(false)
      }
    }, 900)
    return () => clearTimeout(timer)
  }, [edit, base])   // eslint-disable-line react-hooks/exhaustive-deps

  // Flush no desmonte: navegar (Voltar, Ver proposta, montar proposta) não
  // pode descartar o diff que o debounce de 900ms ainda não gravou.
  useEffect(() => () => {
    const e = editRef.current
    const b = baseRef.current
    if (!e || !b || e.id !== b.id) return
    const pendente = camposAlterados(soCampos(b), soCampos(e))
    if (!Object.keys(pendente).length) return
    atualizarRef.current('diagnosticos', e.id, { ...semIndefinidos(pendente), atualizadoEm: agora() })
      .catch(() => toast.error("Erro ao salvar", { description: "A última alteração do diagnóstico não foi gravada." }))
  }, [])

  // Migração da ficha v1: doc antigo com cenário estruturado e sem notas —
  // o texto inicial das notas nasce do que já foi anotado, UMA vez só. A
  // marca `cenarioMigrado` persiste no doc: apagar as notas depois não pode
  // ressuscitar o texto antigo na próxima abertura.
  const migrouRef = useRef<string | null>(null)
  useEffect(() => {
    if (!edit || migrouRef.current === edit.id) return
    migrouRef.current = edit.id
    if (edit.notas !== undefined || edit.cenarioMigrado || !edit.cenario) return
    const c = edit.cenario
    const notas = notasDeCenarioLegado(edit)
    const jaTemEntradas = edit.projecao && Object.values(edit.projecao.entradas || {}).some((v) => v != null)
    const patch: Partial<Diagnostico> = { cenarioMigrado: true }
    if (notas) patch.notas = notas
    if (!jaTemEntradas && (c.faturamentoAtual != null || c.ticketMedio != null || c.faturamentoDesejado != null)) {
      patch.projecao = {
        ...(edit.projecao || PROJECAO_VAZIA),
        entradas: {
          faturamentoAtual: c.faturamentoAtual ?? null,
          faturamentoMeta: c.faturamentoDesejado ?? null,
          ticketMedio: c.ticketMedio ?? null,
          recorrencia: null,
        },
      }
    }
    setEdit((prev) => (prev ? { ...prev, ...patch } : prev))
  }, [edit])

  // Tela cheia de verdade (F11 do navegador) — o estado segue o evento, não
  // o clique: sair pelo Esc do navegador também atualiza o botão.
  useEffect(() => {
    const aoMudar = () => setTelaCheia(!!document.fullscreenElement)
    document.addEventListener('fullscreenchange', aoMudar)
    return () => document.removeEventListener('fullscreenchange', aoMudar)
  }, [])

  // Esc sai da apresentação — mas só depois de sair da tela cheia (o primeiro
  // Esc é consumido pelo navegador).
  useEffect(() => {
    if (!apresentando) return
    const aoTeclar = (ev: KeyboardEvent) => {
      if (ev.key === 'Escape' && !document.fullscreenElement) setApresentando(null)
    }
    window.addEventListener('keydown', aoTeclar)
    return () => window.removeEventListener('keydown', aoTeclar)
  }, [apresentando])

  // Handlers estáveis: EditorNotas e ProjecaoCrescimento são memoizados e a
  // ficha re-renderiza a cada tecla — sem useCallback o memo seria inútil.
  // (Antes dos returns antecipados: hooks têm ordem fixa.)
  const onNotas = useCallback((html: string) => (
    setEdit((prev) => (prev ? { ...prev, notas: html } : prev))
  ), [])
  const onMudarProjecao = useCallback((p: NonNullable<Diagnostico['projecao']>) => (
    setEdit((prev) => (prev ? { ...prev, projecao: p } : prev))
  ), [])
  /** Muda um campo simples da ficha (sempre na forma funcional). */
  const mudar = useCallback((patch: Partial<Diagnostico>) => (
    setEdit((prev) => (prev ? { ...prev, ...patch } : prev))
  ), [])
  /** Reuniões vinculadas: entram pelo autosave como o resto da ficha. O
   *  `reuniaoComercial` null (nenhuma) é gravado como null de propósito. */
  const onReunioes = useCallback((campos: CamposReunioesDiagnostico) => (
    setEdit((prev) => (prev ? { ...prev, ...(campos as unknown as Partial<Diagnostico>) } : prev))
  ), [])

  if (!hasLoaded || (docDiag && !edit)) {
    return (
      <div className="min-h-[60vh] flex items-center justify-center">
        <Loader2 className="w-8 h-8 animate-spin text-primary" />
      </div>
    )
  }

  if (!edit) {
    return (
      <div className="min-h-[60vh] flex items-center justify-center px-6 text-center">
        <div>
          <p className="font-bold text-slate-700">Diagnóstico não encontrado</p>
          <Link to="/admin/comercial" className="text-xs text-primary font-bold mt-2 inline-block">
            Voltar ao Comercial
          </Link>
        </div>
      </div>
    )
  }

  const montarProposta = async (linhaId: string) => {
    if (!user) return
    const linha = linhas.find((l) => l.id === linhaId)
    if (!linha) {
      toast.error("Linha não encontrada", { description: "Confira o catálogo de linhas." })
      return
    }
    setMontandoProposta(true)
    try {
      const atual = editRef.current || edit
      const alavancas = estadoPadraoAlavancas(linha)
      const meses = linha.meses?.[0] || (linha.projeto ? 1.5 : 6)
      const fin = financeiro(linha, alavancas, meses, servicos)
      const propostaId = novoIdDoc()
      await salvar('propostas', propostaId, {
        id: propostaId,
        decisor: atual.decisor || '', restaurante: atual.restaurante || '',
        nivel: atual.nivel || '',
        linhaId: linha.id, meses, alavancas,
        exibirBoleto: false,
        destaquePreco: 'total', exibirPix: false,
        observacoes: '',
        status: 'rascunho',
        linhaSnapshot: semIndefinidos(linha),
        servicosSnapshot: semIndefinidos(servicos),
        precoMes: fin.precoMes, tcv: fin.tcv,
        diagnosticoId: atual.id,
        criadoPor: user.id,
        criadoEm: agora(), atualizadoEm: agora(),
      })
      // O diagnóstico vai junto, já com o diff que o autosave de 900ms ainda
      // não gravou (vamos navegar já).
      const pendente = camposAlterados(soCampos(baseRef.current), soCampos(atual))
      // upsell num deal fechado não rebaixa o funil
      const status = avancarStatus(atual.status, 'proposta')
      await atualizar('diagnosticos', atual.id, {
        ...semIndefinidos(pendente), propostaId, status, atualizadoEm: agora(),
      })
      // o flush do desmonte não pode regravar (nem reverter) o que já foi
      const gravado = { ...atual, propostaId, status }
      const comNovos = (e: Diagnostico | null) => (e ? { ...e, propostaId, status } : e)
      editRef.current = comNovos(editRef.current)
      baseRef.current = gravado
      setEdit(comNovos)
      setBase(gravado)
      navigate(`/admin/comercial?proposta=${propostaId}`)
    } catch {
      toast.error("Erro ao montar a proposta")
      setMontandoProposta(false)
    }
  }

  const alternarTelaCheia = () => {
    if (document.fullscreenElement) document.exitFullscreen().catch(() => {})
    else document.documentElement.requestFullscreen().catch(() => {})
  }
  const sairApresentacao = () => {
    if (document.fullscreenElement) document.exitFullscreen().catch(() => {})
    setApresentando(null)
  }

  // ---- modo apresentação: uma seção só, em tela cheia, para mostrar ao
  // cliente. A ficha normal não renderiza junto — duas instâncias do editor
  // brigariam pelo cursor.
  if (apresentando) {
    return (
      <div className="fixed inset-0 z-50 bg-white overflow-auto">
        <div className="sticky top-0 z-10 bg-white/95 backdrop-blur border-b border-slate-100 px-4 md:px-8 h-16 flex items-center gap-3">
          <p className="font-bold text-slate-800 truncate min-w-0 max-w-[24ch] hidden md:block">
            {edit.restaurante || 'Diagnóstico'}
          </p>
          <div className="flex rounded-xl border border-slate-200 bg-slate-50 p-1">
            {([['notas', 'Notas'], ['projecao', 'Projeção']] as const).map(([id_, rotulo]) => (
              <button key={id_} type="button" onClick={() => setApresentando(id_)}
                className={cn(
                  "px-4 py-1.5 rounded-lg text-xs font-bold transition-colors",
                  apresentando === id_ ? "bg-white shadow-sm text-primary" : "text-slate-400 hover:text-slate-600",
                )}>
                {rotulo}
              </button>
            ))}
          </div>
          <div className="ml-auto flex items-center gap-1.5">
            <p className="text-[11px] text-slate-400 flex items-center gap-1.5 mr-1">
              {salvando ? <><Loader2 className="w-3.5 h-3.5 animate-spin" /> Salvando…</>
                : salvoEm ? <><Check className="w-3.5 h-3.5 text-emerald-500" /> Salvo</> : null}
            </p>
            {apresentando === 'projecao' && (
              <ExportarProjecao restaurante={edit.restaurante} decisor={edit.decisor} projecao={edit.projecao} />
            )}
            <button type="button" onClick={alternarTelaCheia}
              title={telaCheia ? "Sair da tela cheia" : "Tela cheia"}
              className="w-9 h-9 rounded-xl flex items-center justify-center text-slate-400 hover:text-slate-600 hover:bg-slate-50">
              {telaCheia ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
            </button>
            <button type="button" onClick={sairApresentacao} title="Sair da apresentação (Esc)"
              className="h-9 px-3 rounded-xl inline-flex items-center text-xs font-bold text-slate-500 hover:bg-slate-50">
              <X className="w-4 h-4 mr-1.5" /> Sair
            </button>
          </div>
        </div>

        <div className="max-w-6xl mx-auto px-4 md:px-8 py-6 md:py-10">
          {apresentando === 'notas' ? (
            <EditorNotas grande value={edit.notas || ''} onChange={onNotas}
              placeholder="Anote aqui — o cliente está vendo esta tela." />
          ) : (
            <ProjecaoCrescimento projecao={edit.projecao} onMudar={onMudarProjecao}
              linhas={linhas} servicos={servicos} apresentando />
          )}
        </div>
      </div>
    )
  }

  return (
    <div className="p-4 md:p-8 space-y-6 max-w-[1600px]">
      {/* cabeçalho */}
      <div className="flex items-start justify-between gap-4 flex-wrap">
        <div className="min-w-0">
          <Link to="/admin/comercial"
            className="text-[11px] font-bold text-slate-400 hover:text-primary inline-flex items-center gap-1 mb-2">
            <ArrowLeft className="w-3.5 h-3.5" /> Comercial
          </Link>
          <h1 className="text-3xl font-bold text-slate-900 flex items-center gap-3">
            <Stethoscope className="w-7 h-7 text-primary shrink-0" />
            {edit.restaurante || 'Diagnóstico sem nome'}
          </h1>
          <p className="text-muted-foreground text-sm">
            A reunião de diagnóstico — anote ao vivo, tudo salva sozinho.
          </p>
        </div>
        <div className="flex items-center gap-3 flex-wrap">
          <p className={cn(
            "text-[11px] flex items-center gap-1.5",
            falhouSave && !salvando ? "text-red-600 font-bold" : "text-slate-400",
          )}>
            {salvando
              ? <><Loader2 className="w-3.5 h-3.5 animate-spin" /> Salvando…</>
              : falhouSave ? <>Não salvo — edite de novo para tentar outra vez</>
              : salvoEm ? <><Check className="w-3.5 h-3.5 text-emerald-500" /> Salvo</> : null}
          </p>
          <BotaoRoteiro chave={edit.id} fase={edit.propostaId ? 'proposta' : 'diagnostico'} rotulo="Roteiro" />
          <button type="button" onClick={() => setApresentando('notas')}
            title="Modo apresentação — foco numa seção só, para mostrar ao cliente"
            className="h-10 px-4 rounded-xl inline-flex items-center text-xs font-bold text-primary hover:bg-primary/5 transition-colors">
            <MonitorPlay className="w-4 h-4 mr-1.5" /> Apresentar
          </button>
          <Select value={edit.status} onValueChange={(v) => mudar({ status: v as Diagnostico['status'] })}>
            <SelectTrigger className={cn(
              "rounded-xl h-10 w-44 text-xs font-bold",
              edit.status === 'fechado' && "border-emerald-200 text-emerald-600",
              edit.status === 'perdido' && "border-slate-200 text-slate-400",
            )}><SelectValue /></SelectTrigger>
            <SelectContent>
              {STATUS_DIAGNOSTICO.map((s) => (
                <SelectItem key={s.id} value={s.id} className="text-xs">{s.rotulo}</SelectItem>
              ))}
            </SelectContent>
          </Select>
          {edit.propostaId && (
            <Link to={`/admin/comercial?proposta=${edit.propostaId}`}
              className="h-10 px-4 rounded-xl font-bold text-xs inline-flex items-center text-primary hover:bg-primary/5">
              <Presentation className="w-4 h-4 mr-1.5" /> Ver proposta
            </Link>
          )}
        </div>
      </div>

      {/* identificação */}
      <Card className="border-none shadow-xl shadow-slate-200/40 bg-white rounded-[2rem]">
        <CardContent className="p-6 md:p-8 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            <Campo rotulo="Restaurante">
              <Input value={edit.restaurante || ''} autoFocus={!edit.restaurante}
                placeholder="Nome do restaurante" className="rounded-xl h-10"
                onChange={(e) => mudar({ restaurante: e.target.value })} />
            </Campo>
            <Campo rotulo="Decisor">
              <Input value={edit.decisor || ''} placeholder="Quem decide"
                className="rounded-xl h-10"
                onChange={(e) => mudar({ decisor: e.target.value })} />
            </Campo>
            <Campo rotulo="Telefone / WhatsApp">
              <Input value={edit.telefone || ''} placeholder="(00) 00000-0000"
                className="rounded-xl h-10"
                onChange={(e) => mudar({ telefone: e.target.value })} />
            </Campo>
            <Campo rotulo="Instagram">
              <Input value={edit.instagram || ''} placeholder="@restaurante"
                className="rounded-xl h-10"
                onChange={(e) => mudar({ instagram: e.target.value })} />
            </Campo>
            <Campo rotulo="Cidade">
              <Input value={edit.cidade || ''} placeholder="Cidade / bairro"
                className="rounded-xl h-10"
                onChange={(e) => mudar({ cidade: e.target.value })} />
            </Campo>
            <Campo rotulo="Como chegou">
              <Input value={edit.origem || ''} placeholder="Indicação, tráfego, social…"
                className="rounded-xl h-10"
                onChange={(e) => mudar({ origem: e.target.value })} />
            </Campo>
            <Campo rotulo="Nível diagnosticado (a IA sugere; você confirma)">
              <Select value={edit.nivel || undefined} onValueChange={(v) => mudar({ nivel: v })}>
                <SelectTrigger className="rounded-xl h-10 text-xs"><SelectValue placeholder="—" /></SelectTrigger>
                <SelectContent>
                  {NIVEIS_DIAGNOSTICO.map((n) => <SelectItem key={n} value={n} className="text-xs">{n}</SelectItem>)}
                </SelectContent>
              </Select>
            </Campo>
            <div className="sm:col-span-2 lg:col-span-3">
              <Campo rotulo="Anotações da qualificação (quem qualificou o lead)">
                <Textarea rows={2} value={edit.anotacoesQualificacao || ''} className="rounded-xl text-sm"
                  placeholder="O que apareceu na qualificação: momento do restaurante, quem decide, o que já tentou. Vai para a ficha do cliente."
                  onChange={(e) => mudar({ anotacoesQualificacao: e.target.value })} />
              </Campo>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* as propostas feitas a partir deste diagnóstico */}
      <Card className="border-none shadow-xl shadow-slate-200/40 bg-white rounded-[2rem]">
        <CardContent className="p-6 md:p-8 space-y-4">
          <Titulo icone={<FileSignature className="w-4 h-4 text-primary" />}>Propostas deste diagnóstico</Titulo>
          <PropostasDoDiagnostico diagnosticoId={edit.id} linhas={linhas} onNova={montarProposta} montando={montandoProposta} />
        </CardContent>
      </Card>

      {/* notas da reunião — o Google Docs da ficha */}
      <Card className="border-none shadow-xl shadow-slate-200/40 bg-white rounded-[2rem]">
        <CardContent className="p-6 md:p-8 space-y-4">
          <div className="flex items-start justify-between gap-3 flex-wrap">
            <Titulo icone={<NotebookPen className="w-4 h-4 text-primary" />}>Notas da reunião</Titulo>
            <div className="flex items-center gap-3 flex-wrap">
              <p className="text-[11px] text-slate-400">
                Escreva livre — e marque as <span className="text-red-600 font-bold">dores em vermelho</span>:
                elas viram o centro do diagnóstico da IA.
              </p>
              <button type="button" disabled={!edit.notas}
                title={edit.notas ? 'Baixa as notas em Word, com o nome do cliente' : 'Ainda não há notas'}
                onClick={() => {
                  baixarArquivo(htmlDasNotas({ restaurante: edit.restaurante, decisor: edit.decisor, notas: edit.notas }),
                    arquivoDasNotas(edit.restaurante, edit.decisor), 'application/msword')
                  toast.success("Notas baixadas", { description: arquivoDasNotas(edit.restaurante, edit.decisor) })
                }}
                className="h-9 px-3 rounded-xl inline-flex items-center text-xs font-bold text-slate-500 hover:text-primary hover:bg-primary/5 shrink-0 disabled:opacity-40 disabled:pointer-events-none">
                <FileDown className="w-3.5 h-3.5 mr-1.5" /> Exportar notas
              </button>
              <button type="button" onClick={() => setApresentando('notas')}
                className="h-9 px-3 rounded-xl inline-flex items-center text-xs font-bold text-slate-500 hover:text-primary hover:bg-primary/5 shrink-0">
                <MonitorPlay className="w-3.5 h-3.5 mr-1.5" /> Apresentar
              </button>
            </div>
          </div>
          <EditorNotas
            value={edit.notas || ''}
            onChange={onNotas}
            placeholder={"Anote o cenário como numa conversa: faturamento, canais, equipe, o que trava…\nSelecione um trecho e toque na chama para destacar a dor em vermelho."}
          />
        </CardContent>
      </Card>

      {/* as reuniões do lead (resumo SPIN das reuniões vinculadas) */}
      <Card className="border-none shadow-xl shadow-slate-200/40 bg-white rounded-[2rem]">
        <CardContent className="p-6 md:p-8 space-y-4">
          <Titulo icone={<Video className="w-4 h-4 text-primary" />}>Reunião do lead</Titulo>
          <ReuniaoDoDiagnostico diag={edit} onMudar={onReunioes} />
        </CardContent>
      </Card>

      {/* projeção */}
      <Card className="border-none shadow-xl shadow-slate-200/40 bg-white rounded-[2rem]">
        <CardContent className="p-6 md:p-8 space-y-5">
          <div className="flex items-center justify-between gap-3 flex-wrap">
            <Titulo icone={<TrendingUp className="w-4 h-4 text-primary" />}>Projeção de crescimento</Titulo>
            <div className="flex items-center gap-2">
              <ExportarProjecao restaurante={edit.restaurante} decisor={edit.decisor} projecao={edit.projecao} />
              <button type="button" onClick={() => setApresentando('projecao')}
                className="h-9 px-3 rounded-xl inline-flex items-center text-xs font-bold text-slate-500 hover:text-primary hover:bg-primary/5">
                <MonitorPlay className="w-3.5 h-3.5 mr-1.5" /> Apresentar
              </button>
            </div>
          </div>
          <ProjecaoCrescimento projecao={edit.projecao} onMudar={onMudarProjecao}
            linhas={linhas} servicos={servicos} />
        </CardContent>
      </Card>

      {/* IA */}
      <Card className="border-none shadow-xl shadow-slate-200/40 bg-white rounded-[2rem]">
        <CardContent className="p-6 md:p-8 space-y-5">
          <Titulo icone={<Sparkles className="w-4 h-4 text-primary" />}>Diagnóstico com IA</Titulo>
          {/* onAnotacoes/onGravar usam setEdit FUNCIONAL: a geração leva ~1min
              e o closure do clique fica velho — a forma não-funcional
              reverteria o que foi digitado durante a espera. */}
          <DiagnosticoIASecao
            diag={edit}
            linhas={linhas}
            servicos={servicos}
            anotacoes={edit.anotacoesVendedor || ''}
            onAnotacoes={(v) => mudar({ anotacoesVendedor: v })}
            onGravar={(ia, nivelRotulo) => setEdit((prev) => (prev ? {
              ...prev, ia,
              // só preenche o nível se a equipe ainda não escolheu um
              nivel: prev.nivel || nivelRotulo,
              status: avancarStatus(prev.status, 'direcionamento'),
            } : prev))}
            onMontarProposta={montarProposta}
            montandoProposta={montandoProposta}
          />
        </CardContent>
      </Card>
    </div>
  )
}

function Titulo({ children, icone }: { children: React.ReactNode; icone?: React.ReactNode }) {
  return (
    <h2 className="text-lg font-bold text-slate-900 flex items-center gap-2">
      {icone} {children}
    </h2>
  )
}

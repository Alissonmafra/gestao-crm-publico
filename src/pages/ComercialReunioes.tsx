import { useMemo, useState } from "react"
import { Link, useSearchParams } from "react-router-dom"
import { toast } from "sonner"
import {
  Video, Loader2, RefreshCw, Search, ArrowLeft, EyeOff, Eye, ChevronDown, AlertTriangle, Users, Users2, Sparkles,
  ClipboardPaste, Lock, Settings2, Pencil, Check, X,
} from "lucide-react"
import { AdminLayout } from "@/components/layout/AdminLayout"
import { Card, CardContent } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { SpinResumo, SeloTemperatura } from "@/components/comercial/SpinResumo"
import { BuscarReunioesNoMeet, ColarReuniaoComercial, useAguardarReuniao } from "@/components/comercial/BuscarReunioesMeet"
import { ConfigReunioesDialog } from "@/components/comercial/ConfigReunioesDialog"
import { useAccessProfile } from "@/hooks/useAccessProfile"
import { useAuth } from "@/hooks/useAuth"
import {
  pedirReunioes, useMarcarReuniao, useRecarregarReunioes, useReunioesComerciais, useTranscricaoReuniao,
} from "@/hooks/useCommercialMeetings"
import { ROTULO_STATUS, ROTULO_TIPO, SUBTIPO_INTERNO, type ReuniaoComercial } from "@/lib/comercial/reunioes"
import { cn } from "@/lib/utils"

const quando = (iso?: string) => {
  if (!iso) return ''
  const d = new Date(iso)
  return isNaN(d.getTime()) ? '' : d.toLocaleString('pt-BR', { weekday: 'short', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })
}

/**
 * Reuniões comerciais (Fase 4 do Comercial, veio do Agência Hub): toda reunião
 * de venda transcrita pelo Meet vira um resumo SPIN, de hora em hora, na
 * edge function commercial-meetings. O diagnóstico puxa daqui.
 */
export default function ComercialReunioes() {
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
        <ReunioesComerciais />
      )}
    </AdminLayout>
  )
}

function ReunioesComerciais() {
  const [params, setParams] = useSearchParams()
  const { isCommercialManager } = useAccessProfile()
  const { data: reunioes, isLoading } = useReunioesComerciais(150)
  const recarregar = useRecarregarReunioes()

  const [busca, setBusca] = useState('')
  const [verIgnoradas, setVerIgnoradas] = useState(false)
  const [sincronizando, setSincronizando] = useState(false)
  const [buscandoOutras, setBuscandoOutras] = useState(false)
  const [colando, setColando] = useState(false)
  const [configurando, setConfigurando] = useState(false)

  const lista = useMemo(() => {
    const t = busca.trim().toLowerCase()
    return (reunioes || [])
      .filter((r) => verIgnoradas || !r.ignorada)
      .filter((r) => !t || `${r.titulo} ${r.lead?.restaurante || ''} ${r.lead?.nome || ''}`.toLowerCase().includes(t))
  }, [reunioes, busca, verIgnoradas])

  const selecionadoId = params.get('id') || lista[0]?.id || null
  const selecionada = (reunioes || []).find((r) => r.id === selecionadoId) || null
  const selecionar = (id: string) => setParams({ id }, { replace: true })

  const sincronizar = async () => {
    setSincronizando(true)
    try {
      const r = await pedirReunioes<{ vistas: number; aResumir: number }>({ acao: 'sincronizar' })
      toast.success("Sincronizado", {
        description: `${r.vistas || 0} reunião(ões) comercial(is) nos últimos 3 dias · ${r.aResumir || 0} sendo resumida(s) agora.`,
      })
      await recarregar()
    } catch (e) {
      toast.error("Não deu para sincronizar", { description: e instanceof Error ? e.message : undefined })
    } finally { setSincronizando(false) }
  }

  return (
    <div className="p-4 md:p-8 space-y-6 max-w-[1500px]">
      <div className="flex items-start justify-between gap-4 flex-wrap">
        <div>
          <Link to="/admin/comercial" className="text-[11px] font-bold text-slate-400 hover:text-primary inline-flex items-center gap-1 mb-2">
            <ArrowLeft className="w-3.5 h-3.5" /> Comercial
          </Link>
          <h1 className="text-3xl font-bold text-slate-900 flex items-center gap-3">
            <Video className="w-7 h-7 text-primary" /> Reuniões comerciais
          </h1>
          <p className="text-muted-foreground text-sm max-w-2xl">
            Toda reunião de venda transcrita pelo Meet vira um resumo SPIN sozinha, de hora em hora. O diagnóstico puxa daqui.
          </p>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          {isCommercialManager && (
            <Button variant="ghost" className="h-10 rounded-xl text-xs font-bold text-slate-500" onClick={() => setConfigurando(true)}>
              <Settings2 className="w-4 h-4 mr-2" /> Configurar
            </Button>
          )}
          <Button variant="outline" className="h-10 rounded-xl text-xs font-bold" onClick={() => setBuscandoOutras(true)}>
            <Search className="w-4 h-4 mr-2" /> Faltou alguma?
          </Button>
          <Button variant="outline" className="h-10 rounded-xl text-xs font-bold" onClick={() => setColando(true)}>
            <ClipboardPaste className="w-4 h-4 mr-2" /> Colar transcrição
          </Button>
          <Button className="h-10 rounded-xl text-xs font-bold" onClick={sincronizar} disabled={sincronizando}>
            {sincronizando ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <RefreshCw className="w-4 h-4 mr-2" />}
            {sincronizando ? 'Lendo o Meet…' : 'Sincronizar agora'}
          </Button>
        </div>
      </div>

      <div className="grid lg:grid-cols-[380px_minmax(0,1fr)] gap-6 items-start">
        {/* ---------- lista ---------- */}
        <Card className="border-none shadow-sm bg-white rounded-3xl lg:sticky lg:top-4">
          <CardContent className="p-4 space-y-3">
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
              <Input value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Lead ou restaurante…" className="pl-9 h-10 rounded-xl" aria-label="Buscar reunião" />
            </div>
            {isLoading && !reunioes ? (
              <div className="py-12 flex justify-center"><Loader2 className="w-6 h-6 animate-spin text-primary" /></div>
            ) : !lista.length ? (
              <p className="text-xs text-slate-400 text-center py-10 px-4">
                {(reunioes || []).length ? 'Nada com esse filtro.' : 'Nenhuma reunião comercial ainda. Use "Sincronizar agora" para ler as dos últimos 3 dias, ou "Colar transcrição".'}
              </p>
            ) : (
              <div className="space-y-1 max-h-[70vh] overflow-y-auto pr-1">
                {lista.map((r) => (
                  <button key={r.id} type="button" onClick={() => selecionar(r.id)}
                    className={cn("w-full text-left rounded-xl border px-3 py-2.5 transition-colors",
                      r.id === selecionadoId ? "border-primary bg-primary/5" : "border-transparent hover:bg-slate-50",
                      r.ignorada && "opacity-50")}>
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-[10px] font-bold text-slate-400 tabular-nums">{quando(r.inicio)}</p>
                      {r.status === 'processada'
                        ? <SeloTemperatura t={r.temperatura} />
                        : (
                          <span className="text-[9px] font-black uppercase text-slate-400 inline-flex items-center gap-1">
                            {r.status === 'processando' && <Loader2 className="w-2.5 h-2.5 animate-spin" />}
                            {ROTULO_STATUS[r.status] || r.status}
                          </span>
                        )}
                    </div>
                    <p className="text-xs font-bold text-slate-800 truncate mt-0.5">{r.titulo}</p>
                    {(r.lead?.restaurante || r.tipo) && (
                      <p className="text-[11px] text-slate-400 truncate">
                        {[r.tipo && ROTULO_TIPO[r.tipo], r.lead?.restaurante].filter(Boolean).join(' · ')}
                      </p>
                    )}
                  </button>
                ))}
              </div>
            )}
            <button type="button" onClick={() => setVerIgnoradas((v) => !v)} className="text-[11px] font-bold text-slate-400 hover:text-slate-600">
              {verIgnoradas ? 'Esconder as marcadas como não comerciais' : 'Mostrar as marcadas como não comerciais'}
            </button>
          </CardContent>
        </Card>

        {/* ---------- detalhe ---------- */}
        {selecionada ? <Detalhe key={selecionada.id} r={selecionada} /> : (
          <Card className="border-none shadow-sm bg-white rounded-3xl">
            <CardContent className="py-20 text-center text-sm text-slate-400">
              {params.get('id') && reunioes ? 'Essa reunião não está entre as 150 mais recentes.' : 'Escolha uma reunião.'}
            </CardContent>
          </Card>
        )}
      </div>

      <BuscarReunioesNoMeet aberto={buscandoOutras} onFechar={() => setBuscandoOutras(false)} onProcessada={(id) => { setBuscandoOutras(false); selecionar(id) }} />
      <ColarReuniaoComercial aberto={colando} onFechar={() => setColando(false)} onPronta={(id) => selecionar(id)} />
      {isCommercialManager && <ConfigReunioesDialog aberto={configurando} onFechar={() => setConfigurando(false)} />}
    </div>
  )
}

function Detalhe({ r }: { r: ReuniaoComercial }) {
  const { user } = useAuth()
  const marcar = useMarcarReuniao()
  const [verTexto, setVerTexto] = useState(false)
  const [pedindo, setPedindo] = useState(false)
  const [editandoTitulo, setEditandoTitulo] = useState(false)
  const [tituloEmEdicao, setTituloEmEdicao] = useState(r.titulo)
  const [salvandoTitulo, setSalvandoTitulo] = useState(false)
  const { data: transcricao, isLoading: carregandoTexto } = useTranscricaoReuniao(r.id, verTexto)
  const { aguardando, aguardar } = useAguardarReuniao((_id, ok, msg) => {
    if (ok) toast.success("Resumo refeito")
    else toast.error("Não deu para resumir", { description: msg })
  })
  const resumindo = pedindo || !!aguardando || r.status === 'processando'

  const reprocessar = async () => {
    if (!r.registros?.length) return
    setPedindo(true)
    try {
      const minha = user?.email?.toLowerCase()
      const res = await pedirReunioes<{ id: string }>({
        acao: 'processar', registros: r.registros, titulo: r.titulo, inicio: r.inicio,
        ...(r.conta && r.conta !== minha ? { conta: r.conta } : {}),
      })
      aguardar(res.id)
    } catch (e) {
      toast.error("Não deu para pedir", { description: e instanceof Error ? e.message : undefined })
    } finally { setPedindo(false) }
  }
  /** A IA dá o tipo; a equipe corrige (R1, R2, retorno). */
  const corrigirTipo = async (tipo: NonNullable<ReuniaoComercial['tipo']>) => {
    if (tipo === r.tipo) return
    try {
      await marcar(r.id, { tipo, tipoManual: true, tipoCorrigidoPor: (user?.user_metadata?.full_name || user?.email || 'equipe').slice(0, 120) })
      toast.success("Tipo corrigido")
    } catch { toast.error("Não deu para corrigir o tipo") }
  }
  const salvarTitulo = async () => {
    const novo = tituloEmEdicao.trim()
    if (!novo || novo === r.titulo) { setEditandoTitulo(false); setTituloEmEdicao(r.titulo); return }
    setSalvandoTitulo(true)
    try {
      await marcar(r.id, { titulo: novo, tituloManual: true, tituloCorrigidoPor: (user?.user_metadata?.full_name || user?.email || 'equipe').slice(0, 120) })
      setEditandoTitulo(false)
      toast.success("Título alterado")
    } catch (e) {
      toast.error("Não deu para renomear", { description: e instanceof Error ? e.message : undefined })
    } finally { setSalvandoTitulo(false) }
  }
  const alternarIgnorada = async () => {
    try {
      await marcar(r.id, { ignorada: !r.ignorada, ignoradaManual: true })
      if (r.ignorada) toast.success("Voltou para a lista")
      else toast.success("Marcada como não comercial", { description: "Some da lista e a rodada automática não mexe mais nela." })
    } catch { toast.error("Erro ao atualizar") }
  }
  const marcarAlinhamentoEquipe = async () => {
    try {
      await marcar(r.id, { subTipoCliente: SUBTIPO_INTERNO, subTipoClienteManual: true, ignorada: true, ignoradaManual: true })
      toast.success("Marcada como alinhamento da equipe", { description: "Sai daqui e aparece em Reuniões." })
    } catch { toast.error("Erro ao atualizar") }
  }

  return (
    <Card className="border-none shadow-xl shadow-slate-200/40 bg-white rounded-[2rem]">
      <CardContent className="p-6 md:p-8 space-y-6">
        <div className="flex items-start justify-between gap-4 flex-wrap">
          <div className="min-w-0">
            <p className="text-[11px] font-bold text-slate-400 flex flex-wrap items-center gap-1.5">
              {quando(r.inicio)}{r.origem === 'manual' ? ' · adicionada à mão' : r.origem === 'colada' ? ' · transcrição colada' : ''}
              {r.status === 'processada' && (
                <select value={r.tipo || 'outra'} onChange={(e) => corrigirTipo(e.target.value as NonNullable<ReuniaoComercial['tipo']>)}
                  aria-label="Tipo da reunião" className="rounded-md border border-slate-200 bg-white px-1.5 py-0.5 text-[11px] font-bold text-slate-600">
                  <option value="diagnostico">R1 · diagnóstico</option>
                  <option value="proposta">R2 · proposta</option>
                  <option value="retorno">Retorno ou negociação</option>
                  <option value="outra">Outra</option>
                </select>
              )}
              {r.tipoManual && <span className="text-[10px] text-slate-400">(corrigido à mão)</span>}
            </p>
            {editandoTitulo ? (
              <div className="flex items-center gap-1.5 mt-0.5">
                <Input
                  autoFocus
                  value={tituloEmEdicao}
                  onChange={(e) => setTituloEmEdicao(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') salvarTitulo()
                    if (e.key === 'Escape') { setEditandoTitulo(false); setTituloEmEdicao(r.titulo) }
                  }}
                  maxLength={200}
                  disabled={salvandoTitulo}
                  className="h-9 text-xl font-bold text-slate-900 px-2 py-0 max-w-sm"
                />
                <Button size="icon" variant="ghost" className="h-8 w-8 rounded-lg shrink-0" onClick={salvarTitulo} disabled={salvandoTitulo} aria-label="Salvar título">
                  {salvandoTitulo ? <Loader2 className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />}
                </Button>
                <Button size="icon" variant="ghost" className="h-8 w-8 rounded-lg shrink-0" onClick={() => { setEditandoTitulo(false); setTituloEmEdicao(r.titulo) }} disabled={salvandoTitulo} aria-label="Cancelar">
                  <X className="w-4 h-4" />
                </Button>
              </div>
            ) : (
              <h2 className="text-xl font-bold text-slate-900 mt-0.5 flex items-center gap-1.5 group">
                {r.titulo}
                <button
                  type="button"
                  onClick={() => { setTituloEmEdicao(r.titulo); setEditandoTitulo(true) }}
                  className="opacity-0 group-hover:opacity-100 transition-opacity text-slate-400 hover:text-slate-600"
                  aria-label="Renomear reunião"
                >
                  <Pencil className="w-3.5 h-3.5" />
                </button>
                {r.tituloManual && <span className="text-[10px] font-normal text-slate-400">(renomeada)</span>}
              </h2>
            )}
            {(r.lead?.nome || r.lead?.restaurante) && (
              <p className="text-sm text-slate-500 mt-0.5">
                {[r.lead?.nome, r.lead?.restaurante, r.lead?.cidade].filter(Boolean).join(' · ')}
              </p>
            )}
            {!!r.participantes?.length && (
              <p className="text-[11px] text-slate-400 mt-1 flex items-center gap-1.5">
                <Users className="w-3 h-3" /> {r.participantes.join(', ')}{r.falas ? ` · ${r.falas} falas` : ''}{r.partes && r.partes > 1 ? ` em ${r.partes} partes` : ''}
              </p>
            )}
          </div>
          <div className="flex items-center gap-1.5">
            {!(r.ignorada && r.subTipoCliente === SUBTIPO_INTERNO) && (
              <Button variant="ghost" size="sm" className="h-9 rounded-xl text-xs font-bold text-slate-500" onClick={marcarAlinhamentoEquipe}>
                <Users2 className="w-3.5 h-3.5 mr-1.5" /> Alinhamento da equipe
              </Button>
            )}
            <Button variant="ghost" size="sm" className="h-9 rounded-xl text-xs font-bold text-slate-500" onClick={alternarIgnorada}>
              {r.ignorada ? <><Eye className="w-3.5 h-3.5 mr-1.5" /> Voltar a mostrar</> : <><EyeOff className="w-3.5 h-3.5 mr-1.5" /> Não é comercial</>}
            </Button>
            {!!r.registros?.length && (
              <Button variant="outline" size="sm" className="h-9 rounded-xl text-xs font-bold" onClick={reprocessar} disabled={resumindo}>
                {resumindo ? <Loader2 className="w-3.5 h-3.5 mr-1.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5 mr-1.5" />}
                {resumindo ? 'Resumindo… (~1 min)' : r.status === 'processada' ? 'Resumir de novo' : 'Tentar resumir'}
              </Button>
            )}
          </div>
        </div>

        {r.status === 'processando' && (
          <p className="text-sm rounded-2xl px-4 py-3 flex items-start gap-2 bg-primary/5 text-primary">
            <Loader2 className="w-4 h-4 shrink-0 mt-0.5 animate-spin" />
            Resumindo em SPIN… leva cerca de um minuto. A tela atualiza sozinha.
          </p>
        )}

        {r.status === 'processada' || (r.status === 'processando' && r.resumo) ? (
          <SpinResumo r={r} />
        ) : r.status !== 'processando' && (
          <p className={cn("text-sm rounded-2xl px-4 py-3 flex items-start gap-2",
            r.status === 'erro' ? "bg-red-50 text-red-700" : "bg-slate-50 text-slate-500")}>
            {r.status === 'erro' && <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />}
            {r.status === 'sem-transcricao' && 'Essa reunião não teve transcrição ligada no Meet — o Google não gera depois. Use "Colar transcrição" se tiver o texto.'}
            {r.status === 'em-andamento' && 'A reunião ainda está acontecendo. O resumo sai depois que ela terminar.'}
            {r.status === 'transcricao-em-preparo' && 'O Google ainda está fechando a transcrição. O resumo sai na próxima rodada (ou use "Tentar resumir" em alguns minutos).'}
            {r.status === 'erro' && (r.erro || 'Erro ao resumir.')}
          </p>
        )}

        {(r.status === 'processada' || r.origem === 'colada') && (
          <div className="border-t border-slate-100 pt-4">
            <button type="button" onClick={() => setVerTexto((v) => !v)} className="text-xs font-bold text-slate-500 hover:text-primary flex items-center gap-1">
              {verTexto ? 'Esconder a transcrição' : 'Ver a transcrição completa'}
              <ChevronDown className={cn("w-3.5 h-3.5 transition-transform", verTexto && "rotate-180")} />
            </button>
            {verTexto && (
              <div className="mt-3 rounded-2xl border border-slate-100 bg-slate-50/60 p-4 max-h-[32rem] overflow-y-auto">
                {carregandoTexto ? <Loader2 className="w-4 h-4 animate-spin text-slate-300" />
                  : transcricao?.texto
                    ? <p className="text-xs text-slate-600 whitespace-pre-wrap leading-relaxed">{transcricao.texto}</p>
                    : <p className="text-xs text-slate-400">Transcrição não encontrada.</p>}
              </div>
            )}
          </div>
        )}
      </CardContent>
    </Card>
  )
}


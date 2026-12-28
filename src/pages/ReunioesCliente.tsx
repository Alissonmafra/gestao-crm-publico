import { useEffect, useMemo, useState } from "react"
import { useSearchParams } from "react-router-dom"
import { toast } from "sonner"
import {
  Users2, Loader2, RefreshCw, Search, ChevronDown, Users, CheckCircle2, XCircle, ListTodo, Pencil, Check, X,
  Undo2, Settings2, ClipboardPaste, Sparkles,
} from "lucide-react"
import { AdminLayout } from "@/components/layout/AdminLayout"
import { ConfigReunioesDialog } from "@/components/comercial/ConfigReunioesDialog"
import { ColarReuniaoComercial, useAguardarReuniao } from "@/components/comercial/BuscarReunioesMeet"
import { Card, CardContent } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import {
  Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle,
} from "@/components/ui/dialog"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { supabase } from "@/integrations/supabase/client"
import { useAuth } from "@/hooks/useAuth"
import {
  pedirReunioes, useAprovarTarefaSugerida, useMarcarReuniao, useRejeitarTarefaSugerida,
  useReunioesAoVivo, useReunioesCliente, useTranscricaoReuniao,
} from "@/hooks/useCommercialMeetings"
import { ROTULO_SUBTIPO_CLIENTE, quemEhAConta, type ReuniaoComercial, type SubTipoReuniaoCliente, type TarefaSugerida } from "@/lib/comercial/reunioes"
import { cn } from "@/lib/utils"

const quando = (iso?: string) => {
  if (!iso) return ''
  const d = new Date(iso)
  return isNaN(d.getTime()) ? '' : d.toLocaleString('pt-BR', { weekday: 'short', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })
}

/**
 * Reuniões de rotina com clientes já fechados (onboarding, kick off,
 * apresentação de resultados, alinhamentos) — separadas das Reuniões
 * Comerciais (vendas). Mesma mecânica de sincronização com o Meet; a IA lê o
 * CONTEÚDO da transcrição e decide se é mesmo uma reunião de cliente (não só
 * interna), em vez de depender do título.
 */
export default function ReunioesCliente() {
  return (
    <AdminLayout>
      <PainelReunioesCliente />
    </AdminLayout>
  )
}

function PainelReunioesCliente() {
  const [params, setParams] = useSearchParams()
  const { data: reunioes, isLoading } = useReunioesCliente(150)
  const { data: aoVivo } = useReunioesAoVivo()
  const [nomesEquipe, setNomesEquipe] = useState<string[]>([])
  const [busca, setBusca] = useState('')
  const [sincronizando, setSincronizando] = useState(false)
  const [configurando, setConfigurando] = useState(false)
  const [colando, setColando] = useState(false)

  useEffect(() => {
    supabase.from('agency_staff').select('name').eq('is_active', true).then(({ data }) => {
      setNomesEquipe(((data || []) as { name: string }[]).map((s) => s.name))
    })
  }, [])

  const lista = useMemo(() => {
    const t = busca.trim().toLowerCase()
    return (reunioes || []).filter((r) => !t || `${r.titulo} ${r.clienteNome || ''}`.toLowerCase().includes(t))
  }, [reunioes, busca])

  const selecionadoId = params.get('id') || lista[0]?.id || null
  const selecionada = (reunioes || []).find((r) => r.id === selecionadoId) || null
  const selecionar = (id: string) => setParams({ id }, { replace: true })

  const sincronizar = async () => {
    setSincronizando(true)
    try {
      const r = await pedirReunioes<{ vistas: number; aResumir: number }>({ acao: 'sincronizar' })
      toast.success("Sincronizado", {
        description: `${r.vistas || 0} reunião(ões) vista(s) nos últimos 3 dias · ${r.aResumir || 0} sendo processada(s) agora.`,
      })
    } catch (e) {
      toast.error("Não deu para sincronizar", { description: e instanceof Error ? e.message : undefined })
    } finally { setSincronizando(false) }
  }

  return (
    <div className="p-4 md:p-8 space-y-6 max-w-[1500px]">
      <div className="flex items-start justify-between gap-4 flex-wrap">
        <div>
          <h1 className="text-3xl font-bold text-slate-900 flex items-center gap-3">
            <Users2 className="w-7 h-7 text-primary" /> Reuniões
          </h1>
          <p className="text-muted-foreground text-sm max-w-2xl">
            Reuniões de rotina com clientes já fechados — onboarding, kick off, apresentação de resultados, alinhamentos. A IA lê a transcrição do Meet e separa isso sozinha das Reuniões Comerciais (vendas).
          </p>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          <Button variant="ghost" className="h-10 rounded-xl text-xs font-bold text-slate-500" onClick={() => setConfigurando(true)}>
            <Settings2 className="w-4 h-4 mr-2" /> Configurar
          </Button>
          <Button variant="outline" className="h-10 rounded-xl text-xs font-bold" onClick={() => setColando(true)}>
            <ClipboardPaste className="w-4 h-4 mr-2" /> Anexar transcrição
          </Button>
          <Button className="h-10 rounded-xl text-xs font-bold" onClick={sincronizar} disabled={sincronizando}>
            {sincronizando ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <RefreshCw className="w-4 h-4 mr-2" />}
            {sincronizando ? 'Lendo o Meet…' : 'Sincronizar agora'}
          </Button>
        </div>
      </div>

      {!!aoVivo?.length && (
        <div className="rounded-2xl border border-red-100 bg-red-50/60 px-4 py-3 space-y-1.5">
          {aoVivo.map((r) => {
            const quem = quemEhAConta(r.conta, nomesEquipe)
            const desde = new Date(r.inicio).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })
            return (
              <p key={r.id} className="text-sm text-red-700 flex items-center gap-2">
                <span className="w-2 h-2 rounded-full bg-red-500 animate-pulse shrink-0" />
                <span>
                  <strong className="font-bold">{quem || r.conta || 'Alguém'}</strong> está em reunião agora
                  {r.titulo ? <> — <span className="font-semibold">{r.titulo}</span></> : null} · desde {desde}
                </span>
              </p>
            )
          })}
        </div>
      )}

      <div className="grid lg:grid-cols-[380px_minmax(0,1fr)] gap-6 items-start">
        {/* ---------- lista ---------- */}
        <Card className="border-none shadow-sm bg-white rounded-3xl lg:sticky lg:top-4">
          <CardContent className="p-4 space-y-3">
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
              <Input value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Reunião ou cliente…" className="pl-9 h-10 rounded-xl" aria-label="Buscar reunião" />
            </div>
            {isLoading && !reunioes ? (
              <div className="py-12 flex justify-center"><Loader2 className="w-6 h-6 animate-spin text-primary" /></div>
            ) : !lista.length ? (
              <p className="text-xs text-slate-400 text-center py-10 px-4">
                {(reunioes || []).length ? 'Nada com esse filtro.' : 'Nenhuma reunião de cliente ainda. Elas aparecem aqui sozinhas quando a IA confirma, na rodada automática de hora em hora — ou use "Sincronizar agora".'}
              </p>
            ) : (
              <div className="space-y-1 max-h-[70vh] overflow-y-auto pr-1">
                {lista.map((r) => {
                  const pendentes = (r.tarefasSugeridas || []).filter((t) => t.status === 'pendente').length
                  return (
                    <button key={r.id} type="button" onClick={() => selecionar(r.id)}
                      className={cn("w-full text-left rounded-xl border px-3 py-2.5 transition-colors",
                        r.id === selecionadoId ? "border-primary bg-primary/5" : "border-transparent hover:bg-slate-50")}>
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-[10px] font-bold text-slate-400 tabular-nums">{quando(r.inicio)}</p>
                        {!!pendentes && (
                          <span className="text-[9px] font-black uppercase text-amber-600 bg-amber-50 rounded-full px-1.5 py-0.5">{pendentes} tarefa(s)</span>
                        )}
                      </div>
                      <p className="text-xs font-bold text-slate-800 truncate mt-0.5">{r.titulo}</p>
                      <p className="text-[11px] text-slate-400 truncate">
                        {[r.subTipoCliente && ROTULO_SUBTIPO_CLIENTE[r.subTipoCliente], r.clienteNome].filter(Boolean).join(' · ')}
                      </p>
                    </button>
                  )
                })}
              </div>
            )}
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

      <ColarReuniaoComercial
        aberto={colando}
        onFechar={() => setColando(false)}
        onPronta={(id) => selecionar(id)}
        titulo="Anexar transcrição de reunião com cliente"
      />
      <ConfigReunioesDialog aberto={configurando} onFechar={() => setConfigurando(false)} />
    </div>
  )
}

function Detalhe({ r }: { r: ReuniaoComercial }) {
  const { user } = useAuth()
  const marcar = useMarcarReuniao()
  const rejeitar = useRejeitarTarefaSugerida()
  const [verTexto, setVerTexto] = useState(false)
  const [editandoTitulo, setEditandoTitulo] = useState(false)
  const [tituloEmEdicao, setTituloEmEdicao] = useState(r.titulo)
  const [salvandoTitulo, setSalvandoTitulo] = useState(false)
  const { data: transcricao, isLoading: carregandoTexto } = useTranscricaoReuniao(r.id, verTexto)
  const [tarefaEmAprovacao, setTarefaEmAprovacao] = useState<TarefaSugerida | null>(null)
  const [staff, setStaff] = useState<{ id: string; name: string }[]>([])
  const [responsaveis, setResponsaveis] = useState<Record<string, string>>({})
  const [pedindo, setPedindo] = useState(false)
  const { aguardando, aguardar } = useAguardarReuniao((_id, ok, msg) => {
    if (ok) toast.success("Resumo refeito")
    else toast.error("Não deu para resumir", { description: msg })
  })
  const resumindo = pedindo || !!aguardando || r.status === 'processando'

  useEffect(() => {
    supabase.from('agency_staff').select('id, name').eq('is_active', true).order('name').then(({ data }) => {
      setStaff(((data || []) as any[]).map((s) => ({ id: s.id, name: s.name })))
    })
  }, [])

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
  const corrigirSubtipo = async (subTipoCliente: SubTipoReuniaoCliente) => {
    if (subTipoCliente === r.subTipoCliente) return
    try {
      await marcar(r.id, {
        subTipoCliente, subTipoClienteManual: true,
        subTipoCorrigidoPor: (user?.user_metadata?.full_name || user?.email || 'equipe').slice(0, 120),
      })
      toast.success("Tipo corrigido")
    } catch { toast.error("Não deu para corrigir o tipo") }
  }
  const voltarParaComercial = async () => {
    try {
      await marcar(r.id, { ignorada: false, ignoradaManual: true })
      toast.success("Voltou para Reuniões Comerciais", { description: "A IA não vai marcar essa de novo como reunião de cliente." })
    } catch { toast.error("Erro ao atualizar") }
  }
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

  return (
    <Card className="border-none shadow-xl shadow-slate-200/40 bg-white rounded-[2rem]">
      <CardContent className="p-6 md:p-8 space-y-6">
        <div className="flex items-start justify-between gap-4 flex-wrap">
          <div className="min-w-0">
            <p className="text-[11px] font-bold text-slate-400 flex flex-wrap items-center gap-1.5">
              {quando(r.inicio)}
              <select value={r.subTipoCliente || 'outra_rotina'} onChange={(e) => corrigirSubtipo(e.target.value as SubTipoReuniaoCliente)}
                aria-label="Tipo da reunião" className="rounded-md border border-slate-200 bg-white px-1.5 py-0.5 text-[11px] font-bold text-slate-600">
                {Object.entries(ROTULO_SUBTIPO_CLIENTE).map(([v, rotulo]) => <option key={v} value={v}>{rotulo}</option>)}
              </select>
              {r.subTipoClienteManual && <span className="text-[10px] text-slate-400">(corrigido à mão)</span>}
            </p>
            {editandoTitulo ? (
              <div className="flex items-center gap-1.5 mt-0.5">
                <Input autoFocus value={tituloEmEdicao} onChange={(e) => setTituloEmEdicao(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') salvarTitulo()
                    if (e.key === 'Escape') { setEditandoTitulo(false); setTituloEmEdicao(r.titulo) }
                  }}
                  maxLength={200} disabled={salvandoTitulo} className="h-9 text-xl font-bold text-slate-900 px-2 py-0 max-w-sm" />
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
                <button type="button" onClick={() => { setTituloEmEdicao(r.titulo); setEditandoTitulo(true) }}
                  className="opacity-0 group-hover:opacity-100 transition-opacity text-slate-400 hover:text-slate-600" aria-label="Renomear reunião">
                  <Pencil className="w-3.5 h-3.5" />
                </button>
                {r.tituloManual && <span className="text-[10px] font-normal text-slate-400">(renomeada)</span>}
              </h2>
            )}
            {r.clienteNome && <p className="text-sm text-slate-500 mt-0.5">{r.clienteNome}</p>}
            {!!r.participantes?.length && (
              <p className="text-[11px] text-slate-400 mt-1 flex items-center gap-1.5">
                <Users className="w-3 h-3" /> {r.participantes.join(', ')}{r.falas ? ` · ${r.falas} falas` : ''}{r.partes && r.partes > 1 ? ` em ${r.partes} partes` : ''}
              </p>
            )}
          </div>
          <div className="flex items-center gap-1.5">
            <Button variant="ghost" size="sm" className="h-9 rounded-xl text-xs font-bold text-slate-500" onClick={voltarParaComercial}>
              <Undo2 className="w-3.5 h-3.5 mr-1.5" /> Não é reunião de cliente
            </Button>
            {!!r.registros?.length && (
              <Button variant="outline" size="sm" className="h-9 rounded-xl text-xs font-bold" onClick={reprocessar} disabled={resumindo}>
                {resumindo ? <Loader2 className="w-3.5 h-3.5 mr-1.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5 mr-1.5" />}
                {resumindo ? 'Resumindo… (~1 min)' : 'Resumir de novo'}
              </Button>
            )}
          </div>
        </div>

        {r.resumo && <p className="text-sm text-slate-600 leading-relaxed rounded-2xl bg-slate-50 px-4 py-3">{r.resumo}</p>}

        <div className="grid sm:grid-cols-2 gap-4">
          {!!r.combinados?.length && (
            <div>
              <h4 className="text-[11px] font-black uppercase tracking-wider text-slate-400 mb-2">Combinados</h4>
              <ul className="space-y-1.5 text-[13px] leading-snug text-slate-700">
                {r.combinados.map((c) => <li key={c} className="pl-3 relative before:content-['•'] before:absolute before:left-0 before:text-slate-300">{c}</li>)}
              </ul>
            </div>
          )}
          {!!r.pendencias?.length && (
            <div>
              <h4 className="text-[11px] font-black uppercase tracking-wider text-amber-600 mb-2">Pendências</h4>
              <ul className="space-y-1.5 text-[13px] leading-snug text-slate-700">
                {r.pendencias.map((p) => <li key={p} className="pl-3 relative before:content-['•'] before:absolute before:left-0 before:text-amber-300">{p}</li>)}
              </ul>
            </div>
          )}
        </div>

        {!!r.tarefasSugeridas?.length && (
          <div className="border-t border-slate-100 pt-4">
            <h4 className="text-[11px] font-black uppercase tracking-wider text-slate-400 mb-2 flex items-center gap-1.5">
              <ListTodo className="w-3.5 h-3.5" /> Tarefas sugeridas nesta reunião
            </h4>
            <p className="text-[11px] text-slate-400 mb-3">Nada sobe sozinho para a Gestão de Tarefas — escolha o responsável (e o cliente, se for o caso) e aprove.</p>
            <div className="space-y-2">
              {r.tarefasSugeridas.map((t) => (
                <div key={t.id} className={cn("rounded-xl border px-3 py-2.5 flex items-start justify-between gap-3",
                  t.status === 'aprovada' ? "border-emerald-100 bg-emerald-50/50" : t.status === 'rejeitada' ? "border-slate-100 bg-slate-50 opacity-60" : "border-slate-200")}>
                  <div className="min-w-0">
                    <p className="text-[13px] font-bold text-slate-800">{t.titulo}</p>
                    {t.descricao && <p className="text-[12px] text-slate-500 mt-0.5">{t.descricao}</p>}
                    {t.status === 'aprovada' && <p className="text-[11px] text-emerald-600 font-bold mt-1 flex items-center gap-1"><CheckCircle2 className="w-3 h-3" /> Criada na Gestão de Tarefas</p>}
                    {t.status === 'rejeitada' && <p className="text-[11px] text-slate-400 font-bold mt-1">Descartada</p>}
                  </div>
                  {t.status === 'pendente' && (
                    <div className="flex items-center gap-1.5 shrink-0">
                      <Select value={responsaveis[t.id] || '__nenhum'} onValueChange={(v) => setResponsaveis((prev) => ({ ...prev, [t.id]: v === '__nenhum' ? '' : v }))}>
                        <SelectTrigger className="h-8 w-36 rounded-lg text-xs" aria-label="Responsável"><SelectValue placeholder="Responsável" /></SelectTrigger>
                        <SelectContent>
                          <SelectItem value="__nenhum">Sem responsável</SelectItem>
                          <SelectItem value="__cliente">Cliente</SelectItem>
                          {staff.map((s) => <SelectItem key={s.id} value={s.id}>{s.name}</SelectItem>)}
                        </SelectContent>
                      </Select>
                      <Button size="sm" variant="ghost" className="h-8 rounded-lg text-xs font-bold text-slate-400 hover:text-red-500"
                        disabled={rejeitar.isPending} onClick={() => rejeitar.mutate({ reuniao: r, tarefa: t })}>
                        <XCircle className="w-3.5 h-3.5 mr-1" /> Descartar
                      </Button>
                      <Button size="sm" className="h-8 rounded-lg text-xs font-bold" onClick={() => setTarefaEmAprovacao(t)}>
                        <CheckCircle2 className="w-3.5 h-3.5 mr-1" /> Aprovar
                      </Button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}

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
      </CardContent>

      <AprovarTarefaDialog
        reuniao={r}
        tarefa={tarefaEmAprovacao}
        staff={staff}
        responsavelInicial={tarefaEmAprovacao ? responsaveis[tarefaEmAprovacao.id] || '' : ''}
        onFechar={() => setTarefaEmAprovacao(null)}
      />
    </Card>
  )
}

function AprovarTarefaDialog({ reuniao, tarefa, staff, responsavelInicial, onFechar }: {
  reuniao: ReuniaoComercial; tarefa: TarefaSugerida | null
  staff: { id: string; name: string }[]
  responsavelInicial: string
  onFechar: () => void
}) {
  const aprovar = useAprovarTarefaSugerida()
  const [accounts, setAccounts] = useState<{ id: string; name: string }[]>([])
  const [accountId, setAccountId] = useState('')
  const [responsavelId, setResponsavelId] = useState('')

  useEffect(() => {
    if (!tarefa) return
    setAccountId(''); setResponsavelId(responsavelInicial)
    ;(async () => {
      const { data: clientes } = await supabase.from('agency_clients').select('name, account_id').not('account_id', 'is', null).order('name')
      const seen = new Set<string>()
      const lista = ((clientes || []) as any[])
        .filter((c) => c.account_id && !seen.has(c.account_id) && seen.add(c.account_id))
        .map((c) => ({ id: c.account_id as string, name: c.name as string }))
      setAccounts(lista)
      // tenta já vir com o cliente certo marcado, se o nome bater
      if (reuniao.clienteNome) {
        const achado = lista.find((a) => a.name.toLowerCase().includes(reuniao.clienteNome!.toLowerCase())
          || reuniao.clienteNome!.toLowerCase().includes(a.name.toLowerCase()))
        if (achado) setAccountId(achado.id)
      }
    })()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tarefa, reuniao.clienteNome])

  const clienteResponsavel = responsavelId === '__cliente'

  const confirmar = async () => {
    if (!tarefa) return
    await aprovar.mutateAsync({
      reuniao, tarefa, accountId: accountId || null,
      responsavelId: clienteResponsavel ? null : responsavelId || null,
      clienteResponsavel,
    })
    onFechar()
  }

  return (
    <Dialog open={!!tarefa} onOpenChange={(o) => { if (!o && !aprovar.isPending) onFechar() }}>
      <DialogContent className="rounded-3xl sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Aprovar tarefa</DialogTitle>
          <DialogDescription>{tarefa?.titulo}</DialogDescription>
        </DialogHeader>
        <div className="grid gap-4">
          <label className="grid gap-1.5">
            <span className="text-xs font-bold text-slate-600">Responsável</span>
            <Select value={responsavelId || '__nenhum'} onValueChange={(v) => setResponsavelId(v === '__nenhum' ? '' : v)}>
              <SelectTrigger className="h-10 rounded-xl"><SelectValue placeholder="Sem responsável por enquanto" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="__nenhum">Sem responsável por enquanto</SelectItem>
                <SelectItem value="__cliente">Cliente</SelectItem>
                {staff.map((s) => <SelectItem key={s.id} value={s.id}>{s.name}</SelectItem>)}
              </SelectContent>
            </Select>
          </label>
          <label className="grid gap-1.5">
            <span className="text-xs font-bold text-slate-600">Cliente (opcional)</span>
            <Select value={accountId || '__nenhum'} onValueChange={(v) => setAccountId(v === '__nenhum' ? '' : v)}>
              <SelectTrigger className="h-10 rounded-xl"><SelectValue placeholder="Sem cliente (tarefa interna)" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="__nenhum">Sem cliente (tarefa interna)</SelectItem>
                {accounts.map((a) => <SelectItem key={a.id} value={a.id}>{a.name}</SelectItem>)}
              </SelectContent>
            </Select>
          </label>
        </div>
        <DialogFooter>
          <Button onClick={confirmar} disabled={aprovar.isPending} className="w-full h-11 rounded-xl font-bold">
            {aprovar.isPending && <Loader2 className="w-4 h-4 animate-spin mr-2" />} Criar tarefa
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

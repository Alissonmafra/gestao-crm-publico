import { useEffect, useMemo, useRef, useState } from "react"
import { Link, useSearchParams } from "react-router-dom"
import { toast } from "sonner"
import { CheckCircle2, FileSignature, Handshake, Link2, Loader2, Lock, Plus } from "lucide-react"
import { AdminLayout } from "@/components/layout/AdminLayout"
import { useAccessProfile } from "@/hooks/useAccessProfile"
import { useAuth } from "@/hooks/useAuth"
import { agora, millis, novoIdDoc, useColecao, useDocsComercial } from "@/lib/comercial/docs"
import { brl, mesclarComSeed, SERVICOS_SEED, type Proposta, type Servico } from "@/lib/comercial/comercial"
import { tempoAtras } from "@/lib/comercial/diagnostico"
import { STATUS_FECHAMENTO, fechamentoDaProposta, rotuloStatus, type Fechamento, type StatusFechamento } from "@/lib/comercial/fechamento"
import { FechamentoDialog } from "@/components/comercial/FechamentoDialog"
import { Card, CardContent } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { cn } from "@/lib/utils"

/**
 * Fechamentos (Fase 6 do Comercial): o negócio fechado anda daqui até virar
 * cliente — link de cadastro para o cliente, conferência, conclusão em
 * Clientes Agência e rascunho do contrato no sistema de contratos.
 * Abre direto com ?proposta=<id> (botão "Fechar negócio" das propostas) ou
 * ?abrir=<id do fechamento>.
 */
export default function ComercialFechamentos() {
  const { canCommercial, isCommercialManager, loading } = useAccessProfile()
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
        <Conteudo gestor={isCommercialManager} />
      )}
    </AdminLayout>
  )
}

type Filtro = 'abertos' | StatusFechamento | 'todos'
const ABERTOS: StatusFechamento[] = ['rascunho', 'aguardando-cadastro', 'cadastro-recebido']

function Conteudo({ gestor }: { gestor: boolean }) {
  const { user } = useAuth()
  const { salvar, atualizar } = useDocsComercial()
  const [params, setParams] = useSearchParams()
  const { data: fechamentos } = useColecao<Fechamento>('fechamentos')
  const { data: propostas } = useColecao<Proposta>('propostas')
  const { data: servicosDocs } = useColecao<Servico>('servicos')
  const nomesServicos = useMemo(() => new Map(mesclarComSeed(SERVICOS_SEED, servicosDocs, true).map((s) => [s.id, s.nomeApresentacao || s.nome])), [servicosDocs])

  const [filtro, setFiltro] = useState<Filtro>('abertos')
  const [abertoId, setAbertoId] = useState<string | null>(null)
  const [novoAberto, setNovoAberto] = useState(false)
  const [criando, setCriando] = useState(false)

  const ordenados = useMemo(() => [...(fechamentos || [])].sort((a, b) => millis(b.atualizadoEm) - millis(a.atualizadoEm)), [fechamentos])
  const visiveis = useMemo(() => ordenados.filter((f) => (
    filtro === 'todos' ? true : filtro === 'abertos' ? ABERTOS.includes(f.status) : f.status === filtro
  )), [ordenados, filtro])
  const contagem = useMemo(() => {
    const c: Record<string, number> = {}
    for (const f of ordenados) c[f.status] = (c[f.status] || 0) + 1
    return c
  }, [ordenados])
  const aberto = useMemo(() => (fechamentos || []).find((f) => f.id === abertoId) || null, [fechamentos, abertoId])

  const criar = async (proposta: Proposta | null, nome?: string) => {
    if (!user || criando) return null
    setCriando(true)
    try {
      const id = novoIdDoc()
      const base = proposta ? fechamentoDaProposta(proposta, nomesServicos) : { nome: (nome || '').trim() }
      await salvar('fechamentos', id, { ...base, status: 'rascunho', criadoPor: user.id, criadoEm: agora(), atualizadoEm: agora() })
      // fechar negócio = a proposta foi aceita
      if (proposta && proposta.status !== 'fechada') await atualizar('propostas', proposta.id, { status: 'fechada', atualizadoEm: agora() }).catch(() => {})
      setFiltro('abertos')
      setAbertoId(id)
      return id
    } catch {
      toast.error("Não deu para criar o fechamento")
      return null
    } finally { setCriando(false) }
  }

  // ?proposta=<id>: abre o fechamento dessa proposta (ou cria) · ?abrir=<id>
  const tratouParam = useRef(false)
  useEffect(() => {
    if (tratouParam.current || !fechamentos || !propostas) return
    const pid = params.get('proposta')
    const abrir = params.get('abrir')
    if (!pid && !abrir) return
    tratouParam.current = true
    const limpar = () => { const p = new URLSearchParams(params); p.delete('proposta'); p.delete('abrir'); setParams(p, { replace: true }) }
    if (abrir) { setAbertoId(abrir); setFiltro('todos'); limpar(); return }
    const existente = fechamentos.find((f) => f.propostaId === pid && f.status !== 'cancelado')
    if (existente) { setAbertoId(existente.id); setFiltro('todos'); limpar(); return }
    const proposta = propostas.find((p) => p.id === pid)
    if (!proposta) { toast.error("Proposta não encontrada"); limpar(); return }
    criar(proposta).then((id) => { if (id) toast.success("Fechamento aberto a partir da proposta") })
    limpar()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fechamentos, propostas])

  return (
    <div className="p-4 md:p-8 max-w-6xl space-y-6">
      <div className="flex items-start justify-between gap-4 flex-wrap">
        <div>
          <h1 className="text-2xl md:text-3xl font-bold text-slate-900 flex items-center gap-2">
            <Handshake className="w-7 h-7 text-[#F58634]" /> Fechamentos
          </h1>
          <p className="text-sm text-slate-500 mt-1 max-w-2xl">
            Do "sim" ao cliente: o link de cadastro para o cliente, as condições de pagamento, o cliente em Clientes Agência e o rascunho do contrato.
          </p>
        </div>
        <Button onClick={() => setNovoAberto(true)} className="h-10 rounded-xl text-xs font-bold bg-[#F58634] hover:bg-[#C2410C] text-white">
          <Plus className="w-4 h-4 mr-1.5" /> Novo fechamento
        </Button>
      </div>

      <div className="flex gap-1.5 flex-wrap" role="tablist" aria-label="Filtrar por status">
        {([['abertos', 'Em andamento', ABERTOS.reduce((s, x) => s + (contagem[x] || 0), 0)],
          ...STATUS_FECHAMENTO.map((s) => [s.id, s.rotulo, contagem[s.id] || 0]),
          ['todos', 'Todos', ordenados.length]] as [Filtro, string, number][]).map(([id, rotulo, n]) => (
          <button key={id} type="button" role="tab" aria-selected={filtro === id} onClick={() => setFiltro(id)}
            className={cn("h-9 px-3 rounded-xl text-xs font-bold transition-colors",
              filtro === id ? "bg-[#F58634] text-white" : "bg-white text-slate-500 hover:bg-[#FFD3B0]/40")}>
            {rotulo} <span className={cn("ml-1", filtro === id ? "text-white/80" : "text-slate-300")}>{n}</span>
          </button>
        ))}
      </div>

      {fechamentos === null ? (
        <div className="py-16 flex justify-center"><Loader2 className="w-6 h-6 animate-spin text-[#F58634]" /></div>
      ) : !visiveis.length ? (
        <Card className="border-none shadow-sm bg-white rounded-[2rem]">
          <CardContent className="py-16 text-center">
            <Handshake className="w-6 h-6 text-slate-300 mx-auto mb-3" />
            <p className="text-sm font-bold text-slate-700">Nenhum fechamento aqui</p>
            <p className="text-xs text-slate-400 mt-1">Use "Fechar negócio" numa proposta ou o botão Novo fechamento.</p>
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-3">
          {visiveis.map((f) => {
            const st = rotuloStatus(f.status)
            const quando = millis(f.atualizadoEm)
            const linkVivo = !!f.cadastroToken && Date.parse(f.cadastroExpiraEm || '') > Date.now()
            return (
              <Card key={f.id} className="border-none shadow-sm bg-white rounded-[2rem]">
                <CardContent className="p-5 flex items-center gap-4 flex-wrap">
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-bold text-slate-800 truncate flex items-center gap-2 flex-wrap">
                      {f.nome || 'Sem nome'}
                      <Badge className={cn("border-none text-[10px] font-black uppercase", st.classe)}>{st.rotulo}</Badge>
                    </p>
                    <p className="text-[11px] text-slate-400 flex items-center gap-x-2 gap-y-0.5 flex-wrap">
                      <span>{f.linhaNome || 'Sem linha'}</span>
                      {!f.projeto && f.valorMensal ? <span>· {brl(f.valorMensal)}/mês{f.meses ? ` × ${f.meses}` : ''}</span> : null}
                      {f.cobranca?.valorTotal ? <span>· total {brl(f.cobranca.valorTotal)}</span> : null}
                      {quando ? <span>· {tempoAtras(new Date(quando))}</span> : null}
                      {f.status === 'aguardando-cadastro' && <span className={cn("inline-flex items-center gap-1", linkVivo ? "text-amber-600" : "text-red-500")}><Link2 className="w-3 h-3" /> {linkVivo ? 'link enviado' : 'link vencido'}</span>}
                      {f.agencyClientId && <span className="inline-flex items-center gap-1 text-emerald-600"><CheckCircle2 className="w-3 h-3" /> {f.agencyClientNome || 'cliente'}</span>}
                      {f.contrato?.url && <a href={f.contrato.url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-[#C2410C] font-bold hover:underline"><FileSignature className="w-3 h-3" /> contrato #{f.contrato.id}</a>}
                    </p>
                  </div>
                  <Button variant="ghost" size="sm" className="h-9 rounded-xl text-xs font-bold text-[#C2410C]" onClick={() => setAbertoId(f.id)}>
                    Abrir
                  </Button>
                </CardContent>
              </Card>
            )
          })}
        </div>
      )}

      <NovoFechamento aberto={novoAberto} onFechar={() => setNovoAberto(false)} propostas={propostas || []} fechamentos={fechamentos || []}
        criando={criando} onCriar={async (p, nome) => { const id = await criar(p, nome); if (id) setNovoAberto(false) }} />

      <FechamentoDialog fechamento={aberto} aberto={!!aberto} onFechar={() => setAbertoId(null)} gestor={gestor} />
    </div>
  )
}

function NovoFechamento({ aberto, onFechar, propostas, fechamentos, criando, onCriar }: {
  aberto: boolean
  onFechar: () => void
  propostas: Proposta[]
  fechamentos: Fechamento[]
  criando: boolean
  onCriar: (p: Proposta | null, nome?: string) => void
}) {
  const [propostaId, setPropostaId] = useState('')
  const [nome, setNome] = useState('')
  const comFechamento = useMemo(() => new Set(fechamentos.filter((f) => f.status !== 'cancelado').map((f) => f.propostaId)), [fechamentos])
  const lista = useMemo(() => [...propostas].sort((a, b) => {
    const peso = (p: Proposta) => (p.status === 'fechada' ? 0 : p.status === 'perdida' ? 2 : 1)
    return peso(a) - peso(b) || millis(b.atualizadoEm) - millis(a.atualizadoEm)
  }), [propostas])
  const escolhida = lista.find((p) => p.id === propostaId) || null

  return (
    <Dialog open={aberto} onOpenChange={(v) => { if (!v) onFechar() }}>
      <DialogContent className="max-w-lg rounded-[2rem]">
        <DialogHeader>
          <DialogTitle>Novo fechamento</DialogTitle>
          <DialogDescription>Escolha a proposta que o cliente aceitou: linha, serviços e valores vêm dela. Sem proposta, comece só com o nome.</DialogDescription>
        </DialogHeader>
        <div className="space-y-3">
          <Select value={propostaId || undefined} onValueChange={setPropostaId}>
            <SelectTrigger className="rounded-xl h-10 text-sm"><SelectValue placeholder="Escolher a proposta…" /></SelectTrigger>
            <SelectContent className="max-h-72">
              {lista.map((p) => (
                <SelectItem key={p.id} value={p.id} className="text-sm">
                  {(p.restaurante || p.decisor || 'Sem nome')} · {p.linhaSnapshot?.nome || p.linhaId}{p.status === 'fechada' ? ' · fechada' : ''}{comFechamento.has(p.id) ? ' · já tem fechamento' : ''}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          {escolhida && comFechamento.has(escolhida.id) && (
            <p className="text-[11px] text-amber-700">Esta proposta já tem um fechamento em andamento. Abra pela lista para não duplicar.</p>
          )}
          <div className="flex items-center gap-2 text-[11px] text-slate-400"><span className="h-px bg-slate-100 flex-1" /> ou <span className="h-px bg-slate-100 flex-1" /></div>
          <Input value={nome} onChange={(e) => setNome(e.target.value)} placeholder="Nome do cliente (sem proposta)" className="rounded-xl h-10" />
          <div className="flex justify-end gap-2 pt-1">
            <Button variant="ghost" onClick={onFechar} className="h-10 rounded-xl text-xs font-bold">Cancelar</Button>
            <Button disabled={criando || (!escolhida && !nome.trim()) || (!!escolhida && comFechamento.has(escolhida.id))}
              onClick={() => onCriar(escolhida, nome)}
              className="h-10 rounded-xl text-xs font-bold bg-[#F58634] hover:bg-[#C2410C] text-white">
              {criando ? <Loader2 className="w-3.5 h-3.5 mr-1.5 animate-spin" /> : <Plus className="w-3.5 h-3.5 mr-1.5" />} Abrir fechamento
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  )
}

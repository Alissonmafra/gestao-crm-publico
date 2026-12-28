import { useMemo, useState } from "react"
import { useNavigate } from "react-router-dom"
import { useQuery, useQueryClient } from "@tanstack/react-query"
import { toast } from "sonner"
import {
  Stethoscope, Plus, Search, Loader2, Trash2, FolderOpen, Brain, Save, Presentation, FileDown,
} from "lucide-react"
import { Card, CardContent } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { Badge } from "@/components/ui/badge"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter,
} from "@/components/ui/dialog"
import { supabase } from "@/integrations/supabase/client"
import { useAuth } from "@/hooks/useAuth"
import { useAccessProfile } from "@/hooks/useAccessProfile"
import { agora, millis, novoIdDoc, useColecao, useDocsComercial } from "@/lib/comercial/docs"
import { CEREBRO_COMERCIAL_SEED } from "@/lib/comercial/cerebro"
import { STATUS_DIAGNOSTICO, tempoAtras, type Diagnostico, type StatusDiagnostico } from "@/lib/comercial/diagnostico"
import { arquivoDasNotas, baixarArquivo, htmlDasNotas } from "@/lib/comercial/exportar"
import { notasDeCenarioLegado } from "@/lib/comercial/notas"
import { cn } from "@/lib/utils"

/**
 * A aba Diagnósticos do Comercial: o funil de reuniões de diagnóstico.
 * Cada card abre a ficha (/admin/comercial/diagnostico/:id) — o bloco de
 * notas estruturado que substitui o Google Docs da reunião.
 */
export function ListaDiagnosticos() {
  const { user } = useAuth()
  const { isCommercialManager } = useAccessProfile()
  const { salvar, atualizar, apagar } = useDocsComercial()
  const navigate = useNavigate()

  const [busca, setBusca] = useState('')
  const [filtro, setFiltro] = useState<StatusDiagnostico | 'todos'>('todos')
  const [criando, setCriando] = useState(false)

  const { data: diagnosticos } = useColecao<Diagnostico>('diagnosticos')

  const ordenados = useMemo(() => {
    const termo = busca.trim().toLowerCase()
    return [...(diagnosticos || [])]
      .filter((d) => filtro === 'todos' || d.status === filtro)
      .filter((d) => !termo || `${d.restaurante} ${d.decisor || ''}`.toLowerCase().includes(termo))
      .sort((a, b) => millis(b.atualizadoEm) - millis(a.atualizadoEm))
  }, [diagnosticos, filtro, busca])

  const porStatus = useMemo(() => {
    const contagem = new Map<string, number>()
    for (const d of diagnosticos || []) contagem.set(d.status, (contagem.get(d.status) || 0) + 1)
    return contagem
  }, [diagnosticos])

  const criar = async () => {
    if (!user || criando) return
    setCriando(true)
    try {
      const id = novoIdDoc()
      await salvar('diagnosticos', id, {
        id, restaurante: '', status: 'agendado' as StatusDiagnostico,
        criadoPor: user.id,
        criadoEm: agora(), atualizadoEm: agora(),
      })
      navigate(`/admin/comercial/diagnostico/${id}`)
    } catch {
      toast.error("Erro ao criar o diagnóstico")
      setCriando(false)
    }
  }

  const carregando = diagnosticos === null

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-3 flex-wrap">
        <p className="text-xs text-slate-400 flex-1 min-w-[260px]">
          A reunião de diagnóstico estruturada: cenário anotado ao vivo, projeção de
          crescimento e o diagnóstico com IA que recomenda a linha e prepara a proposta.
        </p>
        {isCommercialManager && <CerebroComercialDialog />}
        <Button onClick={criar} disabled={criando} className="h-10 rounded-xl font-bold text-xs">
          {criando ? <Loader2 className="w-4 h-4 mr-1.5 animate-spin" /> : <Plus className="w-4 h-4 mr-1.5" />}
          Novo diagnóstico
        </Button>
      </div>

      <div className="flex flex-col lg:flex-row gap-3">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
          <Input value={busca} onChange={(e) => setBusca(e.target.value)}
            placeholder="Buscar por restaurante ou decisor…" className="pl-9 rounded-xl h-11" />
        </div>
        <div className="flex flex-wrap gap-2">
          <FiltroChip ativo={filtro === 'todos'} onClick={() => setFiltro('todos')}
            rotulo={`Todos${diagnosticos?.length ? ` (${diagnosticos.length})` : ''}`} />
          {STATUS_DIAGNOSTICO.map((s) => {
            const n = porStatus.get(s.id) || 0
            if (!n && filtro !== s.id) return null
            return (
              <FiltroChip key={s.id} ativo={filtro === s.id} onClick={() => setFiltro(s.id)}
                rotulo={`${s.rotulo} (${n})`} />
            )
          })}
        </div>
      </div>

      {carregando ? (
        <div className="py-16 flex justify-center"><Loader2 className="w-6 h-6 animate-spin text-primary" /></div>
      ) : !ordenados.length ? (
        <Card className="border-none shadow-sm bg-white rounded-[2rem]">
          <CardContent className="py-16 text-center">
            <Stethoscope className="w-6 h-6 text-slate-300 mx-auto mb-3" />
            <p className="text-sm font-bold text-slate-700">
              {diagnosticos?.length ? 'Nada com esse filtro' : 'Nenhum diagnóstico ainda'}
            </p>
            <p className="text-xs text-slate-400 mt-1">
              {diagnosticos?.length ? 'Limpe a busca ou troque o status.' : 'Crie o primeiro antes da próxima reunião.'}
            </p>
          </CardContent>
        </Card>
      ) : ordenados.map((d) => {
        const ms = millis(d.atualizadoEm)
        const quando = ms ? new Date(ms) : undefined
        const notas = d.notas || notasDeCenarioLegado(d)
        return (
          <Card key={d.id} className="border-none shadow-sm bg-white rounded-[2rem]">
            <CardContent className="p-5 flex items-center gap-4 flex-wrap">
              <div className="min-w-0 flex-1">
                <p className="text-sm font-bold text-slate-800 truncate">
                  {d.restaurante || 'Sem nome'}
                  {d.decisor ? <span className="text-slate-400 font-normal"> · {d.decisor}</span> : null}
                </p>
                <p className="text-[11px] text-slate-400 flex items-center gap-1.5 flex-wrap">
                  {d.nivel && <span>{d.nivel}</span>}
                  {d.ia && (
                    <Badge variant="outline" className="text-[9px] font-black uppercase border-primary/30 text-primary">
                      diagnóstico IA
                    </Badge>
                  )}
                  {d.propostaId && (
                    <Badge variant="outline" className="text-[9px] font-black uppercase border-emerald-200 text-emerald-600">
                      <Presentation className="w-3 h-3 mr-1" /> proposta
                    </Badge>
                  )}
                  {quando ? <span>{tempoAtras(quando)}</span> : null}
                </p>
              </div>
              <Select value={d.status} onValueChange={async (v) => {
                try { await atualizar('diagnosticos', d.id, { status: v, atualizadoEm: agora() }) }
                catch { toast.error("Erro ao mudar status") }
              }}>
                <SelectTrigger className={cn(
                  "rounded-xl h-9 w-40 text-xs font-bold",
                  d.status === 'fechado' && "border-emerald-200 text-emerald-600",
                  d.status === 'perdido' && "border-slate-200 text-slate-400",
                )}><SelectValue /></SelectTrigger>
                <SelectContent>
                  {STATUS_DIAGNOSTICO.map((s) => (
                    <SelectItem key={s.id} value={s.id} className="text-xs">{s.rotulo}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Button variant="ghost" size="sm" className="h-9 rounded-xl text-xs font-bold"
                onClick={() => navigate(`/admin/comercial/diagnostico/${d.id}`)}>
                <FolderOpen className="w-3.5 h-3.5 mr-1.5" /> Abrir
              </Button>
              <Button variant="ghost" size="sm" className="h-9 rounded-xl text-xs font-bold text-slate-500"
                disabled={!notas}
                title={notas ? 'Baixa as notas em Word, com o nome do cliente' : 'Este diagnóstico ainda não tem notas'}
                onClick={() => {
                  baixarArquivo(htmlDasNotas({ restaurante: d.restaurante, decisor: d.decisor, notas: notas || '' }),
                    arquivoDasNotas(d.restaurante, d.decisor), 'application/msword')
                  toast.success("Notas baixadas", { description: arquivoDasNotas(d.restaurante, d.decisor) })
                }}>
                <FileDown className="w-3.5 h-3.5 mr-1.5" /> Notas
              </Button>
              <Button variant="ghost" size="sm"
                className="h-9 rounded-xl text-xs font-bold text-slate-400 hover:text-destructive"
                onClick={async () => {
                  try { await apagar('diagnosticos', d.id); toast.success("Diagnóstico apagado") }
                  catch { toast.error("Erro ao apagar") }
                }}>
                <Trash2 className="w-3.5 h-3.5" />
              </Button>
            </CardContent>
          </Card>
        )
      })}
    </div>
  )
}

function FiltroChip({ ativo, rotulo, onClick }: { ativo: boolean; rotulo: string; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick}
      className={cn(
        "text-xs font-bold px-3.5 py-2 rounded-full border transition-colors",
        ativo ? "bg-primary/10 border-primary/40 text-primary" : "border-slate-200 text-slate-400 hover:border-slate-300",
      )}>
      {rotulo}
    </button>
  )
}

// ---------------------------------------------------------------------------
// O cérebro comercial — commercial_script, linha id 'cerebro'
// ---------------------------------------------------------------------------

interface VersaoCerebro {
  versao: number
  conteudo: string
  atualizadoPor: string | null
  atualizadoEm: string
}

interface CerebroSalvo extends VersaoCerebro {
  versoes?: VersaoCerebro[]
}

/** Quantas versões anteriores ficam guardadas na própria linha. */
const VERSOES_GUARDADAS = 20

/**
 * O cérebro comercial — o método que a IA lê antes de cada diagnóstico (a
 * edge function commercial-diagnosis-ai lê direto do banco). Só Owner/Admin
 * veem o botão e editam (o RLS de commercial_script também barra o resto).
 * As últimas versões ficam guardadas em `versoes`.
 */
function CerebroComercialDialog() {
  const { user } = useAuth()
  const qc = useQueryClient()
  const [aberto, setAberto] = useState(false)
  const [texto, setTexto] = useState<string | null>(null)
  const [salvando, setSalvando] = useState(false)

  // só lê com o diálogo aberto — a lista é a aba padrão do Comercial e o
  // método pode ter dezenas de KB que ninguém usa fora daqui
  const { data: cerebro, isLoading } = useQuery({
    queryKey: ['commercial-script', 'cerebro'],
    enabled: aberto && !!user?.id,
    queryFn: async (): Promise<CerebroSalvo | null> => {
      const { data, error } = await (supabase as any)
        .from('commercial_script')
        .select('content')
        .eq('id', 'cerebro')
        .maybeSingle()
      if (error) throw error
      return (data?.content as CerebroSalvo | undefined) ?? null
    },
  })

  const vigente = cerebro?.conteudo || CEREBRO_COMERCIAL_SEED
  const conteudo = texto ?? vigente

  const salvar = async () => {
    if (!user) return
    setSalvando(true)
    try {
      const novaVersao = (cerebro?.versao || 0) + 1
      const atual: VersaoCerebro = {
        versao: novaVersao, conteudo,
        atualizadoPor: user.id, atualizadoEm: new Date().toISOString(),
      }
      const versoes = [...(cerebro?.versoes || []), atual].slice(-VERSOES_GUARDADAS)
      const { data, error } = await (supabase as any)
        .from('commercial_script')
        .upsert({ id: 'cerebro', content: { ...atual, versoes }, updated_by: user.id })
        .select('id')
      if (error) throw error
      // RLS barrando o UPDATE não dá erro: volta 0 linhas.
      if (!data?.length) throw new Error('sem permissão')
      await qc.invalidateQueries({ queryKey: ['commercial-script', 'cerebro'] })
      toast.success("Cérebro comercial atualizado", { description: `Versão ${novaVersao} — vale a partir do próximo diagnóstico.` })
      setAberto(false)
      setTexto(null)
    } catch (e) {
      toast.error("Erro ao salvar", {
        description: (e as Error)?.message === 'sem permissão' ? "Só Owner e Admin editam o método." : (e as Error)?.message,
      })
    } finally {
      setSalvando(false)
    }
  }

  return (
    <>
      <Button variant="outline" onClick={() => setAberto(true)} className="h-10 rounded-xl font-bold text-xs">
        <Brain className="w-4 h-4 mr-1.5" /> Cérebro comercial
      </Button>
      <Dialog open={aberto} onOpenChange={(o) => { setAberto(o); if (!o) setTexto(null) }}>
        <DialogContent className="rounded-3xl max-w-3xl max-h-[90vh] flex flex-col">
          <DialogHeader>
            <DialogTitle className="text-base">Cérebro comercial</DialogTitle>
          </DialogHeader>
          <p className="text-xs text-slate-400">
            O método que a IA lê antes de cada diagnóstico: SPIN, os 7 níveis, regras de
            recomendação, negociação e objeções. Edite à vontade — as últimas {VERSOES_GUARDADAS} versões ficam guardadas.
            {cerebro?.versao ? ` Versão atual: ${cerebro.versao}.` : ' Ainda no texto padrão.'}
          </p>
          {isLoading ? (
            <div className="py-16 flex justify-center"><Loader2 className="w-6 h-6 animate-spin text-primary" /></div>
          ) : (
            <Textarea value={conteudo} onChange={(e) => setTexto(e.target.value)}
              className="rounded-xl text-xs font-mono flex-1 min-h-[50vh]" />
          )}
          <DialogFooter>
            <Button onClick={salvar} disabled={salvando || isLoading || conteudo === vigente || !conteudo.trim()}
              className="h-10 rounded-xl font-bold text-xs">
              {salvando ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <Save className="w-4 h-4 mr-2" />}
              Salvar nova versão
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  )
}

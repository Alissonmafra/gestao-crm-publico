import { useCallback, useEffect, useRef, useState } from "react"
import { toast } from "sonner"
import { Loader2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { ColarTranscricaoDialog } from "@/components/comercial/ColarTranscricao"
import { useAccessProfile } from "@/hooks/useAccessProfile"
import { useAuth } from "@/hooks/useAuth"
import {
  buscarReuniao, pedirReunioes, useConfigReunioes, useRecarregarReunioes, type GrupoDoMeet,
} from "@/hooks/useCommercialMeetings"
import { cn } from "@/lib/utils"

const quando = (iso?: string) => {
  if (!iso) return ''
  const d = new Date(iso)
  return isNaN(d.getTime()) ? '' : d.toLocaleString('pt-BR', { weekday: 'short', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })
}

/**
 * Espera o servidor terminar de resumir a reunião `id` (a função responde na
 * hora e resume em segundo plano). Sem Realtime: consulta a cada 4 s, por até
 * 8 minutos.
 */
export function useAguardarReuniao(aoTerminar: (id: string, ok: boolean, erro?: string) => void) {
  const [id, setId] = useState<string | null>(null)
  const cb = useRef(aoTerminar); cb.current = aoTerminar
  const recarregar = useRecarregarReunioes()
  useEffect(() => {
    if (!id) return
    let parar = false
    const inicio = Date.now()
    const olhar = async () => {
      if (parar) return
      try {
        const r = await buscarReuniao(id)
        if (parar) return
        if (r && r.status !== 'processando') {
          parar = true
          setId(null)
          recarregar()
          if (r.status === 'processada') cb.current(id, true)
          else cb.current(id, false, r.erro || 'A reunião não pôde ser resumida.')
          return
        }
      } catch { /* tenta de novo no próximo ciclo */ }
      if (Date.now() - inicio > 8 * 60_000) {
        parar = true
        setId(null)
        cb.current(id, false, 'Está demorando mais que o normal. Confira a lista daqui a pouco.')
      }
    }
    const timer = setInterval(olhar, 4000)
    olhar()
    return () => { parar = true; clearInterval(timer) }
  }, [id, recarregar])
  return { aguardando: id, aguardar: setId }
}

const PERIODOS = [14, 30, 60]

type Listagem = { conta: string; dias: number; cortado: boolean; reunioes: GrupoDoMeet[] }

/**
 * O que a regra do título deixou passar: lista as reuniões do Meet e processa
 * a escolhida como comercial. Período de até 60 dias; o gestor do Comercial
 * escolhe também de que conta (entre as configuradas) ler.
 */
export function BuscarReunioesNoMeet({ aberto, onFechar, onProcessada }: { aberto: boolean; onFechar: () => void; onProcessada: (id: string) => void }) {
  const { isCommercialManager } = useAccessProfile()
  const { user } = useAuth()
  const { data: config } = useConfigReunioes()
  const [dias, setDias] = useState(14)
  const [conta, setConta] = useState('')
  const [listagem, setListagem] = useState<Listagem | null>(null)
  const [erro, setErro] = useState<string | null>(null)
  const [lendo, setLendo] = useState(false)
  const [pedindo, setPedindo] = useState<string | null>(null)
  const pedidoAtual = useRef(0)

  const { aguardando, aguardar } = useAguardarReuniao((id, ok, msg) => {
    if (ok) { toast.success("Reunião resumida"); onProcessada(id) }
    else toast.error("Não deu para processar", { description: msg })
  })

  const buscar = useCallback(async (d: number, c: string) => {
    const n = ++pedidoAtual.current
    setLendo(true); setErro(null); setListagem(null)
    try {
      const r = await pedirReunioes<Listagem>({ acao: 'listar', dias: d, ...(c ? { conta: c } : {}) })
      if (n === pedidoAtual.current) setListagem(r)
    } catch (e) {
      if (n === pedidoAtual.current) setErro(e instanceof Error ? e.message : 'Não deu para buscar.')
    } finally {
      if (n === pedidoAtual.current) setLendo(false)
    }
  }, [])

  useEffect(() => {
    if (!aberto) { pedidoAtual.current++; setListagem(null); setErro(null); setLendo(false); return }
    buscar(dias, conta)
  }, [aberto])   // eslint-disable-line react-hooks/exhaustive-deps

  const processar = async (g: GrupoDoMeet) => {
    setPedindo(g.id)
    try {
      const r = await pedirReunioes<{ id: string }>({
        acao: 'processar', registros: g.registros, titulo: g.titulo, inicio: g.inicio,
        ...(listagem?.conta && listagem.conta !== user?.email?.toLowerCase() ? { conta: listagem.conta } : {}),
      })
      aguardar(r.id)
    } catch (e) {
      toast.error("Não deu para processar", { description: e instanceof Error ? e.message : undefined })
    } finally { setPedindo(null) }
  }

  const ocupado = !!aguardando || !!pedindo
  const outrasContas = (config?.contas || []).filter((c) => c !== user?.email?.toLowerCase())

  return (
    <Dialog open={aberto} onOpenChange={(o) => { if (!o && !ocupado) onFechar() }}>
      <DialogContent className="rounded-3xl sm:max-w-2xl max-h-[85vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Reuniões do Meet</DialogTitle>
          <DialogDescription>
            Entram sozinhas as que têm {(config?.padroes || ['& Sua Agência']).map((p) => `"${p}"`).join(' ou ')} no título. Se uma reunião de venda ficou de fora (a R1, por exemplo), processe aqui.
          </DialogDescription>
        </DialogHeader>
        <div className="flex flex-wrap items-end gap-2">
          <div className="flex rounded-xl border border-slate-200 p-0.5">
            {PERIODOS.map((d) => (
              <button key={d} type="button" disabled={ocupado} onClick={() => { setDias(d); buscar(d, conta) }}
                className={cn("px-3 py-1.5 rounded-lg text-xs font-bold", dias === d ? "bg-slate-900 text-white" : "text-slate-500")}>
                {d} dias
              </button>
            ))}
          </div>
          {isCommercialManager && outrasContas.length > 0 && (
            <select value={conta} disabled={ocupado} aria-label="Agenda de qual conta"
              onChange={(e) => { setConta(e.target.value); buscar(dias, e.target.value) }}
              className="h-9 rounded-xl border border-slate-200 bg-white px-2 text-xs font-bold text-slate-600">
              <option value="">Minha agenda</option>
              {outrasContas.map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
          )}
        </div>
        {lendo ? (
          <p className="text-xs text-slate-400 flex items-center gap-2 py-6"><Loader2 className="w-4 h-4 animate-spin" /> Lendo a agenda e o Meet… leva uns 20 segundos.</p>
        ) : erro ? (
          <p className="text-xs text-red-600 bg-red-50 rounded-xl px-3 py-2">{erro}</p>
        ) : listagem ? (
          <div className="space-y-1.5">
            <p className="text-[11px] text-slate-400">Agenda de {listagem.conta}, últimos {listagem.dias || dias} dias{listagem.cortado ? '. A agenda tem reuniões demais: a lista mostra as mais recentes.' : '.'}</p>
            {listagem.reunioes.map((g) => (
              <div key={g.id} className={cn("flex flex-wrap items-center gap-3 rounded-xl border border-slate-100 px-3 py-2", g.status !== 'pronta' && "opacity-50")}>
                <span className="text-[11px] font-bold text-slate-400 tabular-nums w-28 shrink-0">{quando(g.inicio)}</span>
                <p className="text-xs font-bold text-slate-700 flex-1 min-w-[140px] truncate" title={g.titulo}>{g.titulo}</p>
                {g.noModulo ? (
                  <span className="text-[10px] font-black uppercase text-emerald-600">Já está no módulo</span>
                ) : g.status === 'pronta' ? (
                  <Button size="sm" className="h-8 rounded-lg text-xs font-bold" disabled={ocupado} onClick={() => processar(g)}>
                    {pedindo === g.id || aguardando === g.id ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : 'Processar'}
                  </Button>
                ) : (
                  <span className="text-[10px] font-black uppercase text-slate-400">{g.status === 'sem-transcricao' ? 'Sem transcrição: cole o texto' : g.status === 'em-andamento' ? 'Acontecendo' : 'Gerando transcrição'}</span>
                )}
              </div>
            ))}
            {!listagem.reunioes.length && <p className="text-xs text-slate-400">Nenhuma reunião no período.</p>}
            {aguardando && <p className="text-[11px] text-slate-400 pt-2">Resumindo em SPIN… leva cerca de um minuto.</p>}
          </div>
        ) : null}
      </DialogContent>
    </Dialog>
  )
}

/**
 * Reunião sem transcrição automática (WhatsApp, fora do Meet): cola o texto e
 * ele passa pelo mesmo resumo SPIN. Avisa quando a reunião nova está pronta.
 */
export function ColarReuniaoComercial({ aberto, onFechar, onPronta, tituloPadrao, titulo }: {
  aberto: boolean
  onFechar: () => void
  onPronta: (id: string) => void
  tituloPadrao?: string
  /** Título do diálogo — a IA classifica sozinha se é venda ou reunião de rotina com cliente. */
  titulo?: string
}) {
  const { aguardando, aguardar } = useAguardarReuniao((id, ok, msg) => {
    if (ok) { toast.success("Transcrição resumida"); onPronta(id) }
    else toast.error("Não deu para resumir", { description: msg })
  })
  return (
    <>
      {aguardando && <p className="text-[11px] text-primary flex items-center gap-1.5"><Loader2 className="w-3 h-3 animate-spin" /> Resumindo a transcrição colada… cerca de um minuto.</p>}
      <ColarTranscricaoDialog aberto={aberto} onFechar={onFechar} titulo={titulo || "Colar transcrição de reunião comercial"} tituloPadrao={tituloPadrao}
        onEnviar={async ({ titulo, data, texto }) => {
          const r = await pedirReunioes<{ id: string }>({ acao: 'colar', titulo, data, texto })
          aguardar(r.id)
        }} />
    </>
  )
}

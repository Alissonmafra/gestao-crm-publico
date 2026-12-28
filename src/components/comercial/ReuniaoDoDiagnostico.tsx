import { useMemo, useState } from "react"
import { Link } from "react-router-dom"
import { toast } from "sonner"
import { Loader2, RefreshCw, ChevronDown, ExternalLink, CheckCircle2, X, Search, ClipboardPaste, Plus } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { SpinResumo, SeloTemperatura } from "@/components/comercial/SpinResumo"
import { BuscarReunioesNoMeet, ColarReuniaoComercial } from "@/components/comercial/BuscarReunioesMeet"
import {
  buscarReuniao, pedirReunioes, useRecarregarReunioes, useReunioesComerciais,
} from "@/hooks/useCommercialMeetings"
import {
  ORDEM_PAPEL, ROTULO_PAPEL, ROTULO_TIPO, camposDosVinculos, provavelDoLead, reunioesDoDiagnostico, vincular,
  type PapelReuniao, type ReuniaoComercial, type ReuniaoNoDiagnostico, type ReuniaoVinculada,
} from "@/lib/comercial/reunioes"
import type { Diagnostico } from "@/lib/comercial/diagnostico"
import { cn } from "@/lib/utils"

const quando = (iso?: string) => {
  if (!iso) return ''
  const d = new Date(iso)
  return isNaN(d.getTime()) ? '' : d.toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })
}

/** Quantas reuniões a lista carrega de cada vez (a busca filtra dentro delas). */
const PASSO = 80

export type CamposReunioesDiagnostico = {
  reunioesComerciais: ReuniaoVinculada[]
  /** Legado: a R1 (ou a primeira), para quem ainda lê só este campo. null = nenhuma. */
  reuniaoComercial: ReuniaoNoDiagnostico | null
}

/**
 * As reuniões do lead dentro do diagnóstico: a R1 (diagnóstico), a R2
 * (proposta) e os retornos, cada uma com o seu papel. O RESUMO SPIN de todas
 * entra no diagnóstico com IA, R1 primeiro. A transcrição inteira fica no
 * módulo Reuniões comerciais.
 *
 * A gravação passa pela ficha (`onMudar`), que já tem autosave: assim o
 * estado local da ficha (que a IA lê) e o banco andam juntos.
 */
export function ReuniaoDoDiagnostico({ diag, onMudar }: { diag: Diagnostico; onMudar: (campos: CamposReunioesDiagnostico) => void }) {
  const [escolhendo, setEscolhendo] = useState(false)
  const [abertos, setAbertos] = useState<Record<string, boolean>>({})
  const [sincronizando, setSincronizando] = useState(false)
  const [quantas, setQuantas] = useState(PASSO)
  const [busca, setBusca] = useState('')
  const [noMeet, setNoMeet] = useState(false)
  const [colando, setColando] = useState(false)
  const recarregar = useRecarregarReunioes()

  const vinculadas = useMemo(() => reunioesDoDiagnostico(diag), [diag])
  const mostrarLista = escolhendo || !vinculadas.length

  const { data: reunioes, isLoading } = useReunioesComerciais(quantas, { enabled: mostrarLista })

  // As do lead primeiro; depois as mais recentes. A busca olha título, lead e restaurante.
  const opcoes = useMemo(() => {
    const t = busca.trim().toLowerCase()
    return (reunioes || [])
      .filter((r) => !r.ignorada)
      .filter((r) => !t || `${r.titulo} ${r.lead?.restaurante || ''} ${r.lead?.nome || ''}`.toLowerCase().includes(t))
      .map((r) => ({ r, provavel: provavelDoLead(r, diag.restaurante, diag.decisor) }))
      .sort((a, b) => Number(b.provavel) - Number(a.provavel))
  }, [reunioes, diag.restaurante, diag.decisor, busca])

  const gravar = (lista: ReuniaoVinculada[], aviso?: string) => {
    onMudar(camposDosVinculos(lista))
    if (aviso) toast.success(aviso, { description: "O resumo SPIN entra no diagnóstico com IA." })
  }

  const usar = (r: ReuniaoComercial) => {
    gravar(vincular(vinculadas, r), "Reunião vinculada")
    setEscolhendo(false)
    setAbertos((a) => ({ ...a, [r.id]: true }))
  }
  const trocarPapel = (id: string, papel: PapelReuniao) => gravar(vinculadas.map((v) => (v.id === id ? { ...v, papel } : v)))
  const desvincular = (id: string) => gravar(vinculadas.filter((v) => v.id !== id))

  /** A reunião nova (do Meet ou colada) entra direto como vinculada quando ficar pronta. */
  const usarPeloId = async (id: string) => {
    // a lista carrega só as mais recentes: uma R1 antiga recém-processada vem pelo id
    let r = (reunioes || []).find((x) => x.id === id && x.status === 'processada')
    if (!r) {
      try { r = (await buscarReuniao(id)) || undefined } catch { /* cai no aviso */ }
    }
    if (r && r.status === 'processada') { usar(r); return }
    toast("Reunião pronta", { description: "Procure na lista de reuniões e clique em \"Usar esta\"." })
  }

  const sincronizar = async () => {
    setSincronizando(true)
    try {
      const r = await pedirReunioes<{ vistas: number; aResumir: number }>({ acao: 'sincronizar' })
      toast.success("Reuniões atualizadas", {
        description: `${r.vistas || 0} reunião(ões) comercial(is) nos últimos 3 dias · ${r.aResumir || 0} sendo resumida(s) agora.`,
      })
      await recarregar()
    } catch (e) {
      toast.error("Não deu para atualizar", { description: e instanceof Error ? e.message : undefined })
    } finally { setSincronizando(false) }
  }

  const papeisFaltando = ORDEM_PAPEL.filter((p) => p !== 'retorno' && !vinculadas.some((v) => v.papel === p))

  return (
    <div className="space-y-4">
      {vinculadas.map((v) => (
        <div key={v.id} className="rounded-2xl border border-emerald-100 bg-emerald-50/40 p-4 space-y-3">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="text-sm font-bold text-slate-800 flex items-center gap-1.5 flex-wrap">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" /> {v.titulo}
                <SeloTemperatura t={v.temperatura} />
              </p>
              <p className="text-[11px] text-slate-500 mt-0.5 flex flex-wrap items-center gap-1.5">
                <select value={v.papel} onChange={(e) => trocarPapel(v.id, e.target.value as PapelReuniao)} aria-label="Papel da reunião"
                  className="rounded-md border border-emerald-200 bg-white px-1.5 py-0.5 text-[11px] font-bold text-emerald-800">
                  {ORDEM_PAPEL.map((p) => <option key={p} value={p}>{ROTULO_PAPEL[p]}</option>)}
                </select>
                {quando(v.inicio)}{v.tipo ? ` · a IA leu como ${ROTULO_TIPO[v.tipo].toLowerCase()}` : ''}
              </p>
            </div>
            <div className="flex items-center gap-1">
              <Button variant="ghost" size="sm" className="h-8 rounded-lg text-xs font-bold text-slate-500" onClick={() => setAbertos((a) => ({ ...a, [v.id]: !a[v.id] }))}>
                {abertos[v.id] ? 'Esconder' : 'Ver resumo'} <ChevronDown className={cn("w-3.5 h-3.5 ml-1 transition-transform", abertos[v.id] && "rotate-180")} />
              </Button>
              <Button variant="ghost" size="sm" className="h-8 rounded-lg text-xs font-bold text-slate-500" asChild>
                <Link to={`/admin/comercial/reunioes?id=${encodeURIComponent(v.id)}`} target="_blank" rel="noopener noreferrer">
                  <ExternalLink className="w-3.5 h-3.5 mr-1" /> Reunião completa
                </Link>
              </Button>
              <Button variant="ghost" size="icon" className="h-8 w-8 rounded-lg text-slate-300 hover:text-rose-500" title="Desvincular" aria-label="Desvincular" onClick={() => desvincular(v.id)}>
                <X className="w-3.5 h-3.5" />
              </Button>
            </div>
          </div>
          {abertos[v.id] && <SpinResumo r={v} compacto />}
        </div>
      ))}

      {!!vinculadas.length && !escolhendo && (
        <Button variant="outline" size="sm" className="h-9 rounded-xl text-xs font-bold" onClick={() => setEscolhendo(true)}>
          <Plus className="w-3.5 h-3.5 mr-1" /> Vincular outra reunião{papeisFaltando.length ? ` (falta ${papeisFaltando.join(' e ')})` : ''}
        </Button>
      )}

      {mostrarLista && (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-xs text-slate-500 max-w-xl">
              As reuniões de venda chegam resumidas em SPIN no módulo{' '}
              <Link to="/admin/comercial/reunioes" className="font-bold text-primary hover:underline">Reuniões comerciais</Link>.
              Vincule a R1 (diagnóstico), a R2 (proposta) e os retornos deste lead.
            </p>
            <div className="flex flex-wrap items-center gap-1.5">
              {!!vinculadas.length && <Button variant="ghost" size="sm" className="h-9 rounded-xl text-xs text-slate-400" onClick={() => setEscolhendo(false)}>Cancelar</Button>}
              <Button variant="outline" size="sm" className="h-9 rounded-xl text-xs font-bold" onClick={() => setNoMeet(true)} title="A reunião não entrou sozinha? Busque no Meet, até 60 dias">
                <Search className="w-3.5 h-3.5 mr-1.5" /> Buscar no Meet
              </Button>
              <Button variant="outline" size="sm" className="h-9 rounded-xl text-xs font-bold" onClick={() => setColando(true)} title="Reunião pelo WhatsApp ou sem transcrição: cole o texto">
                <ClipboardPaste className="w-3.5 h-3.5 mr-1.5" /> Colar transcrição
              </Button>
              <Button variant="outline" size="sm" className="h-9 rounded-xl text-xs font-bold" onClick={sincronizar} disabled={sincronizando}
                title="Acabou a reunião agora? Lê o Meet sem esperar a rodada da hora">
                {sincronizando ? <Loader2 className="w-3.5 h-3.5 mr-1.5 animate-spin" /> : <RefreshCw className="w-3.5 h-3.5 mr-1.5" />}
                {sincronizando ? 'Lendo o Meet…' : 'Acabou agora? Atualizar'}
              </Button>
            </div>
          </div>
          <Input value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Buscar pelo título, lead ou restaurante" className="rounded-xl h-9 text-xs max-w-sm" />
          {isLoading && !reunioes ? (
            <div className="py-6 flex justify-center"><Loader2 className="w-5 h-5 animate-spin text-primary" /></div>
          ) : !opcoes.length ? (
            <p className="text-xs text-slate-400 bg-slate-50 rounded-xl px-4 py-6 text-center">
              {busca ? 'Nada com esse nome nas reuniões carregadas.' : 'Nenhuma reunião comercial ainda.'} Se a reunião não entrou, use &quot;Buscar no Meet&quot; ou &quot;Colar transcrição&quot;.
            </p>
          ) : (
            <div className="space-y-1.5 max-h-[24rem] overflow-y-auto pr-1">
              {opcoes.map(({ r, provavel }) => {
                const pronta = r.status === 'processada'
                const ja = vinculadas.some((v) => v.id === r.id)
                return (
                  <div key={r.id} className={cn("flex flex-wrap items-center gap-3 rounded-xl border px-3.5 py-2.5",
                    provavel ? "border-primary/30 bg-primary/[0.03]" : "border-slate-100", !pronta && "opacity-60")}>
                    <span className="text-[11px] font-bold text-slate-400 tabular-nums w-24 shrink-0">{quando(r.inicio)}</span>
                    <div className="flex-1 min-w-[160px]">
                      <p className="text-xs font-bold text-slate-700 truncate" title={r.titulo}>
                        {r.titulo}
                        {r.tipo && <span className="ml-1.5 text-[10px] font-bold text-slate-400">{ROTULO_TIPO[r.tipo]}</span>}
                        {provavel && <span className="ml-1.5 text-[10px] font-black uppercase text-primary">provável</span>}
                      </p>
                      {pronta && r.resumo && <p className="text-[11px] text-slate-400 truncate">{r.resumo}</p>}
                    </div>
                    {pronta ? <SeloTemperatura t={r.temperatura} /> : (
                      <span className="text-[9px] font-black uppercase text-slate-400 inline-flex items-center gap-1">
                        {r.status === 'processando' && <Loader2 className="w-2.5 h-2.5 animate-spin" />}
                        {r.status === 'sem-transcricao' ? 'Sem transcrição' : r.status === 'em-andamento' ? 'Acontecendo'
                          : r.status === 'erro' ? 'Erro' : r.status === 'processando' ? 'Resumindo' : 'Transcrevendo'}
                      </span>
                    )}
                    <Button size="sm" disabled={!pronta || ja} className="h-8 rounded-lg text-xs font-bold" onClick={() => usar(r)}>
                      {ja ? 'Vinculada' : 'Usar esta'}
                    </Button>
                  </div>
                )
              })}
              {(reunioes || []).length >= quantas && (
                <Button variant="ghost" size="sm" className="w-full h-9 rounded-xl text-xs font-bold text-slate-500" onClick={() => setQuantas((n) => n + PASSO)}>
                  Carregar reuniões mais antigas
                </Button>
              )}
            </div>
          )}
        </div>
      )}

      <BuscarReunioesNoMeet aberto={noMeet} onFechar={() => setNoMeet(false)} onProcessada={(id) => { setNoMeet(false); usarPeloId(id) }} />
      <ColarReuniaoComercial aberto={colando} onFechar={() => setColando(false)} onPronta={usarPeloId}
        tituloPadrao={[diag.restaurante, diag.decisor].filter(Boolean).join(' · ')} />

      {/* legado: transcrição crua importada pelo desenho anterior do Hub */}
      {!vinculadas.length && diag.reuniao && (
        <p className="text-[11px] text-slate-400">
          Este diagnóstico veio do Hub com uma transcrição importada pelo jeito antigo ({diag.reuniao.titulo || 'sem título'}); o texto dela não foi trazido para cá. Vincule a reunião daqui para o resumo entrar no diagnóstico com IA.
        </p>
      )}
    </div>
  )
}

import { useEffect, useState } from "react"
import {
  BookOpenCheck, Check, CheckCircle2, ExternalLink, Lightbulb, Loader2, MessageCircleWarning, Pencil,
  Plus, Quote, Search, ShieldAlert, ShieldCheck, ShieldX, Trash2,
} from "lucide-react"
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { Button } from "@/components/ui/button"
import { useAccessProfile } from "@/hooks/useAccessProfile"
import { useCommercialScript, useSaveCommercialScript } from "@/hooks/useCommercialScript"
import {
  filtrarObjecoes, roteiroEfetivo, type CartaoObjecao, type FaseRoteiro, type RegrasConcessao, type RoteiroCloser,
} from "@/lib/comercial/roteiro"
import { cn } from "@/lib/utils"

export type AbaRoteiro = 'roteiro' | 'objecoes' | 'concessoes' | 'notas'

const linhas = (s: string) => s.split('\n').map((x) => x.trim()).filter(Boolean)
const idNovo = () => Math.random().toString(36).slice(2, 10)

function useRoteiro() {
  const { data, isLoading } = useCommercialScript()
  const { isCommercialManager } = useAccessProfile()
  return { roteiro: data ?? roteiroEfetivo(null), hasLoaded: !isLoading, admin: isCommercialManager }
}

/**
 * O roteiro do closer: etapas da reunião (checklist), cartões de objeção e
 * regras de concessão. `chave` identifica a reunião (o id do diagnóstico)
 * para o checklist lembrar o que já foi feito nela — fica só neste navegador.
 */
export function PainelRoteiro({ abaInicial = 'roteiro', faseInicial = 'diagnostico', chave }: {
  abaInicial?: AbaRoteiro
  faseInicial?: FaseRoteiro['id']
  chave?: string
}) {
  const { roteiro, hasLoaded, admin } = useRoteiro()
  const salvarRoteiro = useSaveCommercialScript()
  const [aba, setAba] = useState<AbaRoteiro>(abaInicial)
  const [editando, setEditando] = useState(false)
  const [rascunho, setRascunho] = useState<RoteiroCloser | null>(null)

  useEffect(() => { setAba(abaInicial) }, [abaInicial])

  const atual = editando && rascunho ? rascunho : roteiro

  const salvar = async () => {
    if (!rascunho) return
    try {
      await salvarRoteiro.mutateAsync(rascunho)
      setEditando(false); setRascunho(null)
    } catch { /* o toast de erro já saiu */ }
  }

  if (!hasLoaded) return <div className="py-16 flex justify-center"><Loader2 className="w-6 h-6 animate-spin text-primary" /></div>

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2 flex-wrap">
        <div className="flex items-center gap-0.5 rounded-full bg-slate-100 p-0.5" role="tablist">
          {([
            ['roteiro', 'Roteiro'],
            ['objecoes', 'Objeções'],
            ['concessoes', 'Concessões'],
            ['notas', 'Notas'],
          ] as const).map(([v, r]) => (
            <button key={v} type="button" role="tab" aria-selected={aba === v} onClick={() => setAba(v)}
              className={cn("h-8 px-3.5 rounded-full text-xs font-bold transition-colors",
                aba === v ? "bg-white text-primary shadow-sm" : "text-slate-500 hover:text-slate-700")}>
              {r}
            </button>
          ))}
        </div>
        {admin && !editando && (
          <button type="button" onClick={() => { setRascunho(JSON.parse(JSON.stringify(roteiro))); setEditando(true) }}
            className="ml-auto h-8 px-3 rounded-full text-xs font-bold text-slate-500 hover:text-primary inline-flex items-center gap-1.5">
            <Pencil className="w-3.5 h-3.5" /> Editar
          </button>
        )}
        {editando && (
          <div className="ml-auto flex items-center gap-1.5">
            <button type="button" onClick={() => { setEditando(false); setRascunho(null) }}
              className="h-8 px-3 rounded-full text-xs font-bold text-slate-500 hover:text-slate-700">Cancelar</button>
            <Button size="sm" onClick={salvar} disabled={salvarRoteiro.isPending} className="h-8 rounded-full text-xs font-bold">
              {salvarRoteiro.isPending ? <Loader2 className="w-3.5 h-3.5 mr-1.5 animate-spin" /> : <Check className="w-3.5 h-3.5 mr-1.5" />} Salvar
            </Button>
          </div>
        )}
      </div>

      {aba === 'roteiro' && (
        <AbaEtapas fases={atual.fases} faseInicial={faseInicial} chave={chave}
          editando={editando} onMudar={(fases) => setRascunho((r) => (r ? { ...r, fases } : r))} />
      )}
      {aba === 'objecoes' && (
        <AbaObjecoes cartoes={atual.objecoes}
          editando={editando} onMudar={(objecoes) => setRascunho((r) => (r ? { ...r, objecoes } : r))} />
      )}
      {aba === 'concessoes' && (
        <AbaConcessoes regras={atual.concessoes}
          editando={editando} onMudar={(concessoes) => setRascunho((r) => (r ? { ...r, concessoes } : r))} />
      )}
      {aba === 'notas' && (
        <AbaNotas frasesSoltas={atual.frasesSoltas} notas={atual.notas} editando={editando}
          onMudarFrases={(frasesSoltas) => setRascunho((r) => (r ? { ...r, frasesSoltas } : r))}
          onMudarNotas={(notas) => setRascunho((r) => (r ? { ...r, notas } : r))} />
      )}
    </div>
  )
}

// ---------------------------------------------------------------------------
// Etapas
// ---------------------------------------------------------------------------

function AbaEtapas({ fases, faseInicial, chave, editando, onMudar }: {
  fases: FaseRoteiro[]
  faseInicial: FaseRoteiro['id']
  chave?: string
  editando: boolean
  onMudar: (f: FaseRoteiro[]) => void
}) {
  const [faseId, setFaseId] = useState<FaseRoteiro['id']>(faseInicial)
  const fase = fases.find((f) => f.id === faseId) || fases[0]
  const chaveLocal = `roteiro-closer:${chave || 'livre'}`
  const [feitos, setFeitos] = useState<Record<string, boolean>>({})

  useEffect(() => {
    try { setFeitos(JSON.parse(localStorage.getItem(chaveLocal) || '{}')) } catch { setFeitos({}) }
  }, [chaveLocal])

  const marcar = (k: string) => {
    const novo = { ...feitos, [k]: !feitos[k] }
    setFeitos(novo)
    try { localStorage.setItem(chaveLocal, JSON.stringify(novo)) } catch { /* modo privado */ }
  }

  if (!fase) return null
  const total = fase.etapas.reduce((s, e) => s + e.itens.length, 0)
  const marcados = fase.etapas.reduce((s, e) => s + e.itens.filter((_, i) => feitos[`${fase.id}:${e.id}:${i}`]).length, 0)

  const mudarEtapa = (idx: number, parcial: Partial<FaseRoteiro['etapas'][number]>) =>
    onMudar(fases.map((f) => (f.id !== fase.id ? f : { ...f, etapas: f.etapas.map((e, i) => (i === idx ? { ...e, ...parcial } : e)) })))

  return (
    <div className="space-y-3">
      <div className="flex items-center gap-2 flex-wrap">
        {fases.map((f) => (
          <button key={f.id} type="button" onClick={() => setFaseId(f.id)}
            className={cn("h-8 px-3.5 rounded-full border text-xs font-bold transition-colors",
              f.id === fase.id ? "bg-primary/10 border-primary/40 text-primary" : "border-slate-200 text-slate-400 hover:text-slate-600")}>
            {f.titulo}
          </button>
        ))}
        {!editando && (
          <span className="ml-auto text-[11px] text-slate-400 flex items-center gap-2">
            {marcados} de {total}
            {marcados > 0 && (
              <button type="button" className="font-bold hover:text-slate-600"
                onClick={() => {
                  const novo = Object.fromEntries(Object.entries(feitos).filter(([k]) => !k.startsWith(`${fase.id}:`)))
                  setFeitos(novo)
                  try { localStorage.setItem(chaveLocal, JSON.stringify(novo)) } catch { /* modo privado */ }
                }}>limpar</button>
            )}
          </span>
        )}
      </div>

      {fase.etapas.map((e, idx) => (
        <div key={e.id} className="rounded-2xl border border-slate-100 bg-white p-4">
          {editando ? (
            <div className="space-y-2">
              <Input value={e.titulo} onChange={(ev) => mudarEtapa(idx, { titulo: ev.target.value })} className="h-9 rounded-xl font-bold text-sm" />
              <Input value={e.objetivo} onChange={(ev) => mudarEtapa(idx, { objetivo: ev.target.value })} placeholder="Objetivo da etapa" className="h-9 rounded-xl text-xs" />
              <Textarea rows={Math.max(3, e.itens.length + 1)} value={e.itens.join('\n')}
                onChange={(ev) => mudarEtapa(idx, { itens: ev.target.value.split('\n') })}
                onBlur={(ev) => mudarEtapa(idx, { itens: linhas(ev.target.value) })}
                className="rounded-xl text-xs" />
              <p className="text-[10px] text-slate-400">Um item por linha.</p>
              <Input value={e.postura || ''} onChange={(ev) => mudarEtapa(idx, { postura: ev.target.value })} placeholder="Postura (opcional)" className="h-9 rounded-xl text-xs" />
              <CampoLista rotulo="Falas prontas (uma por linha)" valor={e.falas || []} onMudar={(falas) => mudarEtapa(idx, { falas })} />
              <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-400">Portão (condição para avançar)</label>
              <Textarea rows={2} value={e.portao || ''} onChange={(ev) => mudarEtapa(idx, { portao: ev.target.value })} className="rounded-xl text-xs" />
            </div>
          ) : (
            <>
              <h4 className="font-bold text-sm text-slate-900">{idx + 1}. {e.titulo}</h4>
              <p className="text-[11px] text-slate-400">{e.objetivo}</p>
              {e.postura && <p className="text-[11px] text-primary/80 font-semibold mt-0.5">Postura: {e.postura}</p>}
              <div className="mb-2" />
              <ul className="space-y-1.5">
                {e.itens.map((item, i) => {
                  const k = `${fase.id}:${e.id}:${i}`
                  return (
                    <li key={k}>
                      <button type="button" onClick={() => marcar(k)}
                        className={cn("w-full text-left flex items-start gap-2 text-[13px] leading-snug rounded-lg px-1.5 py-1 hover:bg-slate-50",
                          feitos[k] ? "text-slate-400 line-through" : "text-slate-700")}>
                        <CheckCircle2 className={cn("w-4 h-4 shrink-0 mt-px", feitos[k] ? "text-emerald-500" : "text-slate-200")} />
                        <span>{item}</span>
                      </button>
                    </li>
                  )
                })}
              </ul>
              {!!e.falas?.length && <Falas falas={e.falas} />}
              {e.portao && (
                <p className="mt-3 rounded-xl bg-amber-50 border border-amber-100 px-3 py-2 text-[12px] leading-snug text-amber-900">
                  <b>Portão: </b>{e.portao}
                </p>
              )}
            </>
          )}
        </div>
      ))}
    </div>
  )
}

// ---------------------------------------------------------------------------
// Objeções
// ---------------------------------------------------------------------------

function AbaObjecoes({ cartoes, editando, onMudar }: {
  cartoes: CartaoObjecao[]
  editando: boolean
  onMudar: (c: CartaoObjecao[]) => void
}) {
  const [termo, setTermo] = useState('')
  const [aberto, setAberto] = useState<string | null>(null)
  const visiveis = editando ? cartoes : filtrarObjecoes(cartoes, termo)
  const mudar = (id: string, parcial: Partial<CartaoObjecao>) => onMudar(cartoes.map((c) => (c.id === id ? { ...c, ...parcial } : c)))

  return (
    <div className="space-y-3">
      {!editando && (
        <div className="relative">
          <Search className="w-4 h-4 text-slate-300 absolute left-3 top-1/2 -translate-y-1/2" />
          <Input value={termo} onChange={(e) => setTermo(e.target.value)} autoFocus
            placeholder='O que o lead disse? ex.: "caro", "sócio", "garantia"' className="pl-9 h-10 rounded-xl text-sm" />
        </div>
      )}
      {!visiveis.length && <p className="text-xs text-slate-400 text-center py-6">Nenhum cartão com esse termo.</p>}
      {visiveis.map((c) => {
        const abertoAgora = editando || aberto === c.id || (!!termo.trim() && visiveis.length <= 2)
        return (
          <div key={c.id} className="rounded-2xl border border-slate-100 bg-white">
            {editando ? (
              <div className="p-4 space-y-2">
                <div className="flex items-center gap-2">
                  <Input value={c.titulo} onChange={(e) => mudar(c.id, { titulo: e.target.value })} className="h-9 rounded-xl font-bold text-sm" />
                  <button type="button" aria-label="Apagar cartão" onClick={() => onMudar(cartoes.filter((x) => x.id !== c.id))}
                    className="w-9 h-9 shrink-0 rounded-xl text-slate-300 hover:text-red-500 flex items-center justify-center"><Trash2 className="w-4 h-4" /></button>
                </div>
                <CampoLista rotulo="Como o lead fala (uma frase por linha)" valor={c.frases} onMudar={(frases) => mudar(c.id, { frases })} />
                <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-400">O que está por trás</label>
                <Textarea rows={2} value={c.porTras} onChange={(e) => mudar(c.id, { porTras: e.target.value })} className="rounded-xl text-xs" />
                <CampoLista rotulo="Como conduzir (um passo por linha)" valor={c.resposta} onMudar={(resposta) => mudar(c.id, { resposta })} />
                <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-400">Pergunta para devolver</label>
                <Textarea rows={2} value={c.pergunta} onChange={(e) => mudar(c.id, { pergunta: e.target.value })} className="rounded-xl text-xs" />
              </div>
            ) : (
              <>
                <button type="button" onClick={() => setAberto(abertoAgora && aberto === c.id ? null : c.id)}
                  className="w-full text-left px-4 py-3 flex items-center gap-2">
                  <MessageCircleWarning className="w-4 h-4 text-amber-500 shrink-0" />
                  <span className="font-bold text-sm text-slate-900">{c.titulo}</span>
                </button>
                {abertoAgora && (
                  <div className="px-4 pb-4 space-y-3 text-[13px] leading-snug">
                    <div className="space-y-1">
                      {c.frases.map((f) => <p key={f} className="text-slate-500 italic">{f}</p>)}
                    </div>
                    <p className="text-slate-600"><b className="text-slate-900">Por trás: </b>{c.porTras}</p>
                    <ol className="space-y-1.5 list-decimal pl-5 text-slate-700 marker:text-primary marker:font-bold">
                      {c.resposta.map((r) => <li key={r}>{r}</li>)}
                    </ol>
                    <p className="rounded-xl bg-primary/5 border border-primary/15 px-3 py-2 text-primary font-bold">{c.pergunta}</p>
                  </div>
                )}
              </>
            )}
          </div>
        )
      })}
      {editando && (
        <button type="button"
          onClick={() => onMudar([...cartoes, { id: idNovo(), titulo: 'Nova objeção', frases: [], porTras: '', resposta: [], pergunta: '' }])}
          className="w-full h-10 rounded-2xl border border-dashed border-slate-200 text-xs font-bold text-slate-400 hover:text-primary hover:border-primary/40 inline-flex items-center justify-center gap-1.5">
          <Plus className="w-3.5 h-3.5" /> Novo cartão
        </button>
      )}
    </div>
  )
}

function Falas({ falas }: { falas: string[] }) {
  const [aberto, setAberto] = useState(false)
  return (
    <div className="mt-3">
      <button type="button" onClick={() => setAberto(!aberto)} className="text-[11px] font-bold text-primary hover:underline">
        {aberto ? 'Esconder' : 'Ver'} as falas prontas ({falas.length})
      </button>
      {aberto && (
        <div className="mt-2 space-y-2">
          {falas.map((f) => (
            <p key={f} className="text-[12.5px] leading-relaxed text-slate-700 bg-slate-50 border-l-2 border-primary/40 rounded-r-lg px-3 py-2">{f}</p>
          ))}
        </div>
      )}
    </div>
  )
}

function CampoLista({ rotulo, valor, onMudar }: { rotulo: string; valor: string[]; onMudar: (v: string[]) => void }) {
  return (
    <div className="space-y-1">
      <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-400">{rotulo}</label>
      <Textarea rows={Math.max(2, valor.length + 1)} value={valor.join('\n')}
        onChange={(e) => onMudar(e.target.value.split('\n'))}
        onBlur={(e) => onMudar(linhas(e.target.value))}
        className="rounded-xl text-xs" />
    </div>
  )
}

// ---------------------------------------------------------------------------
// Concessões
// ---------------------------------------------------------------------------

function AbaConcessoes({ regras, editando, onMudar }: {
  regras: RegrasConcessao
  editando: boolean
  onMudar: (r: RegrasConcessao) => void
}) {
  const blocos = [
    { k: 'pode' as const, t: 'Pode decidir sozinho', Icone: ShieldCheck, cor: 'text-emerald-600', borda: 'border-emerald-100 bg-emerald-50/40' },
    { k: 'aprovacao' as const, t: `Só com aprovação${regras.quemAprova ? ` (${regras.quemAprova})` : ''}`, Icone: ShieldAlert, cor: 'text-amber-600', borda: 'border-amber-100 bg-amber-50/40' },
    { k: 'nunca' as const, t: 'Nunca', Icone: ShieldX, cor: 'text-red-600', borda: 'border-red-100 bg-red-50/40' },
  ]
  return (
    <div className="space-y-3">
      <p className="text-[12px] text-slate-500 leading-snug">
        Regra de ouro: <b className="text-slate-800">reduzir preço = reduzir entrega.</b> O desconto é a última carta, nunca a primeira.
      </p>
      {editando && (
        <div className="space-y-1">
          <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-400">Quem aprova</label>
          <Input value={regras.quemAprova} onChange={(e) => onMudar({ ...regras, quemAprova: e.target.value })} className="h-9 rounded-xl text-xs" />
        </div>
      )}
      {blocos.map(({ k, t, Icone, cor, borda }) => (
        <div key={k} className={cn("rounded-2xl border p-4", borda)}>
          <h4 className={cn("font-bold text-sm mb-2 flex items-center gap-1.5", cor)}><Icone className="w-4 h-4" /> {t}</h4>
          {editando ? (
            <CampoLista rotulo="Um item por linha" valor={regras[k]} onMudar={(v) => onMudar({ ...regras, [k]: v })} />
          ) : (
            <ul className="space-y-1.5 text-[13px] leading-snug text-slate-700">
              {regras[k].map((r) => <li key={r} className="pl-3 relative before:content-['•'] before:absolute before:left-0 before:text-slate-300">{r}</li>)}
            </ul>
          )}
        </div>
      ))}
    </div>
  )
}

// ---------------------------------------------------------------------------
// Notas (falas soltas, erros comuns, aprendizados)
// ---------------------------------------------------------------------------

function AbaNotas({ frasesSoltas, notas, editando, onMudarFrases, onMudarNotas }: {
  frasesSoltas: string[]
  notas: RoteiroCloser['notas']
  editando: boolean
  onMudarFrases: (v: string[]) => void
  onMudarNotas: (v: RoteiroCloser['notas']) => void
}) {
  return (
    <div className="space-y-3">
      <div className="rounded-2xl border border-slate-100 bg-white p-4">
        <h4 className="font-bold text-sm mb-2 flex items-center gap-1.5 text-primary"><Quote className="w-4 h-4" /> Falas e frases soltas</h4>
        {editando ? (
          <CampoLista rotulo="Uma frase por linha" valor={frasesSoltas} onMudar={onMudarFrases} />
        ) : (
          <div className="space-y-2">
            {frasesSoltas.map((f) => (
              <p key={f} className="text-[12.5px] leading-relaxed text-slate-700 bg-slate-50 border-l-2 border-primary/40 rounded-r-lg px-3 py-2">{f}</p>
            ))}
          </div>
        )}
      </div>
      <div className="rounded-2xl border border-red-100 bg-red-50/40 p-4">
        <h4 className="font-bold text-sm mb-2 flex items-center gap-1.5 text-red-600"><ShieldX className="w-4 h-4" /> Erros comuns do closer</h4>
        {editando ? (
          <CampoLista rotulo="Um item por linha" valor={notas.errosComuns} onMudar={(errosComuns) => onMudarNotas({ ...notas, errosComuns })} />
        ) : (
          <ul className="space-y-1.5 text-[13px] leading-snug text-slate-700">
            {notas.errosComuns.map((r) => <li key={r} className="pl-3 relative before:content-['•'] before:absolute before:left-0 before:text-slate-300">{r}</li>)}
          </ul>
        )}
      </div>
      <div className="rounded-2xl border border-emerald-100 bg-emerald-50/40 p-4">
        <h4 className="font-bold text-sm mb-2 flex items-center gap-1.5 text-emerald-600"><Lightbulb className="w-4 h-4" /> Aprendizados recentes</h4>
        {editando ? (
          <CampoLista rotulo="Um item por linha" valor={notas.aprendizados} onMudar={(aprendizados) => onMudarNotas({ ...notas, aprendizados })} />
        ) : (
          <ul className="space-y-1.5 text-[13px] leading-snug text-slate-700">
            {notas.aprendizados.map((r) => <li key={r} className="pl-3 relative before:content-['•'] before:absolute before:left-0 before:text-slate-300">{r}</li>)}
          </ul>
        )}
      </div>
    </div>
  )
}

// ---------------------------------------------------------------------------
// Botão + gaveta
// ---------------------------------------------------------------------------

/** Abre o roteiro numa gaveta à direita; dá para levar para outra janela. */
export function BotaoRoteiro({ aba = 'roteiro', fase, chave, rotulo = 'Roteiro do closer', className }: {
  aba?: AbaRoteiro
  fase?: FaseRoteiro['id']
  chave?: string
  rotulo?: string
  className?: string
}) {
  const [aberto, setAberto] = useState(false)
  const url = `/admin/comercial/roteiro?aba=${aba}${fase ? `&fase=${fase}` : ''}${chave ? `&chave=${encodeURIComponent(chave)}` : ''}`
  return (
    <>
      <button type="button" onClick={() => setAberto(true)}
        className={cn("h-10 px-4 rounded-xl inline-flex items-center text-xs font-bold text-primary hover:bg-primary/5 transition-colors", className)}>
        <BookOpenCheck className="w-4 h-4 mr-1.5" /> {rotulo}
      </button>
      <Sheet open={aberto} onOpenChange={setAberto}>
        <SheetContent side="right" className="w-full sm:max-w-lg overflow-y-auto bg-slate-50 p-5">
          <SheetHeader className="text-left mb-4 pr-6">
            <SheetTitle className="flex items-center gap-2"><BookOpenCheck className="w-5 h-5 text-primary" /> Roteiro do closer</SheetTitle>
            <SheetDescription className="text-xs">
              Só você vê. Se estiver compartilhando a tela,{' '}
              <a href={url} target="_blank" rel="noreferrer" className="font-bold text-primary inline-flex items-center gap-0.5"
                onClick={() => setAberto(false)}>
                abra em outra janela <ExternalLink className="w-3 h-3" />
              </a>{' '}e compartilhe só a do cliente.
            </SheetDescription>
          </SheetHeader>
          <PainelRoteiro abaInicial={aba} faseInicial={fase} chave={chave} />
        </SheetContent>
      </Sheet>
    </>
  )
}


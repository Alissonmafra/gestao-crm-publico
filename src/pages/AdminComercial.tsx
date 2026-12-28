import { useEffect, useMemo, useRef, useState } from "react"
import { Link, useNavigate, useSearchParams } from "react-router-dom"
import { toast } from "sonner"
import {
  Briefcase,
  Filter,
  Loader2,
  Save,
  Presentation,
  Trash2,
  FolderOpen,
  Info,
  Plus,
  Lock,
  Paperclip,
  Download,
  Pencil,
} from "lucide-react"
import { AdminLayout } from "@/components/layout/AdminLayout"
import { useAccessProfile } from "@/hooks/useAccessProfile"
import { useAuth } from "@/hooks/useAuth"
import { supabase } from "@/integrations/supabase/client"
import { agora, millis, novoIdDoc, useColecao, useDocsComercial, type Colecao } from "@/lib/comercial/docs"
import { Card, CardContent } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { Textarea } from "@/components/ui/textarea"
import { Select, SelectContent, SelectGroup, SelectItem, SelectLabel, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import {
  brl,
  estadoPadraoAlavancas,
  financeiro,
  itensDaLinha,
  LINHAS_SEED,
  linhasParaProposta,
  mesclarComSeed,
  NIVEIS_DIAGNOSTICO,
  SERVICOS_SEED,
  novoId,
  type AjustePreco,
  type LinhaServico,
  type Proposta,
  type Servico,
  type StatusProposta,
} from "@/lib/comercial/comercial"
import { DeckProposta } from "@/components/comercial/DeckProposta"
import { AcoesDaProposta, type LinkDaProposta } from "@/components/comercial/AcoesDaProposta"
import { CardLinha, CardServico } from "@/components/comercial/EditorCatalogo"
import { ControlesDePreco } from "@/components/comercial/ControlesPreco"
import { EditorBonus, useBonusComercial } from "@/components/comercial/EditorBonus"
import { BotaoRoteiro } from "@/components/comercial/RoteiroCloser"
import { ListaDiagnosticos } from "@/components/comercial/ListaDiagnosticos"
import { tempoAtras } from "@/lib/comercial/diagnostico"
import { cn } from "@/lib/utils"

/**
 * Módulo Comercial — os diagnósticos (aba padrão, cada um abre a ficha em
 * /admin/comercial/diagnostico/:id) e o gerador de propostas que vivia num
 * artefato do Claude, agora nativo: linhas e serviços viram cadastros editáveis
 * (commercial_docs sobrepõe o seed da tabela de serviços), propostas são salvas
 * e apresentáveis em tela cheia. Bandas de negociação (alvo/piso) aparecem
 * SÓ no aviso interno do gerador — nunca no deck.
 */

const STATUS_ROTULOS: Record<StatusProposta, string> = {
  rascunho: 'Rascunho',
  apresentada: 'Apresentada',
  fechada: 'Fechada 🎉',
  perdida: 'Perdida',
}

export default function AdminComercial() {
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
        <ConteudoComercial />
      )}
    </AdminLayout>
  )
}

function ConteudoComercial() {
  const { user } = useAuth()
  const { salvar, atualizar, apagar } = useDocsComercial()
  const navigate = useNavigate()
  const [busca] = useSearchParams()

  // cadastros: o que foi salvo sobrepõe o seed
  const { data: linhasDocs } = useColecao<LinhaServico>('linhas')
  const { bonus } = useBonusComercial()
  const linhas = useMemo(() => linhasParaProposta(mesclarComSeed(LINHAS_SEED, linhasDocs), bonus), [linhasDocs, bonus])

  const { data: servicosDocs } = useColecao<Servico>('servicos')
  const servicos = useMemo(() => mesclarComSeed(SERVICOS_SEED, servicosDocs), [servicosDocs])

  const { data: propostas } = useColecao<Proposta>('propostas')
  const { data: linksPropostas } = useColecao<LinkDaProposta>('links')
  const { data: diagnosticos } = useColecao<{ id: string; restaurante?: string }>('diagnosticos')
  const nomeDoDiagnostico = useMemo(() => new Map((diagnosticos || []).map((d) => [d.id, d.restaurante || 'Diagnóstico'])), [diagnosticos])
  const propostasOrdenadas = useMemo(() => (
    [...(propostas || [])].sort((a, b) => millis(b.atualizadoEm) - millis(a.atualizadoEm))
  ), [propostas])

  // ----- estado do gerador -----
  const linhasVendaveis = useMemo(() => linhas.filter((l) => l.base > 0), [linhas])
  const [propostaId, setPropostaId] = useState<string | null>(null)
  const [decisor, setDecisor] = useState('')
  const [restaurante, setRestaurante] = useState('')
  const [nivel, setNivel] = useState('')
  const [linhaId, setLinhaId] = useState('growth')
  const [meses, setMeses] = useState(6)
  const [on, setOn] = useState<Record<string, boolean> | null>(null)
  const [obs, setObs] = useState('')
  const [exibirBoleto, setExibirBoleto] = useState(false)
  const [destaquePreco, setDestaquePreco] = useState<'total' | 'parcelado'>('total')
  const [exibirPix, setExibirPix] = useState(false)
  /** Desconto desta proposta: % sobre a tabela ou o valor final combinado. */
  const [ajuste, setAjuste] = useState<AjustePreco>({})
  const [salvando, setSalvando] = useState(false)
  const [aba, setAba] = useState('diagnosticos')
  const [mostrarInterno, setMostrarInterno] = useState(false)
  const [mesesTexto, setMesesTexto] = useState<string | null>(null)
  /** Proposta carregada — preserva status/autoria que o gerador não edita. */
  const [propostaBase, setPropostaBase] = useState<Proposta | null>(null)
  const [avisoLinha, setAvisoLinha] = useState<string | null>(null)
  const [verArquivados, setVerArquivados] = useState(false)
  const [anexarAberto, setAnexarAberto] = useState(false)
  const [anexando, setAnexando] = useState(false)
  const [baixandoAnexo, setBaixandoAnexo] = useState<string | null>(null)

  // listas dos cadastros (podem incluir arquivados); o gerador nunca inclui
  const linhasLista = useMemo(() => mesclarComSeed(LINHAS_SEED, linhasDocs, verArquivados), [linhasDocs, verArquivados])
  const servicosLista = useMemo(() => mesclarComSeed(SERVICOS_SEED, servicosDocs, verArquivados), [servicosDocs, verArquivados])

  /** Reordenar = trocar o campo `ordem` dos dois vizinhos. */
  const reordenar = async (colecao: Colecao, lista: any[], i: number, dir: -1 | 1) => {
    const j = i + dir
    if (j < 0 || j >= lista.length) return
    const a = lista[i], b = lista[j]
    try {
      await Promise.all([
        salvar(colecao, a.id, { ...a, ordem: b.ordem ?? j, atualizadoEm: agora() }),
        salvar(colecao, b.id, { ...b, ordem: a.ordem ?? i, atualizadoEm: agora() }),
      ])
    } catch {
      toast.error("Erro ao reordenar")
    }
  }

  const criarServico = async () => {
    const id = novoId('servico')
    const maior = Math.max(0, ...servicosLista.map((x) => x.ordem ?? 0))
    try {
      await salvar('servicos', id, {
        id, ordem: maior + 1, categoria: 'secundario',
        nome: 'Novo serviço', entregaveis: '', valorIdeal: null, valorMinimo: null,
        cobranca: 'mensal', pilar: 2, bullets: [],
        atualizadoEm: agora(),
      })
      setAba('servicos')
      toast.success("Serviço criado", { description: "Abra o card para preencher os dados." })
    } catch {
      toast.error("Erro ao criar o serviço")
    }
  }

  const criarLinha = async () => {
    const id = novoId('linha')
    const maior = Math.max(0, ...linhasLista.map((x) => x.ordem ?? 0))
    try {
      await salvar('linhas', id, {
        id, ordem: maior + 1, nome: 'Nova linha', nivelAlvo: 'A definir',
        promessa: '', base: 0, alvo: null, piso: null,
        meses: [6], verbaMinima: 0, itens: [],
        atualizadoEm: agora(),
      })
      setAba('linhas')
      toast.success("Linha criada", { description: "Abra o card e componha os serviços." })
    } catch {
      toast.error("Erro ao criar a linha")
    }
  }

  const linhaTabela = useMemo(() => (
    linhasVendaveis.find((l) => l.id === linhaId) || linhasVendaveis[0]
  ), [linhasVendaveis, linhaId])
  // o desconto vai carimbado na linha da proposta: segue no snapshot até o
  // deck, o PDF, o link público e a assinatura
  const linha = useMemo(() => {
    if (!linhaTabela) return linhaTabela
    const limpo: AjustePreco = {
      ...(ajuste.precoFinal ? { precoFinal: ajuste.precoFinal } : {}),
      ...(ajuste.descontoPct ? { descontoPct: ajuste.descontoPct } : {}),
    }
    return Object.keys(limpo).length ? { ...linhaTabela, ajuste: limpo } : linhaTabela
  }, [linhaTabela, ajuste])
  const alavancasOn = useMemo(() => (
    on ?? (linha ? estadoPadraoAlavancas(linha) : {})
  ), [on, linha])
  const fin = useMemo(() => (
    linha ? financeiro(linha, alavancasOn, meses, servicos) : null
  ), [linha, alavancasOn, meses, servicos])

  const trocarLinha = (id: string) => {
    const nova = linhasVendaveis.find((l) => l.id === id)
    if (!nova) return
    setLinhaId(id)
    // o % de desconto segue; o valor combinado era do preço da outra linha
    setAjuste((a) => (a.descontoPct ? { descontoPct: a.descontoPct } : {}))
    setOn(estadoPadraoAlavancas(nova))
    setMeses(nova.meses[0] || 1.5)
  }

  const carregarProposta = (p: Proposta) => {
    setPropostaId(p.id)
    setPropostaBase(p)
    setDecisor(p.decisor || '')
    setRestaurante(p.restaurante || '')
    setNivel(p.nivel || '')
    setMeses(p.meses ?? 6)
    setOn(p.alavancas || null)
    setObs(p.observacoes || '')
    setExibirBoleto(!!p.exibirBoleto)
    setDestaquePreco(p.destaquePreco === 'parcelado' ? 'parcelado' : 'total')
    setExibirPix(p.exibirPix ?? true)   // proposta antiga sempre mostrou o PIX
    setAjuste(p.linhaSnapshot?.ajuste || {})
    // linha pode ter sido renomeada/desativada — não caia calado na 1ª da lista
    const existe = linhasVendaveis.some((l) => l.id === p.linhaId)
    setLinhaId(p.linhaId && existe ? p.linhaId : (linhasVendaveis[0]?.id || 'growth'))
    setAvisoLinha(existe ? null
      : `A linha "${p.linhaSnapshot?.nome || p.linhaId}" desta proposta não está mais disponível — abrimos com ${linhasVendaveis[0]?.nome}. Confira os números antes de reapresentar.`)
    setAba('gerador')
    toast.success("Proposta carregada no gerador")
  }

  const novaProposta = () => {
    setPropostaId(null); setPropostaBase(null); setAvisoLinha(null)
    setDecisor(''); setRestaurante(''); setNivel(''); setObs(''); setExibirBoleto(false)
    setDestaquePreco('total'); setExibirPix(false); setAjuste({})
    const l = linhasVendaveis.find((x) => x.id === 'growth') || linhasVendaveis[0]
    if (l) { setLinhaId(l.id); setOn(estadoPadraoAlavancas(l)); setMeses(l.meses[0] || 1.5) }
    setMesesTexto(null)
  }

  /** Proposta pronta (PDF feito fora do sistema) anexada direto, sem passar pelo gerador. */
  const anexarProposta = async (nome: string, decisor: string, arquivo: File) => {
    if (!user || anexando) return
    setAnexando(true)
    try {
      const id = novoIdDoc()
      const ext = arquivo.name.split('.').pop() || 'pdf'
      const path = `${id}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`
      const { error: uploadError } = await supabase.storage.from('proposta-attachments').upload(path, arquivo)
      if (uploadError) throw uploadError
      await salvar('propostas', id, {
        id,
        restaurante: nome.trim(),
        decisor: decisor.trim() || null,
        status: 'rascunho',
        anexoPath: path,
        anexoNome: arquivo.name,
        anexoMime: arquivo.type,
        anexoTamanho: arquivo.size,
        criadoPor: user.id, criadoEm: agora(), atualizadoEm: agora(),
      })
      toast.success("Proposta anexada", { description: "Já aparece na lista — use \"Fechar negócio\" quando o cliente topar." })
      setAnexarAberto(false)
    } catch {
      toast.error("Não deu para anexar a proposta")
    } finally {
      setAnexando(false)
    }
  }

  const baixarAnexo = async (p: Proposta) => {
    if (!p.anexoPath || baixandoAnexo) return
    setBaixandoAnexo(p.id)
    try {
      const { data, error } = await supabase.storage.from('proposta-attachments').createSignedUrl(p.anexoPath, 60)
      if (error || !data?.signedUrl) throw error || new Error('sem url')
      window.open(data.signedUrl, '_blank', 'noreferrer')
    } catch {
      toast.error("Não deu para abrir o anexo")
    } finally {
      setBaixandoAnexo(null)
    }
  }

  const salvarProposta = async (): Promise<string | null> => {
    if (!user || !linha || !fin) return null
    setSalvando(true)
    try {
      const id = propostaId || novoIdDoc()
      await salvar('propostas', id, {
        id,
        decisor, restaurante, nivel,
        linhaId: linha.id,
        meses,
        alavancas: alavancasOn,
        exibirBoleto, destaquePreco, exibirPix,
        observacoes: obs,
        // status e autoria pertencem ao funil, não ao gerador: reabrir uma
        // proposta fechada e salvar não pode rebaixá-la a rascunho
        status: propostaBase?.status || 'rascunho',
        // o vínculo com o diagnóstico de origem sobrevive ao re-save (merge:false)
        ...(propostaBase?.diagnosticoId ? { diagnosticoId: propostaBase.diagnosticoId } : {}),
        // snapshot: editar a linha ou o catálogo depois não muda proposta já feita
        linhaSnapshot: JSON.parse(JSON.stringify(linha)),
        servicosSnapshot: JSON.parse(JSON.stringify(servicos)),
        precoMes: fin.precoMes,
        tcv: fin.tcv,
        criadoPor: propostaBase?.criadoPor || user.id,
        criadoEm: propostaBase?.criadoEm || agora(),
        atualizadoEm: agora(),
        // salvar substitui o documento inteiro: com merge, o linhaSnapshot
        // antigo se fundiria ao novo ao trocar de linha
      })
      setPropostaId(id)
      setPropostaBase((b) => (b ? { ...b, id } : null))
      toast.success("Proposta salva")
      return id
    } catch {
      toast.error("Erro ao salvar a proposta")
      return null
    } finally {
      setSalvando(false)
    }
  }

  // ?aba=gerador etc. — a volta da apresentação usa isso.
  useEffect(() => {
    const aba = busca.get('aba')
    if (aba) setAba(aba)
  }, [])   // eslint-disable-line react-hooks/exhaustive-deps

  // Chegou com ?proposta={id}: carrega no gerador. Espera as DUAS coleções —
  // carregar antes das linhas chegarem abriria a proposta na linha errada
  // (até lá só o seed existe).
  const propostaViaUrl = useRef(false)
  useEffect(() => {
    if (propostaViaUrl.current || !propostas || linhasDocs === null) return
    const idParam = busca.get('proposta')
    if (!idParam) { propostaViaUrl.current = true; return }
    propostaViaUrl.current = true
    navigate('/admin/comercial', { replace: true })
    const p = propostas.find((x) => x.id === idParam)
    if (!p) {
      toast.error("Proposta não encontrada", { description: "Ela pode ter sido apagada. Confira a aba Propostas." })
      return
    }
    // não atropela quem já começou uma proposta enquanto os dados carregavam
    if (decisor || restaurante || propostaId) {
      toast("Proposta pronta na aba Propostas", { description: "O gerador está em uso — não sobrescrevemos o que está na tela." })
      return
    }
    carregarProposta(p)
  }, [propostas, linhasDocs])   // eslint-disable-line react-hooks/exhaustive-deps

  const apresentar = async () => {
    // abre a aba ANTES do await: depois de uma promessa, o navegador trata
    // window.open como popup e bloqueia
    const janela = window.open('', '_blank')
    const id = await salvarProposta()
    if (!id) { janela?.close(); return }
    if (janela) janela.location.href = `/admin/comercial/apresentar/${id}`
    else toast("Proposta salva", { description: "Libere pop-ups para abrir a apresentação, ou use o botão Apresentar na lista." })
  }

  return (
    <div className="p-4 md:p-10 space-y-8">
      <div className="flex items-end justify-between gap-4 flex-wrap">
        <div>
          <h1 className="text-3xl font-bold text-slate-900 flex items-center gap-3">
            <Briefcase className="w-7 h-7 text-primary" /> Comercial
          </h1>
          <p className="text-muted-foreground text-sm">
            Propostas, linhas de serviço e catálogo — a tabela de serviços da Sua Agência, viva.
          </p>
        </div>
        <Button asChild variant="outline" className="rounded-xl font-bold text-xs h-10">
          <Link to="/admin/comercial/funil"><Filter className="w-4 h-4 mr-2" /> Funil Comercial</Link>
        </Button>
      </div>

      <Tabs value={aba} onValueChange={setAba}>
        <TabsList className="rounded-2xl h-12 p-1.5 bg-white shadow-sm">
          <TabsTrigger value="diagnosticos" className="rounded-xl text-xs font-bold px-5">Diagnósticos</TabsTrigger>
          <TabsTrigger value="gerador" className="rounded-xl text-xs font-bold px-5">Gerador de proposta</TabsTrigger>
          <TabsTrigger value="propostas" className="rounded-xl text-xs font-bold px-5">
            Propostas {propostasOrdenadas.length ? `(${propostasOrdenadas.length})` : ''}
          </TabsTrigger>
          <TabsTrigger value="linhas" className="rounded-xl text-xs font-bold px-5">Linhas</TabsTrigger>
          <TabsTrigger value="servicos" className="rounded-xl text-xs font-bold px-5">Serviços</TabsTrigger>
          <TabsTrigger value="bonus" className="rounded-xl text-xs font-bold px-5">Bônus</TabsTrigger>
        </TabsList>

        {/* ---------------------------- DIAGNÓSTICOS ---------------------------- */}
        <TabsContent value="diagnosticos" className="mt-6">
          <ListaDiagnosticos />
        </TabsContent>

        {/* ------------------------------ GERADOR ------------------------------ */}
        <TabsContent value="gerador" className="mt-6 space-y-6">
          {(propostaId || avisoLinha) && (
            <div className="flex items-center gap-3 flex-wrap">
              {propostaId && (
                <>
                  <Badge variant="outline" className="text-[9px] font-black uppercase border-primary/30 text-primary">
                    editando proposta salva
                  </Badge>
                  <Button variant="ghost" size="sm" className="h-8 rounded-xl text-xs font-bold text-slate-500"
                    onClick={novaProposta}>
                    Começar uma nova
                  </Button>
                </>
              )}
              {avisoLinha && (
                <p className="text-xs text-amber-700 bg-amber-50 rounded-xl px-3 py-2 flex-1 min-w-[280px]">
                  {avisoLinha}
                </p>
              )}
            </div>
          )}
          <Card className="border-none shadow-xl shadow-slate-200/40 bg-white rounded-[2rem]">
            <CardContent className="p-6 md:p-8 space-y-5">
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
                <Campo rotulo="Decisor">
                  <Input value={decisor} onChange={(e) => setDecisor(e.target.value)}
                    placeholder="Nome do decisor" className="rounded-xl h-10" />
                </Campo>
                <Campo rotulo="Restaurante">
                  <Input value={restaurante} onChange={(e) => setRestaurante(e.target.value)}
                    placeholder="Nome do restaurante" className="rounded-xl h-10" />
                </Campo>
                <Campo rotulo="Nível diagnosticado">
                  <Select value={nivel || undefined} onValueChange={setNivel}>
                    <SelectTrigger className="rounded-xl h-10 text-xs"><SelectValue placeholder="—" /></SelectTrigger>
                    <SelectContent>
                      {NIVEIS_DIAGNOSTICO.map((n) => <SelectItem key={n} value={n} className="text-xs">{n}</SelectItem>)}
                    </SelectContent>
                  </Select>
                </Campo>
                <Campo rotulo="Linha">
                  <Select value={linha?.id} onValueChange={trocarLinha}>
                    <SelectTrigger className="rounded-xl h-10 text-xs"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      {(['entrada', 'principal'] as const).map((g) => {
                        const doGrupo = linhasVendaveis.filter((l) => (l.grupo || 'principal') === g)
                        return doGrupo.length > 0 && (
                          <SelectGroup key={g}>
                            <SelectLabel className="text-[10px] uppercase font-black tracking-widest text-slate-400">
                              {g === 'entrada' ? 'Linha de Entrada' : 'Linha Principal'}
                            </SelectLabel>
                            {doGrupo.map((l) => <SelectItem key={l.id} value={l.id} className="text-xs">{l.nome}</SelectItem>)}
                          </SelectGroup>
                        )
                      })}
                    </SelectContent>
                  </Select>
                </Campo>
                <Campo rotulo="Contrato">
                  <Select value={String(meses)} onValueChange={(v) => setMeses(Number(v))} disabled={!!linha?.projeto}>
                    <SelectTrigger className="rounded-xl h-10 text-xs"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      {linha?.projeto
                        ? <SelectItem value={String(meses)} className="text-xs">Projeto de {linha.duracaoTexto?.toLowerCase() || 'prazo fechado'}</SelectItem>
                        : (linha?.meses || []).map((m) => <SelectItem key={m} value={String(m)} className="text-xs">{m} meses</SelectItem>)}
                    </SelectContent>
                  </Select>
                </Campo>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                <Campo rotulo="Alavancas de negociação — reduzir preço = reduzir entrega">
                  <div className="flex flex-wrap gap-2">
                    {(linha ? itensDaLinha(linha) : []).filter((i) => i.tipo !== 'fixo' && !i.acompanha).map((item) => {
                      const ligada = alavancasOn[item.id] ?? (item.tipo === 'padrao')
                      return (
                        <button key={item.id} type="button"
                          onClick={() => setOn({ ...alavancasOn, [item.id]: !ligada })}
                          className={cn(
                            "text-xs font-medium px-3.5 py-2 rounded-full border transition-colors",
                            ligada
                              ? "bg-primary/10 border-primary/40 text-primary font-bold"
                              : "border-slate-200 text-slate-400 hover:border-slate-300",
                          )}>
                          {item.rotulo}
                        </button>
                      )
                    })}
                    {linha && !itensDaLinha(linha).some((i) => i.tipo !== 'fixo') && (
                      <span className="text-xs text-slate-300">Esta linha não tem itens negociáveis.</span>
                    )}
                  </div>
                </Campo>
                <Campo rotulo="Observações para o cliente (opcional)">
                  <Textarea value={obs} onChange={(e) => setObs(e.target.value)} rows={2}
                    placeholder="Ex.: incluímos a otimização do 99 sem custo no primeiro trimestre."
                    className="rounded-xl text-sm" />
                </Campo>
              </div>

              <div className="flex items-center gap-3 flex-wrap">
                <ControlesDePreco
                  destaque={destaquePreco} pix={exibirPix} boleto={exibirBoleto} projeto={!!linha?.projeto}
                  aoMudar={(o) => {
                    if (o.destaque) setDestaquePreco(o.destaque)
                    if (o.pix !== undefined) setExibirPix(o.pix)
                    if (o.boleto !== undefined) setExibirBoleto(o.boleto)
                  }} />
                {fin && <ControleDesconto ajuste={ajuste} aoMudar={setAjuste} tabela={fin.tabela} final={fin.tcv} />}
                <BotaoRoteiro aba="concessoes" fase="proposta" chave={propostaId || undefined}
                  rotulo="Regras de concessão" className="h-9 px-3" />
                <div className="ml-auto flex gap-2 flex-wrap items-center justify-end">
                  {propostaId && (
                    // PDF e link usam a versão SALVA — salve antes se mudou algo
                    <AcoesDaProposta propostaId={propostaId} nome={restaurante || decisor} links={linksPropostas || []} semApresentar />
                  )}
                  <Button variant="outline" onClick={salvarProposta} disabled={salvando}
                    className="h-10 rounded-xl font-bold text-xs">
                    {salvando ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <Save className="w-4 h-4 mr-2" />}
                    {propostaId ? 'Salvar alterações' : 'Salvar proposta'}
                  </Button>
                  <Button onClick={apresentar} disabled={salvando}
                    className="h-10 rounded-xl font-bold text-xs bg-primary shadow-lg shadow-primary/20">
                    <Presentation className="w-4 h-4 mr-2" /> Apresentar
                  </Button>
                </div>
              </div>

              {fin && linha && !mostrarInterno && (
                <button type="button" onClick={() => setMostrarInterno(true)}
                  className="text-[11px] font-bold text-slate-400 hover:text-slate-600 flex items-center gap-1.5">
                  <Info className="w-3.5 h-3.5" /> Mostrar números internos (bandas de negociação)
                </button>
              )}
              {fin && linha && mostrarInterno && (
                <p className="text-[11px] text-slate-500 bg-slate-50 rounded-2xl px-4 py-3 flex items-start gap-2">
                  <button type="button" onClick={() => setMostrarInterno(false)}
                    aria-label="Ocultar números internos"
                    className="shrink-0 mt-0.5 text-slate-400 hover:text-slate-600"><Info className="w-3.5 h-3.5" /></button>
                  <span>
                    <strong>Interno (não vai ao cliente):</strong> tabela {brl(fin.tabela)}{fin.desconto > 0 ? <> − desconto {brl(fin.desconto)} ({fin.descontoPct.toLocaleString('pt-BR')}%)</> : null} ·
                    {' '}{brl(fin.precoMes)}{linha.projeto ? ' (projeto)' : '/mês'} ·
                    TCV {brl(fin.tcv)} · {fin.pixVale ? <>à vista (−{fin.descontoPix}% da tabela) {brl(fin.avista)}</> : 'sem PIX (o desconto já passa o do PIX)'} · cartão {fin.parcelas}x de {brl(fin.valorParcela)} ·
                    vantagem sobre a soma isolada {brl(fin.totalAncoragem - fin.tcv)}.
                    {linha.alvo != null && <> Banda: alvo {brl(linha.alvo)}{linha.projeto ? '' : '/mês'} · piso {linha.piso != null ? brl(linha.piso) : '—'}.</>}
                    {' '}O à vista incide sobre a TABELA — não acumula com concessão de banda.
                  </span>
                </p>
              )}
            </CardContent>
          </Card>

          {linha && (
            <DeckProposta dados={{
              linha, on: alavancasOn, meses,
              decisor, restaurante, nivel, observacoes: obs, exibirBoleto, destaquePreco, exibirPix,
              catalogo: servicos,
            }} />
          )}
        </TabsContent>

        {/* ------------------------------ PROPOSTAS ------------------------------ */}
        <TabsContent value="propostas" className="mt-6 space-y-3">
          <div className="flex justify-end">
            <Button onClick={() => setAnexarAberto(true)} className="h-10 rounded-xl text-xs font-bold bg-[#F58634] hover:bg-[#C2410C] text-white">
              <Paperclip className="w-4 h-4 mr-1.5" /> Anexar proposta pronta
            </Button>
          </div>
          {!propostasOrdenadas.length ? (
            <Card className="border-none shadow-sm bg-white rounded-[2rem]">
              <CardContent className="py-16 text-center">
                <Briefcase className="w-6 h-6 text-slate-300 mx-auto mb-3" />
                <p className="text-sm font-bold text-slate-700">Nenhuma proposta salva</p>
                <p className="text-xs text-slate-400 mt-1">Monte no gerador e salve, ou anexe um PDF pronto — o histórico fica aqui.</p>
              </CardContent>
            </Card>
          ) : propostasOrdenadas.map((p) => {
            const ms = millis(p.atualizadoEm)
            const quando = ms ? new Date(ms) : undefined
            return (
              <Card key={p.id} className="border-none shadow-sm bg-white rounded-[2rem]">
                <CardContent className="p-5 flex items-center gap-4 flex-wrap">
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-bold text-slate-800 truncate flex items-center gap-1.5 group">
                      <span className="truncate">
                        {p.restaurante || p.decisor || 'Sem nome'}
                        {p.decisor && p.restaurante ? <span className="text-slate-400 font-normal"> · {p.decisor}</span> : null}
                      </span>
                      <EditarNomeProposta propostaId={p.id} restaurante={p.restaurante} decisor={p.decisor} />
                    </p>
                    <p className="text-[11px] text-slate-400">
                      {p.anexoPath ? (
                        <>Anexo · {p.anexoNome}{p.tcv != null && <> · {brl(p.tcv)}</>}{p.valorImplantacao ? <> + {brl(p.valorImplantacao)} implantação</> : null}</>
                      ) : (
                        <>{(p.linhaSnapshot?.nome || p.linhaId)} · {p.linhaSnapshot?.projeto ? '45 dias' : `${p.meses} meses`} ·
                        {' '}{p.tcv != null ? brl(p.tcv) : '—'}</>
                      )}
                      {quando ? ` · ${tempoAtras(quando)}` : ''}
                      {p.diagnosticoId && (
                        <> · <Link to={`/admin/comercial/diagnostico/${p.diagnosticoId}`} className="font-bold text-primary hover:underline">
                          diagnóstico {nomeDoDiagnostico.get(p.diagnosticoId) || ''}
                        </Link></>
                      )}
                    </p>
                  </div>
                  <Select value={p.status} onValueChange={async (v) => {
                    try { await atualizar('propostas', p.id, { status: v, atualizadoEm: agora() }) }
                    catch { toast.error("Erro ao mudar status") }
                  }}>
                    <SelectTrigger className={cn(
                      "rounded-xl h-9 w-36 text-xs font-bold",
                      p.status === 'fechada' && "border-emerald-200 text-emerald-600",
                      p.status === 'perdida' && "border-slate-200 text-slate-400",
                    )}><SelectValue /></SelectTrigger>
                    <SelectContent>
                      {(Object.keys(STATUS_ROTULOS) as StatusProposta[]).map((s) => (
                        <SelectItem key={s} value={s} className="text-xs">{STATUS_ROTULOS[s]}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  {p.anexoPath ? (
                    <Button variant="ghost" size="sm" className="h-9 rounded-xl text-xs font-bold" disabled={baixandoAnexo === p.id}
                      onClick={() => baixarAnexo(p)}>
                      {baixandoAnexo === p.id ? <Loader2 className="w-3.5 h-3.5 mr-1.5 animate-spin" /> : <Download className="w-3.5 h-3.5 mr-1.5" />} Baixar anexo
                    </Button>
                  ) : (
                    <Button variant="ghost" size="sm" className="h-9 rounded-xl text-xs font-bold"
                      onClick={() => carregarProposta(p)}>
                      <FolderOpen className="w-3.5 h-3.5 mr-1.5" /> Abrir
                    </Button>
                  )}
                  <AcoesDaProposta propostaId={p.id} nome={p.restaurante || p.decisor} links={linksPropostas || []} anexo={!!p.anexoPath} tcv={p.tcv} valorImplantacao={p.valorImplantacao} />
                  <Button variant="ghost" size="sm"
                    className="h-9 rounded-xl text-xs font-bold text-slate-400 hover:text-destructive"
                    onClick={async () => {
                      try { await apagar('propostas', p.id); toast.success("Proposta apagada") }
                      catch { toast.error("Erro ao apagar") }
                    }}>
                    <Trash2 className="w-3.5 h-3.5" />
                  </Button>
                </CardContent>
              </Card>
            )
          })}
        </TabsContent>

        {/* ------------------------------ LINHAS ------------------------------ */}
        <TabsContent value="linhas" className="mt-6 space-y-4">
          <div className="flex items-center justify-between gap-3 flex-wrap">
            <p className="text-xs text-slate-400 flex-1 min-w-[260px]">
              A linha é composta de serviços do catálogo. Editar aqui vale para as PRÓXIMAS
              propostas — as salvas guardam a própria cópia. Alvo e piso são internos.
            </p>
            <div className="flex gap-2">
              <Button variant="ghost" size="sm" className="h-9 rounded-xl text-xs font-bold text-slate-400"
                onClick={() => setVerArquivados(!verArquivados)}>
                {verArquivados ? 'Ocultar arquivados' : 'Ver arquivados'}
              </Button>
              <Button size="sm" className="h-9 rounded-xl text-xs font-bold" onClick={criarLinha}>
                <Plus className="w-3.5 h-3.5 mr-1.5" /> Nova linha
              </Button>
            </div>
          </div>
          {linhasLista.map((l, i) => (
            <CardLinha key={l.id} linha={l} servicos={servicosLista}
              primeiro={i === 0} ultimo={i === linhasLista.length - 1}
              onMover={(dir) => reordenar('linhas', linhasLista, i, dir)} />
          ))}
        </TabsContent>

        <TabsContent value="bonus" className="mt-6 space-y-4">
          <EditorBonus />
        </TabsContent>

        <TabsContent value="servicos" className="mt-6 space-y-4">
          <div className="flex items-center justify-between gap-3 flex-wrap">
            <p className="text-xs text-slate-400 flex-1 min-w-[260px]">
              Catálogo oficial (Tabela Sua Agência 2.0). O valor isolado alimenta a ancoragem das
              propostas e os itens de cada serviço viram os entregáveis do deck.
            </p>
            <div className="flex gap-2">
              <Button variant="ghost" size="sm" className="h-9 rounded-xl text-xs font-bold text-slate-400"
                onClick={() => setVerArquivados(!verArquivados)}>
                {verArquivados ? 'Ocultar arquivados' : 'Ver arquivados'}
              </Button>
              <Button size="sm" className="h-9 rounded-xl text-xs font-bold" onClick={criarServico}>
                <Plus className="w-3.5 h-3.5 mr-1.5" /> Novo serviço
              </Button>
            </div>
          </div>
          {(['base', 'primario', 'secundario'] as const).map((cat) => {
            const doGrupo = servicosLista.filter((x) => x.categoria === cat)
            if (!doGrupo.length) return null
            return (
              <div key={cat} className="space-y-3">
                <p className="text-[10px] uppercase font-black tracking-widest text-slate-400 pt-2">
                  {cat === 'base' ? 'Serviço base' : cat === 'primario' ? 'Serviços primários' : 'Serviços secundários'}
                </p>
                {doGrupo.map((sv, i) => (
                  <CardServico key={sv.id} servico={sv}
                    primeiro={i === 0} ultimo={i === doGrupo.length - 1}
                    onMover={(dir) => reordenar('servicos', doGrupo, i, dir)} />
                ))}
              </div>
            )
          })}
        </TabsContent>

      </Tabs>

      <AnexarProposta aberto={anexarAberto} onFechar={() => setAnexarAberto(false)} anexando={anexando} onAnexar={anexarProposta} />
    </div>
  )
}

function AnexarProposta({ aberto, onFechar, anexando, onAnexar }: {
  aberto: boolean
  onFechar: () => void
  anexando: boolean
  onAnexar: (nome: string, decisor: string, arquivo: File) => void
}) {
  const [nome, setNome] = useState('')
  const [decisor, setDecisor] = useState('')
  const [arquivo, setArquivo] = useState<File | null>(null)

  useEffect(() => {
    if (aberto) { setNome(''); setDecisor(''); setArquivo(null) }
  }, [aberto])

  return (
    <Dialog open={aberto} onOpenChange={(v) => { if (!v) onFechar() }}>
      <DialogContent className="max-w-lg rounded-[2rem]">
        <DialogHeader>
          <DialogTitle>Anexar proposta pronta</DialogTitle>
          <DialogDescription>Pra quando a proposta já foi feita fora do sistema (Canva, Slides, PDF) — sem passar pelo gerador. Entra na lista igual às outras, pra "Fechar negócio" quando o cliente topar.</DialogDescription>
        </DialogHeader>
        <div className="space-y-3">
          <Input value={nome} onChange={(e) => setNome(e.target.value)} placeholder="Nome do restaurante" className="rounded-xl h-10" />
          <Input value={decisor} onChange={(e) => setDecisor(e.target.value)} placeholder="Nome do decisor (opcional)" className="rounded-xl h-10" />
          <Input type="file" accept="application/pdf" onChange={(e) => setArquivo(e.target.files?.[0] || null)} className="rounded-xl h-10" />
          <div className="flex justify-end gap-2 pt-1">
            <Button variant="ghost" onClick={onFechar} className="h-10 rounded-xl text-xs font-bold">Cancelar</Button>
            <Button disabled={anexando || !nome.trim() || !arquivo}
              onClick={() => arquivo && onAnexar(nome, decisor, arquivo)}
              className="h-10 rounded-xl text-xs font-bold bg-[#F58634] hover:bg-[#C2410C] text-white">
              {anexando ? <Loader2 className="w-3.5 h-3.5 mr-1.5 animate-spin" /> : <Paperclip className="w-3.5 h-3.5 mr-1.5" />} Anexar
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  )
}

/** Corrige o nome do restaurante e/ou do decisor de uma proposta já lançada (ex.: anexo sem decisor na hora). */
function EditarNomeProposta({ propostaId, restaurante, decisor }: {
  propostaId: string
  restaurante?: string | null
  decisor?: string | null
}) {
  const { atualizar } = useDocsComercial()
  const [aberto, setAberto] = useState(false)
  const [valRestaurante, setValRestaurante] = useState(restaurante || '')
  const [valDecisor, setValDecisor] = useState(decisor || '')
  const [salvando, setSalvando] = useState(false)

  useEffect(() => {
    if (aberto) { setValRestaurante(restaurante || ''); setValDecisor(decisor || '') }
  }, [aberto, restaurante, decisor])

  const salvar = async () => {
    setSalvando(true)
    try {
      await atualizar('propostas', propostaId, {
        restaurante: valRestaurante.trim() || null,
        decisor: valDecisor.trim() || null,
        atualizadoEm: agora(),
      })
      toast.success("Nome atualizado")
      setAberto(false)
    } catch {
      toast.error("Não deu para salvar")
    } finally { setSalvando(false) }
  }

  return (
    <Popover open={aberto} onOpenChange={setAberto}>
      <PopoverTrigger asChild>
        <button type="button" aria-label="Editar nome do restaurante e do decisor"
          className="opacity-0 group-hover:opacity-100 transition-opacity text-slate-400 hover:text-slate-600 shrink-0">
          <Pencil className="w-3.5 h-3.5" />
        </button>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-[min(320px,calc(100vw-1rem))] rounded-2xl p-4 space-y-3">
        <p className="text-sm font-bold text-slate-800">Restaurante e decisor</p>
        <div className="space-y-1.5">
          <p className="text-[10px] uppercase font-black tracking-widest text-slate-400">Restaurante</p>
          <Input value={valRestaurante} onChange={(e) => setValRestaurante(e.target.value)} className="rounded-xl h-9" />
        </div>
        <div className="space-y-1.5">
          <p className="text-[10px] uppercase font-black tracking-widest text-slate-400">Decisor</p>
          <Input value={valDecisor} onChange={(e) => setValDecisor(e.target.value)} className="rounded-xl h-9" />
        </div>
        <Button size="sm" onClick={salvar} disabled={salvando} className="h-9 rounded-xl text-xs font-bold w-full">
          {salvando ? <Loader2 className="w-3.5 h-3.5 mr-1.5 animate-spin" /> : <Save className="w-3.5 h-3.5 mr-1.5" />} Salvar
        </Button>
      </PopoverContent>
    </Popover>
  )
}

function Campo({ rotulo, children }: { rotulo: string; children: React.ReactNode }) {
  return (
    <div className="space-y-1.5">
      <p className="text-[10px] uppercase font-black tracking-widest text-slate-400">{rotulo}</p>
      {children}
    </div>
  )
}

/**
 * Desconto da proposta: nenhum, 10% num clique, outro % ou o valor final
 * combinado (que vence o %). O preço de tabela aparece riscado no deck.
 */
function ControleDesconto({ ajuste, aoMudar, tabela, final }: {
  ajuste: AjustePreco
  aoMudar: (a: AjustePreco) => void
  tabela: number
  final: number
}) {
  const pct = ajuste.precoFinal ? undefined : ajuste.descontoPct
  const chip = (ativo: boolean) => cn(
    "h-8 px-3 rounded-full text-xs font-bold transition-colors whitespace-nowrap",
    ativo ? "bg-white text-primary shadow-sm" : "text-slate-400 hover:text-slate-600",
  )
  const numero = (v: string) => {
    const n = Number(v.replace(/\./g, '').replace(',', '.'))
    return Number.isFinite(n) && n > 0 ? n : undefined
  }
  return (
    <div className="flex items-center gap-1.5 flex-wrap" title={`Tabela ${brl(tabela)}${final < tabela ? ` → ${brl(final)}` : ''}`}>
      <div role="radiogroup" aria-label="Desconto" className="flex items-center gap-0.5 rounded-full p-0.5 bg-slate-100">
        <button type="button" role="radio" aria-checked={!pct && !ajuste.precoFinal} onClick={() => aoMudar({})}
          className={chip(!pct && !ajuste.precoFinal)}>Sem desconto</button>
        <button type="button" role="radio" aria-checked={pct === 10} onClick={() => aoMudar({ descontoPct: 10 })}
          className={chip(pct === 10)}>10%</button>
      </div>
      <div className="relative">
        <Input aria-label="Desconto em %" inputMode="decimal" placeholder="outro %"
          value={pct && pct !== 10 ? String(pct).replace('.', ',') : ''}
          onChange={(e) => aoMudar({ descontoPct: Math.min(numero(e.target.value) || 0, 99) || undefined })}
          className="h-9 w-[84px] rounded-full text-xs pr-6" />
        <span className="absolute right-3 top-1/2 -translate-y-1/2 text-[11px] text-slate-400">%</span>
      </div>
      <Input aria-label="Valor final combinado (total)" inputMode="decimal" placeholder="ou valor final R$"
        value={ajuste.precoFinal ? String(ajuste.precoFinal).replace('.', ',') : ''}
        onChange={(e) => aoMudar({ precoFinal: numero(e.target.value) })}
        className={cn("h-9 w-[140px] rounded-full text-xs",
          !!ajuste.precoFinal && ajuste.precoFinal >= tabela && "border-amber-300")} />
      {!!ajuste.precoFinal && ajuste.precoFinal >= tabela && (
        <span className="text-[11px] text-amber-700">acima da tabela ({brl(tabela)}) — ignorado</span>
      )}
    </div>
  )
}

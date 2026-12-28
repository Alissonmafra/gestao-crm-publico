import { useEffect, useState } from "react"
import {
  Save, Loader2, Trash2, ChevronUp, ChevronDown, Plus, X, Archive,
  GripVertical, Package,
} from "lucide-react"
import { Card, CardContent } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { InputNumero } from "@/components/comercial/InputNumero"
import { Textarea } from "@/components/ui/textarea"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog"
import { toast } from "sonner"
import { agora, useDocsComercial } from "@/lib/comercial/docs"
import {
  itensDaLinha,
  type CategoriaServico,
  type ItemLinha,
  type LinhaServico,
  type Servico,
} from "@/lib/comercial/comercial"
import { cn } from "@/lib/utils"

/**
 * Editores do catálogo comercial: serviços e linhas, ambos com CRUD completo
 * (criar, editar tudo, reordenar e arquivar). Itens que vêm do seed não são
 * apagáveis de verdade — viram `arquivado: true`, o que os tira das listas e
 * do gerador sem perder o padrão de fábrica.
 *
 * A LINHA É COMPOSTA DE SERVIÇOS: cada item aponta para um serviço do
 * catálogo (fixo, padrão negociável ou opcional) ou é um ajuste de escopo
 * livre. Preço, bullets do deck e ancoragem saem daí.
 */

const CAMPOS_COBRANCA: { valor: string; rotulo: string }[] = [
  { valor: 'mensal', rotulo: 'Mensal (×meses)' },
  { valor: 'unico', rotulo: 'Único (uma vez)' },
  { valor: 'producao', rotulo: 'Por produção (bimestral)' },
]

export function Campo({ rotulo, children, className }: { rotulo: string; children: React.ReactNode; className?: string }) {
  return (
    <div className={cn("space-y-1.5", className)}>
      <p className="text-[10px] uppercase font-black tracking-widest text-slate-400">{rotulo}</p>
      {children}
    </div>
  )
}

/** Lista de textos editável (bullets do deck). */
function ListaTextos({ valores, onMudar, placeholder }: {
  valores: string[]
  onMudar: (v: string[]) => void
  placeholder?: string
}) {
  return (
    <div className="space-y-2">
      {valores.map((v, i) => (
        <div key={i} className="flex gap-2">
          <Input value={v} className="rounded-xl h-9 text-sm flex-1"
            placeholder={placeholder}
            onChange={(e) => onMudar(valores.map((x, j) => (j === i ? e.target.value : x)))} />
          <Button variant="ghost" size="sm" className="h-9 w-9 p-0 rounded-xl text-slate-300 hover:text-destructive"
            onClick={() => onMudar(valores.filter((_, j) => j !== i))} aria-label="Remover">
            <X className="w-3.5 h-3.5" />
          </Button>
        </div>
      ))}
      <Button variant="ghost" size="sm" className="h-8 rounded-xl text-xs font-bold text-slate-400"
        onClick={() => onMudar([...valores, ''])}>
        <Plus className="w-3.5 h-3.5 mr-1.5" /> Adicionar linha
      </Button>
    </div>
  )
}

// ---------------------------------------------------------------------------
// Serviço
// ---------------------------------------------------------------------------

export function CardServico({ servico, onMover, primeiro, ultimo }: {
  servico: Servico
  onMover: (dir: -1 | 1) => void
  primeiro: boolean
  ultimo: boolean
}) {
  const { salvar: salvarDoc } = useDocsComercial()
  const [edit, setEdit] = useState<Servico>(servico)
  const [salvando, setSalvando] = useState(false)
  const [aberto, setAberto] = useState(false)
  const [confirmando, setConfirmando] = useState(false)

  // Ressincroniza quando o CONTEÚDO do doc muda (não a identidade do objeto,
  // que é recriada a cada recálculo da lista) — sem isso, salvar gravaria por
  // cima com estado velho; com dependência de identidade, a edição se perderia
  // a cada render do pai.
  const semCarimbo = (o: any) => { const { atualizadoEm, ...r } = o || {}; return JSON.stringify(r) }
  const carimbo = semCarimbo(servico)
  useEffect(() => { setEdit(servico) }, [carimbo])   // eslint-disable-line react-hooks/exhaustive-deps

  const mudou = semCarimbo(edit) !== carimbo

  const salvar = async () => {
    setSalvando(true)
    try {
      await salvarDoc('servicos', servico.id, {
        ...edit, atualizadoEm: agora(),
      })
      toast.success("Serviço salvo")
    } catch {
      toast.error("Erro ao salvar o serviço")
    } finally { setSalvando(false) }
  }

  const arquivar = async () => {
    try {
      await salvarDoc('servicos', servico.id, {
        ...edit, arquivado: true, atualizadoEm: agora(),
      })
      toast.success("Serviço arquivado", { description: "Some das listas e do gerador. Dá para reativar em Arquivados." })
    } catch {
      toast.error("Erro ao arquivar")
    } finally { setConfirmando(false) }
  }

  return (
    <Card className="border-none shadow-sm bg-white rounded-[2rem]">
      <CardContent className="p-5 space-y-3">
        <div className="flex items-center gap-2 flex-wrap">
          <div className="flex flex-col -my-1">
            <button onClick={() => onMover(-1)} disabled={primeiro} aria-label="Subir"
              className="p-0.5 text-slate-300 hover:text-primary disabled:opacity-25"><ChevronUp className="w-3.5 h-3.5" /></button>
            <button onClick={() => onMover(1)} disabled={ultimo} aria-label="Descer"
              className="p-0.5 text-slate-300 hover:text-primary disabled:opacity-25"><ChevronDown className="w-3.5 h-3.5" /></button>
          </div>
          <button onClick={() => setAberto(!aberto)} className="text-sm font-bold text-slate-800 text-left flex-1 min-w-0 truncate hover:text-primary">
            {edit.sigla && <span className="text-primary mr-1.5">{edit.sigla}</span>}{edit.nome}
          </button>
          {edit.arquivado && (
            <Badge variant="outline" className="text-[9px] font-black uppercase border-slate-200 text-slate-400">arquivado</Badge>
          )}
          {mudou && (
            <Button size="sm" onClick={salvar} disabled={salvando} className="h-8 rounded-xl text-xs font-bold">
              {salvando ? <Loader2 className="w-3.5 h-3.5 mr-1.5 animate-spin" /> : <Save className="w-3.5 h-3.5 mr-1.5" />}
              Salvar
            </Button>
          )}
          <Button variant="ghost" size="sm" className="h-8 rounded-xl text-xs font-bold text-slate-400"
            onClick={() => setAberto(!aberto)}>
            {aberto ? 'Fechar' : 'Editar'}
          </Button>
        </div>

        {!aberto && <p className="text-xs text-slate-500 leading-relaxed line-clamp-2">{edit.entregaveis}</p>}

        {aberto && (
          <div className="space-y-4 pt-1">
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
              <Campo rotulo="Nome" className="sm:col-span-3">
                <Input value={edit.nome} className="rounded-xl h-9 text-sm"
                  onChange={(e) => setEdit({ ...edit, nome: e.target.value })} />
              </Campo>
              <Campo rotulo="Sigla">
                <Input value={edit.sigla || ''} className="rounded-xl h-9 text-sm"
                  onChange={(e) => setEdit({ ...edit, sigla: e.target.value })} />
              </Campo>
            </div>

            <Campo rotulo="Nome na apresentação (o cliente lê na ancoragem)">
              <Input value={edit.nomeApresentacao || ''} placeholder={edit.nome} className="rounded-xl h-9 text-sm"
                onChange={(e) => setEdit({ ...edit, nomeApresentacao: e.target.value })} />
            </Campo>

            <Campo rotulo="Entregáveis">
              <Textarea value={edit.entregaveis} rows={2} className="rounded-xl text-sm"
                onChange={(e) => setEdit({ ...edit, entregaveis: e.target.value })} />
            </Campo>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <Campo rotulo="Categoria">
                <Select value={edit.categoria} onValueChange={(v) => setEdit({ ...edit, categoria: v as CategoriaServico })}>
                  <SelectTrigger className="rounded-xl h-9 text-xs"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="base" className="text-xs">Base</SelectItem>
                    <SelectItem value="primario" className="text-xs">Primário</SelectItem>
                    <SelectItem value="secundario" className="text-xs">Secundário</SelectItem>
                  </SelectContent>
                </Select>
              </Campo>
              <Campo rotulo="Valor isolado (R$)">
                <InputNumero value={edit.valorIdeal ?? null} decimais={2} className="rounded-xl h-9 text-sm"
                  onValor={(v) => setEdit({ ...edit, valorIdeal: v })} />
              </Campo>
              <Campo rotulo="Valor mínimo (R$)">
                <InputNumero value={edit.valorMinimo ?? null} decimais={2} className="rounded-xl h-9 text-sm"
                  onValor={(v) => setEdit({ ...edit, valorMinimo: v })} />
              </Campo>
              <Campo rotulo="Cobrança (ancoragem)">
                <Select value={edit.cobranca || 'mensal'} onValueChange={(v) => setEdit({ ...edit, cobranca: v as any })}>
                  <SelectTrigger className="rounded-xl h-9 text-xs"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {CAMPOS_COBRANCA.map((c) => <SelectItem key={c.valor} value={c.valor} className="text-xs">{c.rotulo}</SelectItem>)}
                  </SelectContent>
                </Select>
              </Campo>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <Campo rotulo="Variações">
                <Input value={edit.variacoes || ''} className="rounded-xl h-9 text-sm"
                  onChange={(e) => setEdit({ ...edit, variacoes: e.target.value })} />
              </Campo>
              <Campo rotulo="Observações">
                <Input value={edit.observacoes || ''} className="rounded-xl h-9 text-sm"
                  onChange={(e) => setEdit({ ...edit, observacoes: e.target.value })} />
              </Campo>
              <Campo rotulo="Custo direto">
                <Input value={edit.custoDireto || ''} className="rounded-xl h-9 text-sm"
                  onChange={(e) => setEdit({ ...edit, custoDireto: e.target.value })} />
              </Campo>
              <Campo rotulo="Margem">
                <Input value={edit.margem || ''} className="rounded-xl h-9 text-sm"
                  onChange={(e) => setEdit({ ...edit, margem: e.target.value })} />
              </Campo>
              <Campo rotulo="Equipe">
                <Input value={edit.equipe || ''} className="rounded-xl h-9 text-sm"
                  onChange={(e) => setEdit({ ...edit, equipe: e.target.value })} />
              </Campo>
              <Campo rotulo="Rótulo no resumo da proposta">
                <Input value={edit.resumo || ''} placeholder="Ex.: Conteúdo" className="rounded-xl h-9 text-sm"
                  onChange={(e) => setEdit({ ...edit, resumo: e.target.value })} />
              </Campo>
            </div>

            <div className="rounded-2xl bg-slate-50 p-4 space-y-3">
              <div className="flex items-center gap-3 flex-wrap">
                <p className="text-[10px] uppercase font-black tracking-widest text-slate-400">
                  Como aparece na proposta
                </p>
                <Select value={String(edit.pilar || 2)} onValueChange={(v) => setEdit({ ...edit, pilar: Number(v) as 2 | 3 })}>
                  <SelectTrigger className="rounded-lg h-8 w-56 text-xs"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="2" className="text-xs">Pilar 2 — Implementação</SelectItem>
                    <SelectItem value="3" className="text-xs">Pilar 3 — Mensuração e retenção</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <Campo rotulo="Itens no pilar escolhido (aceita <b>negrito</b>)">
                <ListaTextos valores={edit.bullets || []} placeholder="Ex.: <b>Stories</b> 5x por semana"
                  onMudar={(bullets) => setEdit({ ...edit, bullets })} />
              </Campo>
              <Campo rotulo="Itens que este serviço acrescenta no onboarding (pilar 1)">
                <ListaTextos valores={edit.bulletsOnboarding || []}
                  onMudar={(bulletsOnboarding) => setEdit({ ...edit, bulletsOnboarding })} />
              </Campo>
            </div>

            <div className="flex justify-end gap-2">
              {edit.arquivado ? (
                <Button variant="outline" size="sm" className="h-9 rounded-xl text-xs font-bold"
                  onClick={() => { setEdit({ ...edit, arquivado: false }) }}>
                  Reativar serviço
                </Button>
              ) : (
                <Button variant="ghost" size="sm"
                  className="h-9 rounded-xl text-xs font-bold text-slate-400 hover:text-destructive"
                  onClick={() => setConfirmando(true)}>
                  <Archive className="w-3.5 h-3.5 mr-1.5" /> Arquivar
                </Button>
              )}
            </div>
          </div>
        )}
      </CardContent>

      <AlertDialog open={confirmando} onOpenChange={setConfirmando}>
        <AlertDialogContent className="rounded-3xl">
          <AlertDialogHeader>
            <AlertDialogTitle>Arquivar “{edit.nome}”?</AlertDialogTitle>
            <AlertDialogDescription>
              Ele sai das listas e do gerador de propostas. As linhas que o usam continuam
              funcionando, mas ele deixa de aparecer nos entregáveis e na ancoragem.
              Propostas já salvas não mudam.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="rounded-xl">Cancelar</AlertDialogCancel>
            <AlertDialogAction onClick={arquivar} className="rounded-xl">Arquivar</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Card>
  )
}

// ---------------------------------------------------------------------------
// Linha
// ---------------------------------------------------------------------------

export function CardLinha({ linha, servicos, onMover, primeiro, ultimo }: {
  linha: LinhaServico
  servicos: Servico[]
  onMover: (dir: -1 | 1) => void
  primeiro: boolean
  ultimo: boolean
}) {
  const { salvar: salvarDoc } = useDocsComercial()
  const [edit, setEdit] = useState<LinhaServico>({ ...linha, itens: itensDaLinha(linha) })
  const [mesesTexto, setMesesTexto] = useState<string | null>(null)
  const [salvando, setSalvando] = useState(false)
  const [aberto, setAberto] = useState(false)
  const [confirmando, setConfirmando] = useState(false)

  const semCarimbo = (o: any) => { const { atualizadoEm, ...r } = o || {}; return JSON.stringify(r) }
  const carimbo = semCarimbo({ ...linha, itens: itensDaLinha(linha) })
  // mesma regra do serviço: depende do conteúdo, não da identidade
  useEffect(() => { setEdit({ ...linha, itens: itensDaLinha(linha) }) }, [carimbo])   // eslint-disable-line react-hooks/exhaustive-deps

  const mudou = semCarimbo(edit) !== carimbo

  const servicoPorId = new Map(servicos.map((s) => [s.id, s]))
  const usados = new Set(edit.itens.map((i) => i.servicoId).filter(Boolean) as string[])
  const disponiveis = servicos.filter((s) => !usados.has(s.id))

  const salvar = async () => {
    setSalvando(true)
    try {
      // legado fora: quem lê usa `itens`
      const { alavancas, composicao, ...limpo } = edit as any
      await salvarDoc('linhas', linha.id, {
        ...limpo, atualizadoEm: agora(),
      })
      toast.success(`Linha ${edit.nome} salva`)
    } catch {
      toast.error("Erro ao salvar a linha")
    } finally { setSalvando(false) }
  }

  const arquivar = async () => {
    try {
      const { alavancas, composicao, ...limpo } = edit as any
      await salvarDoc('linhas', linha.id, {
        ...limpo, arquivado: true, atualizadoEm: agora(),
      })
      toast.success("Linha arquivada")
    } catch {
      toast.error("Erro ao arquivar")
    } finally { setConfirmando(false) }
  }

  const mudarItem = (i: number, novo: Partial<ItemLinha>) => {
    setEdit({ ...edit, itens: edit.itens.map((it, j) => (j === i ? { ...it, ...novo } : it)) })
  }
  const removerItem = (i: number) => setEdit({ ...edit, itens: edit.itens.filter((_, j) => j !== i) })
  const moverItem = (i: number, dir: -1 | 1) => {
    const j = i + dir
    if (j < 0 || j >= edit.itens.length) return
    const itens = [...edit.itens]
    ;[itens[i], itens[j]] = [itens[j], itens[i]]
    setEdit({ ...edit, itens })
  }
  const adicionarServico = (servicoId: string) => {
    const s = servicoPorId.get(servicoId)
    if (!s) return
    setEdit({
      ...edit,
      itens: [...edit.itens, { id: servicoId, servicoId, rotulo: s.nome, tipo: 'padrao', delta: 0 }],
    })
  }
  const adicionarAjuste = () => {
    setEdit({
      ...edit,
      itens: [...edit.itens, { id: `ajuste-${Math.random().toString(36).slice(2, 7)}`, rotulo: 'Novo ajuste de escopo', tipo: 'padrao', delta: 0 }],
    })
  }

  return (
    <Card className="border-none shadow-sm bg-white rounded-[2rem]">
      <CardContent className="p-6 space-y-4">
        <div className="flex items-center gap-2 flex-wrap">
          <div className="flex flex-col -my-1">
            <button onClick={() => onMover(-1)} disabled={primeiro} aria-label="Subir"
              className="p-0.5 text-slate-300 hover:text-primary disabled:opacity-25"><ChevronUp className="w-3.5 h-3.5" /></button>
            <button onClick={() => onMover(1)} disabled={ultimo} aria-label="Descer"
              className="p-0.5 text-slate-300 hover:text-primary disabled:opacity-25"><ChevronDown className="w-3.5 h-3.5" /></button>
          </div>
          <button onClick={() => setAberto(!aberto)} className="font-bold text-slate-900 hover:text-primary text-left">
            {edit.nome}
          </button>
          <Badge variant="outline" className="text-[9px] font-black uppercase border-slate-200 text-slate-500">
            {edit.nivelAlvo}
          </Badge>
          {edit.base === 0 && (
            <Badge variant="outline" className="text-[9px] font-black uppercase border-amber-200 text-amber-600">
              a definir — fora do gerador
            </Badge>
          )}
          {edit.arquivado && (
            <Badge variant="outline" className="text-[9px] font-black uppercase border-slate-200 text-slate-400">arquivada</Badge>
          )}
          {mudou && (
            <Button size="sm" onClick={salvar} disabled={salvando} className="ml-auto h-8 rounded-xl text-xs font-bold">
              {salvando ? <Loader2 className="w-3.5 h-3.5 mr-1.5 animate-spin" /> : <Save className="w-3.5 h-3.5 mr-1.5" />}
              Salvar
            </Button>
          )}
          <Button variant="ghost" size="sm" className={cn("h-8 rounded-xl text-xs font-bold text-slate-400", !mudou && "ml-auto")}
            onClick={() => setAberto(!aberto)}>
            {aberto ? 'Fechar' : 'Editar'}
          </Button>
        </div>

        {/* composição sempre visível: é a identidade da linha */}
        <div className="flex flex-wrap gap-1.5">
          {edit.itens.map((i) => {
            const s = i.servicoId ? servicoPorId.get(i.servicoId) : null
            return (
              <Badge key={i.id} variant="outline" className={cn(
                "text-[10px] font-bold",
                i.tipo === 'fixo' ? "border-primary/30 text-primary bg-primary/5"
                  : i.tipo === 'padrao' ? "border-slate-200 text-slate-600"
                  : "border-dashed border-slate-200 text-slate-400",
              )}>
                {s ? <Package className="w-3 h-3 mr-1" /> : null}
                {s?.sigla || s?.nome || i.rotulo}
                {i.tipo === 'opcional' && ' (opcional)'}
              </Badge>
            )
          })}
          {!edit.itens.length && <span className="text-xs text-slate-300">Sem composição — adicione serviços.</span>}
        </div>

        {aberto && (
          <div className="space-y-5 pt-2">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <Campo rotulo="Nome"><Input value={edit.nome} className="rounded-xl h-9 text-sm"
                onChange={(e) => setEdit({ ...edit, nome: e.target.value })} /></Campo>
              <Campo rotulo="Nível-alvo"><Input value={edit.nivelAlvo} className="rounded-xl h-9 text-sm"
                onChange={(e) => setEdit({ ...edit, nivelAlvo: e.target.value })} /></Campo>
              <Campo rotulo="Contratos (meses)">
                <Input value={mesesTexto ?? edit.meses.join(', ')} className="rounded-xl h-9 text-sm"
                  onChange={(e) => setMesesTexto(e.target.value)}
                  onBlur={() => {
                    if (mesesTexto == null) return
                    const lista = [...new Set(mesesTexto.split(',').map((x) => Number(x.trim()))
                      .filter((n) => Number.isFinite(n) && n > 0))].sort((a, b) => a - b)
                    if (lista.length) setEdit({ ...edit, meses: lista })
                    setMesesTexto(null)
                  }} />
              </Campo>
            </div>

            <Campo rotulo="Promessa (capa da proposta)">
              <Textarea value={edit.promessa} rows={2} className="rounded-xl text-sm"
                onChange={(e) => setEdit({ ...edit, promessa: e.target.value })} />
            </Campo>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <Campo rotulo={edit.projeto ? 'Tabela (projeto)' : 'Tabela /mês'}>
                <InputNumero value={edit.base} decimais={2} className="rounded-xl h-9 text-sm"
                  onValor={(v) => setEdit({ ...edit, base: v ?? 0 })} />
              </Campo>
              <Campo rotulo="Alvo (interno)">
                <InputNumero value={edit.alvo ?? null} decimais={2} className="rounded-xl h-9 text-sm"
                  onValor={(v) => setEdit({ ...edit, alvo: v })} />
              </Campo>
              <Campo rotulo="Piso (interno)">
                <InputNumero value={edit.piso ?? null} decimais={2} className="rounded-xl h-9 text-sm"
                  onValor={(v) => setEdit({ ...edit, piso: v })} />
              </Campo>
              <Campo rotulo="Verba mínima /mês">
                <InputNumero value={edit.verbaMinima} className="rounded-xl h-9 text-sm"
                  onValor={(v) => setEdit({ ...edit, verbaMinima: v ?? 0 })} />
              </Campo>
            </div>

            {/* -------- composição -------- */}
            <div className="rounded-2xl bg-slate-50 p-4 space-y-3">
              <div className="flex items-center justify-between gap-3 flex-wrap">
                <div>
                  <p className="text-[10px] uppercase font-black tracking-widest text-slate-400">Composição da linha</p>
                  <p className="text-[11px] text-slate-400 mt-0.5">
                    <b>Fixo</b> sempre entra · <b>Padrão</b> entra e pode sair na negociação (delta negativo) ·
                    <b> Opcional</b> pode entrar (delta positivo).
                  </p>
                </div>
                <div className="flex gap-2">
                  {disponiveis.length > 0 && (
                    <Select value="" onValueChange={adicionarServico}>
                      <SelectTrigger className="rounded-xl h-9 w-52 text-xs">
                        <SelectValue placeholder="+ Adicionar serviço" />
                      </SelectTrigger>
                      <SelectContent>
                        {disponiveis.map((s) => (
                          <SelectItem key={s.id} value={s.id} className="text-xs">
                            {s.sigla ? `${s.sigla} · ` : ''}{s.nome}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  )}
                  <Button variant="outline" size="sm" className="h-9 rounded-xl text-xs font-bold" onClick={adicionarAjuste}>
                    <Plus className="w-3.5 h-3.5 mr-1.5" /> Ajuste de escopo
                  </Button>
                </div>
              </div>

              <div className="space-y-2">
                {edit.itens.map((item, i) => {
                  const s = item.servicoId ? servicoPorId.get(item.servicoId) : null
                  return (
                    <div key={item.id} className="rounded-xl bg-white p-3 space-y-2">
                      <div className="flex items-center gap-2 flex-wrap">
                        <div className="flex flex-col -my-1">
                          <button onClick={() => moverItem(i, -1)} disabled={i === 0} aria-label="Subir item"
                            className="p-0.5 text-slate-300 hover:text-primary disabled:opacity-25"><ChevronUp className="w-3 h-3" /></button>
                          <button onClick={() => moverItem(i, 1)} disabled={i === edit.itens.length - 1} aria-label="Descer item"
                            className="p-0.5 text-slate-300 hover:text-primary disabled:opacity-25"><ChevronDown className="w-3 h-3" /></button>
                        </div>
                        {s ? (
                          <Badge variant="outline" className="text-[9px] font-black uppercase border-primary/30 text-primary shrink-0">
                            <Package className="w-3 h-3 mr-1" /> serviço
                          </Badge>
                        ) : (
                          <Badge variant="outline" className="text-[9px] font-black uppercase border-slate-200 text-slate-400 shrink-0">
                            escopo
                          </Badge>
                        )}
                        <Input value={item.rotulo} className="rounded-lg h-8 text-xs flex-1 min-w-[180px]"
                          onChange={(e) => mudarItem(i, { rotulo: e.target.value })} />
                        <Select value={item.tipo} onValueChange={(v) => mudarItem(i, { tipo: v as ItemLinha['tipo'] })}>
                          <SelectTrigger className="rounded-lg h-8 w-28 text-xs"><SelectValue /></SelectTrigger>
                          <SelectContent>
                            <SelectItem value="fixo" className="text-xs">Fixo</SelectItem>
                            <SelectItem value="padrao" className="text-xs">Padrão</SelectItem>
                            <SelectItem value="opcional" className="text-xs">Opcional</SelectItem>
                          </SelectContent>
                        </Select>
                        <InputNumero value={item.delta} disabled={item.tipo === 'fixo'}
                          className="rounded-lg h-8 w-24 text-xs" placeholder="delta"
                          onValor={(v) => mudarItem(i, { delta: v ?? 0 })} />
                        <Button variant="ghost" size="sm" className="h-8 w-8 p-0 rounded-lg text-slate-300 hover:text-destructive"
                          onClick={() => removerItem(i)} aria-label="Remover item">
                          <Trash2 className="w-3.5 h-3.5" />
                        </Button>
                      </div>
                      {s && (
                        <p className="text-[11px] text-slate-400 pl-8">
                          {s.nome} · âncora {s.valorIdeal != null ? `R$ ${s.valorIdeal.toLocaleString('pt-BR')}` : '—'}
                          {' '}({s.cobranca === 'mensal' ? 'mensal' : s.cobranca === 'producao' ? 'por produção' : 'único'})
                          {item.ancora != null && ` · nesta linha: R$ ${item.ancora.toLocaleString('pt-BR')}`}
                        </p>
                      )}
                      {s && (
                        <div className="pl-8">
                          <Campo rotulo="Texto no deck só nesta linha (vazio = o do catálogo)">
                            <ListaTextos valores={item.bulletsServico || []}
                              onMudar={(bulletsServico) => mudarItem(i, { bulletsServico })} />
                          </Campo>
                        </div>
                      )}
                      {!s && (
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pl-8">
                          <Campo rotulo="Texto no deck quando ligado">
                            <ListaTextos valores={item.bulletsOn || []}
                              onMudar={(bulletsOn) => mudarItem(i, { bulletsOn })} />
                          </Campo>
                          <Campo rotulo="Texto no deck quando desligado">
                            <ListaTextos valores={item.bulletsOff || []}
                              onMudar={(bulletsOff) => mudarItem(i, { bulletsOff })} />
                          </Campo>
                        </div>
                      )}
                    </div>
                  )
                })}
              </div>
            </div>

            <div className="flex justify-end gap-2">
              {edit.arquivado ? (
                <Button variant="outline" size="sm" className="h-9 rounded-xl text-xs font-bold"
                  onClick={() => setEdit({ ...edit, arquivado: false })}>Reativar linha</Button>
              ) : (
                <Button variant="ghost" size="sm"
                  className="h-9 rounded-xl text-xs font-bold text-slate-400 hover:text-destructive"
                  onClick={() => setConfirmando(true)}>
                  <Archive className="w-3.5 h-3.5 mr-1.5" /> Arquivar linha
                </Button>
              )}
            </div>
          </div>
        )}
      </CardContent>

      <AlertDialog open={confirmando} onOpenChange={setConfirmando}>
        <AlertDialogContent className="rounded-3xl">
          <AlertDialogHeader>
            <AlertDialogTitle>Arquivar a linha “{edit.nome}”?</AlertDialogTitle>
            <AlertDialogDescription>
              Ela sai do gerador de propostas. Propostas já salvas continuam intactas —
              cada uma guarda a própria cópia da linha.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="rounded-xl">Cancelar</AlertDialogCancel>
            <AlertDialogAction onClick={arquivar} className="rounded-xl">Arquivar</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Card>
  )
}

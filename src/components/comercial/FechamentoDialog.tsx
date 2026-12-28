import { useEffect, useMemo, useState } from "react"
import { Link } from "react-router-dom"
import { useQuery, useQueryClient } from "@tanstack/react-query"
import { toast } from "sonner"
import {
  Building2, Check, Copy, ExternalLink, FileSignature, Landmark, Link2, Loader2, Lock, MessageCircle,
  Plus, Save, Search, UserCheck, Wand2, X,
} from "lucide-react"
import { supabase } from "@/integrations/supabase/client"
import { useAuth } from "@/hooks/useAuth"
import { agora, useDocsComercial } from "@/lib/comercial/docs"
import { brl } from "@/lib/comercial/comercial"
import {
  CAMPOS_CADASTRO, FORMAS_PAGAMENTO, SERVICOS_OPERACAO, diferencaCobranca, enderecoEmLinha, fimDoContrato,
  gerarParcelas, limparCadastro, mensagemDoLink, mesesDepois, modeloSugerido, novoTokenDoCadastro, resumoPagamento,
  rotuloStatus, so, validarCadastro,
  type CobrancaFechamento, type DadosCadastro, type Fechamento, type FormaPagamento, type ParcelaCobranca,
} from "@/lib/comercial/fechamento"
import { FormularioCadastro } from "@/components/comercial/FormularioCadastro"
import { InputNumero } from "@/components/comercial/InputNumero"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { Checkbox } from "@/components/ui/checkbox"
import { Badge } from "@/components/ui/badge"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { cn } from "@/lib/utils"

const db = supabase as any

type RespostaFuncao = { ok?: boolean; error?: string; codigo?: string; [k: string]: any }

/** Chama commercial-closing e devolve o corpo mesmo quando vem 4xx/5xx (o supabase-js põe em error.context). */
export async function chamarFechamento(body: Record<string, unknown>): Promise<RespostaFuncao> {
  const { data, error } = await supabase.functions.invoke('commercial-closing', { body })
  if (error) {
    try {
      const ctx = (error as { context?: { json?: () => Promise<RespostaFuncao> } }).context
      if (ctx?.json) return await ctx.json()
    } catch { /* corpo não era JSON */ }
    return { ok: false, error: 'Não deu para falar com o servidor agora. Tente de novo.' }
  }
  return (data || {}) as RespostaFuncao
}

/** Modelos do sistema de contratos (pela função, que guarda a chave). */
export function useModelosContrato(ativo: boolean) {
  return useQuery({
    queryKey: ['commercial-closing', 'modelos'],
    enabled: ativo,
    staleTime: 10 * 60 * 1000,
    retry: false,
    queryFn: async () => {
      const r = await chamarFechamento({ acao: 'modelos' })
      if (!r.ok) throw new Error(r.error || 'Não deu para carregar os modelos.')
      return { modelos: (r.modelos || []) as { id: string; nome: string; descricao?: string; grupo?: string; tipo?: string; campos?: { id: string; rotulo: string }[] }[], modos: (r.modos || {}) as Record<string, string> }
    },
  })
}

const VALIDADES = [7, 15, 30]

/**
 * O fechamento aberto (veio do fechamento-dialog do Agência Hub, enxugado):
 * negócio e valores, condições de pagamento, link de cadastro, conclusão
 * (vira cliente) e rascunho do contrato. Gestor vê o cadastro; a equipe vê só
 * se ele chegou.
 */
export function FechamentoDialog({ fechamento, aberto, onFechar, gestor }: {
  fechamento: Fechamento | null
  aberto: boolean
  onFechar: () => void
  gestor: boolean
}) {
  const { user } = useAuth()
  const { atualizar } = useDocsComercial()
  const qc = useQueryClient()
  const [edit, setEdit] = useState<Fechamento | null>(null)
  const [salvando, setSalvando] = useState(false)
  const [ocupado, setOcupado] = useState<null | 'link' | 'concluir' | 'contrato' | 'cadastro' | 'status'>(null)
  const [dias, setDias] = useState(15)
  // carnê
  const [qtdParcelas, setQtdParcelas] = useState(3)
  const [primeiroVenc, setPrimeiroVenc] = useState('')
  const [entradaMaior, setEntradaMaior] = useState<number | null>(null)
  // cadastro (privado)
  const [cadastro, setCadastro] = useState<DadosCadastro>({})
  const [cadastroCarregado, setCadastroCarregado] = useState(false)
  const [editandoCadastro, setEditandoCadastro] = useState(false)
  const [errosCadastro, setErrosCadastro] = useState<Record<string, string>>({})
  // conclusão
  const [vincular, setVincular] = useState(false)
  const [clienteEscolhido, setClienteEscolhido] = useState<{ id: string; name: string } | null>(null)
  const [duplicado, setDuplicado] = useState<{ id: string; name: string } | null>(null)
  // contrato
  const [modelo, setModelo] = useState('')

  const id = fechamento?.id
  useEffect(() => {
    if (!fechamento) return
    setEdit({ ...fechamento })
    setModelo(fechamento.contrato?.modelo || modeloSugerido(fechamento))
    setPrimeiroVenc(fechamento.inicio || '')
    setVincular(false); setClienteEscolhido(null); setDuplicado(null)
    setEditandoCadastro(false); setErrosCadastro({})
    // só quando troca de fechamento: a versão nova do mesmo doc não apaga o que está sendo digitado
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id])

  // a versão salva chegou (link, cadastro recebido, conclusão): atualiza só os campos que a tela não edita
  useEffect(() => {
    if (!fechamento) return
    setEdit((prev) => prev && prev.id === fechamento.id ? {
      ...prev,
      status: fechamento.status, cadastroToken: fechamento.cadastroToken, cadastroExpiraEm: fechamento.cadastroExpiraEm,
      cadastroEnviadoEm: fechamento.cadastroEnviadoEm, cadastroRecebidoEm: fechamento.cadastroRecebidoEm, cadastroNome: fechamento.cadastroNome,
      agencyClientId: fechamento.agencyClientId, agencyClientNome: fechamento.agencyClientNome, clienteVinculado: fechamento.clienteVinculado,
      concluidoEm: fechamento.concluidoEm, contrato: fechamento.contrato,
    } : prev)
  }, [fechamento])

  // o cadastro só existe para gestor (RLS)
  useEffect(() => {
    if (!id || !gestor || !aberto) return
    let vivo = true
    setCadastroCarregado(false)
    db.from('commercial_closing_private').select('data').eq('fechamento_id', id).maybeSingle()
      .then(({ data }: { data: { data: DadosCadastro } | null }) => {
        if (!vivo) return
        setCadastro(data?.data || {})
        setCadastroCarregado(true)
      })
    return () => { vivo = false }
  }, [id, gestor, aberto, fechamento?.cadastroRecebidoEm])

  const { data: modelosContrato, error: erroModelos, isLoading: carregandoModelos } = useModelosContrato(aberto && gestor)

  const { data: clientesAgencia } = useQuery({
    queryKey: ['commercial-closing', 'agency-clients'],
    enabled: aberto && gestor && vincular,
    queryFn: async () => {
      const { data, error } = await supabase.from('agency_clients').select('id, name, status').order('name')
      if (error) throw error
      return (data || []) as { id: string; name: string; status: string }[]
    },
  })

  if (!edit) return null
  const travado = edit.status === 'concluido' || edit.status === 'cancelado'
  const set = (patch: Partial<Fechamento>) => setEdit((prev) => (prev ? { ...prev, ...patch } : prev))
  const cobranca: CobrancaFechamento = edit.cobranca || {}
  const setCobranca = (patch: Partial<CobrancaFechamento>) => setEdit((prev) => (prev ? { ...prev, cobranca: { ...(prev.cobranca || {}), ...patch } } : prev))
  const diferenca = diferencaCobranca(cobranca)
  const linkUrl = edit.cadastroToken ? `${window.location.origin}/cadastro/${edit.cadastroToken}` : ''
  const linkVence = edit.cadastroExpiraEm ? new Date(edit.cadastroExpiraEm) : null
  const linkVivo = !!linkUrl && !!linkVence && linkVence.getTime() > Date.now() && !travado

  /** Campos que a tela edita — o resto (status, link, conclusão) é gravado por quem o muda. */
  const camposEditaveis = (e: Fechamento) => ({
    nome: e.nome, decisor: e.decisor, telefone: e.telefone, servicos: e.servicos, operacao: e.operacao,
    meses: e.meses, inicio: e.inicio, diaVencimento: e.diaVencimento, valorMensal: e.valorMensal,
    valorMensalTp: e.valorMensalTp, valorMensalSm: e.valorMensalSm, implantacao: e.implantacao,
    cobranca: e.cobranca, notas: e.notas,
  })

  const salvar = async (silencioso = false) => {
    if (!edit) return false
    if (!edit.nome?.trim()) { toast.error("Dê um nome ao fechamento"); return false }
    setSalvando(true)
    try {
      await atualizar('fechamentos', edit.id, { ...camposEditaveis(edit), atualizadoEm: agora() })
      if (!silencioso) toast.success("Fechamento salvo")
      return true
    } catch {
      toast.error("Não deu para salvar o fechamento")
      return false
    } finally { setSalvando(false) }
  }

  // ---- pagamento ----
  const aplicarForma = (forma: FormaPagamento) => setEdit((prev) => {
    if (!prev) return prev
    const atual = prev.cobranca || {}
    const base: CobrancaFechamento = { valorTotal: atual.valorTotal ?? null, forma, dataPagamento: atual.dataPagamento, observacoes: atual.observacoes }
    if (forma === 'cartao') base.valorCartao = atual.valorTotal ?? null
    if (forma === 'cartao' || forma === 'misto') base.parcelasCartao = atual.parcelasCartao || 1
    if (forma === 'parcelado') base.parcelas = atual.parcelas || []
    return { ...prev, cobranca: base }
  })
  const mexerParcela = (pid: string, patch: Partial<ParcelaCobranca>) => setCobranca({ parcelas: (cobranca.parcelas || []).map((p) => (p.id === pid ? { ...p, ...patch } : p)) })
  const adicionarParcela = () => {
    const ps = cobranca.parcelas || []
    const ultima = ps[ps.length - 1]
    setCobranca({ parcelas: [...ps, { id: `p${ps.length + 1}-${Math.random().toString(36).slice(2, 6)}`, valor: null, vencimento: ultima ? mesesDepois(ultima.vencimento, 1) : primeiroVenc }] })
  }

  // ---- link de cadastro ----
  const gerarLink = async () => {
    if (!user || ocupado) return
    if (!(await salvar(true))) return
    setOcupado('link')
    try {
      const token = novoTokenDoCadastro(edit.nome)
      await atualizar('fechamentos', edit.id, {
        cadastroToken: token,
        cadastroExpiraEm: new Date(Date.now() + dias * 24 * 60 * 60 * 1000).toISOString(),
        cadastroEnviadoEm: agora(),
        ...(edit.status === 'rascunho' ? { status: 'aguardando-cadastro' } : {}),
        atualizadoEm: agora(),
      })
      const url = `${window.location.origin}/cadastro/${token}`
      try { await navigator.clipboard.writeText(url) } catch { /* o link aparece na tela */ }
      toast.success(edit.cadastroToken ? "Link trocado e copiado" : "Link gerado e copiado", { description: `Vale por ${dias} dias.${edit.cadastroToken ? ' O anterior parou de abrir.' : ''}` })
    } catch {
      toast.error("Não deu para gerar o link")
    } finally { setOcupado(null) }
  }
  const copiarLink = async () => {
    try { await navigator.clipboard.writeText(linkUrl); toast.success("Link copiado") } catch { toast("Copie o link na caixa acima") }
  }
  const abrirWhatsApp = () => {
    const tel = so(edit.telefone || '')
    const numero = tel ? (tel.length <= 11 ? `55${tel}` : tel) : ''
    window.open(`https://wa.me/${numero}?text=${encodeURIComponent(mensagemDoLink(edit.decisor || edit.nome, linkUrl))}`, '_blank', 'noopener')
  }

  // ---- cadastro (gestor) ----
  const salvarCadastro = async () => {
    const erros = validarCadastro(cadastro)
    setErrosCadastro(erros)
    if (Object.keys(erros).length) { toast.error("Confira os campos destacados"); return }
    setOcupado('cadastro')
    try {
      const dados: Record<string, string> = { ...limparCadastro(cadastro), editadoEm: agora() }
      const { data, error } = await db.from('commercial_closing_private')
        .upsert({ fechamento_id: edit.id, data: dados, origem: 'equipe', updated_by: user?.id ?? null }, { onConflict: 'fechamento_id' })
        .select('fechamento_id')
      if (error) throw error
      if (!data?.length) throw new Error('sem permissão')
      await atualizar('fechamentos', edit.id, {
        cadastroNome: (dados.nomeFantasia || dados.razaoSocial || '').slice(0, 120),
        ...(edit.status === 'rascunho' || edit.status === 'aguardando-cadastro' ? { status: 'cadastro-recebido', cadastroRecebidoEm: agora() } : {}),
        atualizadoEm: agora(),
      })
      setEditandoCadastro(false)
      toast.success("Cadastro salvo")
    } catch {
      toast.error("Não deu para salvar o cadastro")
    } finally { setOcupado(null) }
  }

  // ---- conclusão ----
  const concluir = async (criarMesmoAssim = false) => {
    if (ocupado) return
    if (vincular && !clienteEscolhido) { toast.error("Escolha o cliente para vincular"); return }
    if (!(await salvar(true))) return
    setOcupado('concluir')
    try {
      const r = await chamarFechamento({ acao: 'concluir', fechamentoId: edit.id, agencyClientId: vincular ? clienteEscolhido?.id : undefined, criarMesmoAssim })
      if (!r.ok) {
        if (r.codigo === 'nome-duplicado' && r.clienteExistente) setDuplicado(r.clienteExistente)
        toast.error(r.error || "Não deu para concluir")
        return
      }
      setDuplicado(null)
      qc.invalidateQueries({ queryKey: ['agency-clients'] })
      if (r.jaConcluido) toast("Este fechamento já tinha virado cliente")
      else toast.success(r.criado ? "Cliente criado em Clientes Agência" : "Contrato novo vinculado ao cliente")
      // mesmo passo de Clientes Agência ao criar: gera o onboarding e as recorrências (com o login de quem concluiu)
      if (r.criado && r.accountId) {
        try {
          const { data, error } = await supabase.rpc('ensure_client_task_setup' as any, { p_account_id: r.accountId })
          if (error) throw error
          const row = Array.isArray(data) ? data[0] : data
          if ((row?.onboarding_created || 0) > 0 || (row?.series_created || 0) > 0) {
            toast.success(`Onboarding: ${row.onboarding_created || 0} card(s) + ${row.series_created || 0} recorrência(s) criada(s).`)
          }
          qc.invalidateQueries({ queryKey: ['agency-tasks'] })
          qc.invalidateQueries({ queryKey: ['agency-task-series'] })
        } catch {
          toast.error("Cliente criado, mas as tarefas de onboarding não foram geradas. Abra o cliente em Clientes Agência e salve.")
        }
      }
    } finally { setOcupado(null) }
  }

  // ---- contrato ----
  const gerarContrato = async () => {
    if (ocupado || !modelo) return
    if (!(await salvar(true))) return
    setOcupado('contrato')
    try {
      const m = modelosContrato?.modelos.find((x) => x.id === modelo)
      const r = await chamarFechamento({ acao: 'contrato', fechamentoId: edit.id, modelo, modeloNome: m?.nome || modelo })
      if (!r.ok) { toast.error(r.error || "Não deu para gerar o rascunho"); return }
      toast.success(r.existente ? "O rascunho deste fechamento já existia" : "Rascunho do contrato criado", {
        description: r.validacao?.erros?.length ? `Pendências no contrato: ${r.validacao.erros.join(' ')}` : 'Revise e envie para assinatura no sistema de contratos.',
      })
      if (r.contrato?.url) window.open(r.contrato.url, '_blank', 'noopener')
    } finally { setOcupado(null) }
  }

  const mudarStatus = async (status: 'cancelado' | 'rascunho') => {
    setOcupado('status')
    try {
      const volta = status === 'rascunho' ? (edit.cadastroRecebidoEm ? 'cadastro-recebido' : edit.cadastroToken ? 'aguardando-cadastro' : 'rascunho') : status
      await atualizar('fechamentos', edit.id, { status: volta, atualizadoEm: agora() })
      toast.success(status === 'cancelado' ? "Fechamento cancelado" : "Fechamento reaberto")
    } catch { toast.error("Não deu para mudar o status") } finally { setOcupado(null) }
  }

  const st = rotuloStatus(edit.status)
  const fim = fimDoContrato(edit.inicio, edit.projeto ? undefined : edit.meses)

  return (
    <Dialog open={aberto} onOpenChange={(v) => { if (!v) onFechar() }}>
      <DialogContent className="max-w-3xl max-h-[92vh] overflow-y-auto rounded-[2rem]">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 flex-wrap">
            {edit.nome || 'Fechamento'}
            <Badge className={cn("border-none text-[10px] font-black uppercase", st.classe)}>{st.rotulo}</Badge>
          </DialogTitle>
          <DialogDescription>
            {edit.linhaNome || 'Sem linha'}{edit.propostaId && <> · <Link to={`/admin/comercial?proposta=${edit.propostaId}`} className="text-[#C2410C] font-bold hover:underline">proposta</Link></>}
            {edit.diagnosticoId && <> · <Link to={`/admin/comercial/diagnostico/${edit.diagnosticoId}`} className="text-[#C2410C] font-bold hover:underline">diagnóstico</Link></>}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-5">
          {/* negócio */}
          <Bloco titulo="O negócio" icone={<Building2 className="w-3.5 h-3.5" />}>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <Campo rotulo="Nome do cliente">
                <Input value={edit.nome || ''} disabled={travado} onChange={(e) => set({ nome: e.target.value })} className="rounded-xl h-10" />
              </Campo>
              <Campo rotulo="Decisor">
                <Input value={edit.decisor || ''} disabled={travado} onChange={(e) => set({ decisor: e.target.value })} className="rounded-xl h-10" />
              </Campo>
              <Campo rotulo="WhatsApp do decisor">
                <Input value={edit.telefone || ''} disabled={travado} placeholder="(35) 99999-0000" onChange={(e) => set({ telefone: e.target.value })} className="rounded-xl h-10" />
              </Campo>
            </div>
            <Campo rotulo="Serviços e entregas combinados">
              <Textarea rows={2} value={edit.servicos || ''} disabled={travado} onChange={(e) => set({ servicos: e.target.value })} className="rounded-xl text-sm" />
            </Campo>
            <div>
              <p className="text-[10px] uppercase font-black tracking-widest text-slate-400 mb-1.5">Serviços que a operação vai atender (Clientes Agência)</p>
              <div className="flex flex-wrap gap-x-5 gap-y-2">
                {SERVICOS_OPERACAO.map((s) => (
                  <label key={s.id} className="flex items-center gap-2 text-sm text-slate-600">
                    <Checkbox checked={!!edit.operacao?.[s.id]} disabled={travado}
                      onCheckedChange={(v) => set({ operacao: { ...(edit.operacao || {}), [s.id]: v === true } })} />
                    {s.rotulo}
                  </label>
                ))}
              </div>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <Campo rotulo="Início">
                <Input type="date" value={edit.inicio || ''} disabled={travado} onChange={(e) => set({ inicio: e.target.value })} className="rounded-xl h-10" />
              </Campo>
              {!edit.projeto && (
                <Campo rotulo="Meses de contrato">
                  <InputNumero value={edit.meses ?? null} disabled={travado} onValor={(v) => set({ meses: v ?? undefined })} className="rounded-xl h-10" />
                </Campo>
              )}
              <Campo rotulo="Dia do vencimento">
                <InputNumero value={edit.diaVencimento ?? null} disabled={travado} placeholder="1 a 31"
                  onValor={(v) => set({ diaVencimento: v == null ? null : Math.min(31, Math.max(1, v)) })} className="rounded-xl h-10" />
              </Campo>
              {!edit.projeto && (
                <Campo rotulo="Valor mensal">
                  <InputNumero value={edit.valorMensal ?? null} decimais={2} prefixo="R$" disabled={travado} onValor={(v) => set({ valorMensal: v })} className="rounded-xl h-10 font-bold" />
                </Campo>
              )}
            </div>
            {fim && <p className="text-[11px] text-slate-400">Vigência até {fim.split('-').reverse().join('/')} (início + {edit.meses} meses, como em Clientes Agência).</p>}
            {!edit.projeto && (
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <Campo rotulo="Do mensal: tráfego">
                  <InputNumero value={edit.valorMensalTp ?? null} decimais={2} prefixo="R$" disabled={travado} onValor={(v) => set({ valorMensalTp: v })} className="rounded-xl h-10" />
                </Campo>
                <Campo rotulo="Do mensal: social">
                  <InputNumero value={edit.valorMensalSm ?? null} decimais={2} prefixo="R$" disabled={travado} onValor={(v) => set({ valorMensalSm: v })} className="rounded-xl h-10" />
                </Campo>
                <Campo rotulo="Implantação">
                  <InputNumero value={edit.implantacao?.valor ?? null} decimais={2} prefixo="R$" disabled={travado}
                    onValor={(v) => set({ implantacao: { ...(edit.implantacao || {}), valor: v } })} className="rounded-xl h-10" />
                </Campo>
                <Campo rotulo="Implantação em">
                  <Select value={String(edit.implantacao?.parcelas || 1)} disabled={travado}
                    onValueChange={(v) => set({ implantacao: { ...(edit.implantacao || {}), parcelas: Number(v) } })}>
                    <SelectTrigger className="rounded-xl h-10 text-sm"><SelectValue /></SelectTrigger>
                    <SelectContent>{Array.from({ length: 12 }, (_, i) => i + 1).map((n) => <SelectItem key={n} value={String(n)}>{n}x</SelectItem>)}</SelectContent>
                  </Select>
                </Campo>
              </div>
            )}
            <Campo rotulo="Notas do fechamento (vão para as observações do cliente)">
              <Textarea rows={2} value={edit.notas || ''} disabled={travado} onChange={(e) => set({ notas: e.target.value })} className="rounded-xl text-sm" />
            </Campo>
          </Bloco>

          {/* pagamento */}
          <Bloco titulo="Condições de pagamento" icone={<Landmark className="w-3.5 h-3.5" />} cor="border-emerald-100 bg-emerald-50/40">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <Campo rotulo="Valor total do contrato">
                <InputNumero value={cobranca.valorTotal ?? null} decimais={2} prefixo="R$" disabled={travado} className="rounded-xl h-10 font-bold"
                  onValor={(v) => setCobranca({ valorTotal: v })} />
              </Campo>
              <Campo rotulo="Forma de pagamento">
                <Select value={cobranca.forma || undefined} disabled={travado} onValueChange={(v) => aplicarForma(v as FormaPagamento)}>
                  <SelectTrigger className="rounded-xl h-10 text-sm"><SelectValue placeholder="Escolher…" /></SelectTrigger>
                  <SelectContent>{FORMAS_PAGAMENTO.map((f) => <SelectItem key={f.id} value={f.id} className="text-sm">{f.rotulo}</SelectItem>)}</SelectContent>
                </Select>
              </Campo>
            </div>
            {cobranca.forma && <p className="text-[11px] text-slate-500">{FORMAS_PAGAMENTO.find((f) => f.id === cobranca.forma)?.descricao}</p>}

            {(cobranca.forma === 'avista' || cobranca.forma === 'cartao' || cobranca.forma === 'misto') && (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                {cobranca.forma === 'misto' && (
                  <Campo rotulo="Parte à vista">
                    <InputNumero value={cobranca.valorAvista ?? null} decimais={2} prefixo="R$" disabled={travado} className="rounded-xl h-10"
                      onValor={(avista) => setCobranca({
                        valorAvista: avista,
                        valorCartao: cobranca.valorTotal != null && avista != null ? Math.round((cobranca.valorTotal - avista) * 100) / 100 : cobranca.valorCartao,
                      })} />
                  </Campo>
                )}
                {(cobranca.forma === 'cartao' || cobranca.forma === 'misto') && (
                  <>
                    <Campo rotulo="No cartão">
                      <InputNumero decimais={2} prefixo="R$" disabled={travado} className="rounded-xl h-10"
                        value={cobranca.forma === 'cartao' ? (cobranca.valorCartao ?? cobranca.valorTotal ?? null) : (cobranca.valorCartao ?? null)}
                        onValor={(v) => setCobranca({ valorCartao: v })} />
                    </Campo>
                    <Campo rotulo="Parcelas no cartão">
                      <Select value={String(cobranca.parcelasCartao || 1)} disabled={travado} onValueChange={(v) => setCobranca({ parcelasCartao: Number(v) })}>
                        <SelectTrigger className="rounded-xl h-10 text-sm"><SelectValue /></SelectTrigger>
                        <SelectContent>{Array.from({ length: 12 }, (_, i) => i + 1).map((n) => <SelectItem key={n} value={String(n)}>{n}x</SelectItem>)}</SelectContent>
                      </Select>
                    </Campo>
                  </>
                )}
                <Campo rotulo="Data do pagamento">
                  <Input type="date" value={cobranca.dataPagamento || ''} disabled={travado} className="rounded-xl h-10" onChange={(e) => setCobranca({ dataPagamento: e.target.value })} />
                </Campo>
              </div>
            )}

            {cobranca.forma === 'parcelado' && (
              <div className="space-y-3">
                {!travado && (
                  <div className="flex items-end gap-2 flex-wrap rounded-xl bg-white/60 px-3 py-2.5">
                    <Campo rotulo="Parcelas">
                      <Input type="number" min={1} max={36} value={qtdParcelas} className="rounded-xl h-9 w-20"
                        onChange={(e) => setQtdParcelas(Math.max(1, Math.min(36, Number(e.target.value) || 1)))} />
                    </Campo>
                    <Campo rotulo="1º vencimento">
                      <Input type="date" value={primeiroVenc} className="rounded-xl h-9" onChange={(e) => setPrimeiroVenc(e.target.value)} />
                    </Campo>
                    <Campo rotulo="Entrada maior (opcional)">
                      <InputNumero value={entradaMaior} decimais={2} placeholder="R$" className="rounded-xl h-9 w-32" onValor={setEntradaMaior} />
                    </Campo>
                    <Button variant="outline" size="sm" disabled={!cobranca.valorTotal || !primeiroVenc} className="h-9 rounded-xl text-xs font-bold"
                      onClick={() => setCobranca({ parcelas: gerarParcelas(cobranca.valorTotal || 0, qtdParcelas, primeiroVenc, entradaMaior) })}>
                      <Wand2 className="w-3.5 h-3.5 mr-1.5" /> Gerar parcelas
                    </Button>
                  </div>
                )}
                {!!(cobranca.parcelas || []).length && (
                  <div className="space-y-1.5">
                    {(cobranca.parcelas || []).map((p, i) => (
                      <div key={p.id} className="flex items-center gap-2 flex-wrap bg-white/60 rounded-xl px-3 py-2">
                        <span className="text-[11px] font-black text-slate-400 w-6">{i + 1}ª</span>
                        <InputNumero value={p.valor} decimais={2} disabled={travado} className="rounded-lg h-9 w-32 text-sm" onValor={(v) => mexerParcela(p.id, { valor: v })} />
                        <Input type="date" value={p.vencimento} disabled={travado} className="rounded-lg h-9 w-40 text-sm" onChange={(e) => mexerParcela(p.id, { vencimento: e.target.value })} />
                        {!travado && (
                          <button type="button" aria-label="Remover parcela" onClick={() => setCobranca({ parcelas: (cobranca.parcelas || []).filter((x) => x.id !== p.id) })}
                            className="ml-auto w-8 h-8 rounded-lg flex items-center justify-center text-slate-300 hover:text-destructive">
                            <X className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    ))}
                    {!travado && (
                      <Button variant="ghost" size="sm" onClick={adicionarParcela} className="h-8 rounded-xl text-xs font-bold text-slate-500">
                        <Plus className="w-3.5 h-3.5 mr-1.5" /> Adicionar parcela
                      </Button>
                    )}
                  </div>
                )}
              </div>
            )}

            {!!cobranca.forma && !!cobranca.valorTotal && (
              diferenca === 0 ? (
                <p className="text-[11px] text-emerald-700 font-bold">{resumoPagamento(cobranca)}</p>
              ) : (
                <p className="text-[11px] text-amber-700 bg-amber-50 rounded-xl px-3 py-2">
                  A distribuição não fecha com o total: {diferenca > 0 ? `faltam ${brl(Math.abs(diferenca))}` : `sobram ${brl(Math.abs(diferenca))}`}.
                </p>
              )
            )}
            <Campo rotulo="Observações do pagamento">
              <Input value={cobranca.observacoes || ''} disabled={travado} className="rounded-xl h-10" onChange={(e) => setCobranca({ observacoes: e.target.value })} />
            </Campo>
          </Bloco>

          {/* link de cadastro */}
          <Bloco titulo="Cadastro do cliente" icone={<Link2 className="w-3.5 h-3.5" />} cor="border-[#FFD3B0] bg-[#FFD3B0]/20"
            descricao="O cliente preenche empresa, endereço e quem assina num link sem login. Os dados ficam visíveis só para Owner e Admin.">
            {edit.cadastroRecebidoEm ? (
              <p className="text-xs font-bold text-emerald-700 flex items-center gap-1.5">
                <Check className="w-3.5 h-3.5" /> Cadastro recebido em {new Date(edit.cadastroRecebidoEm).toLocaleString('pt-BR')}{edit.cadastroNome ? ` · ${edit.cadastroNome}` : ''}
              </p>
            ) : (
              <p className="text-xs text-slate-500">Ainda sem cadastro.</p>
            )}
            {!travado && (
              <>
                {linkUrl && (
                  <div className="flex items-center gap-1.5">
                    <Input readOnly value={linkUrl} className={cn("rounded-xl h-9 text-xs", !linkVivo && "line-through text-slate-400")} onFocus={(e) => e.currentTarget.select()} />
                    <Button variant="outline" size="sm" className="h-9 rounded-xl" onClick={copiarLink} disabled={!linkVivo} aria-label="Copiar link"><Copy className="w-3.5 h-3.5" /></Button>
                    <Button variant="outline" size="sm" className="h-9 rounded-xl text-xs font-bold" onClick={abrirWhatsApp} disabled={!linkVivo}>
                      <MessageCircle className="w-3.5 h-3.5 mr-1.5" /> WhatsApp
                    </Button>
                  </div>
                )}
                {linkVence && <p className="text-[11px] text-slate-400">{linkVivo ? `Vale até ${linkVence.toLocaleDateString('pt-BR')}.` : 'Este link venceu.'} O cliente pode reenviar até o fechamento ser concluído.</p>}
                <div className="flex items-center gap-2 flex-wrap">
                  <Select value={String(dias)} onValueChange={(v) => setDias(Number(v))}>
                    <SelectTrigger className="rounded-xl h-9 w-32 text-xs"><SelectValue /></SelectTrigger>
                    <SelectContent>{VALIDADES.map((d) => <SelectItem key={d} value={String(d)} className="text-xs">Vale {d} dias</SelectItem>)}</SelectContent>
                  </Select>
                  <Button size="sm" onClick={gerarLink} disabled={!!ocupado || salvando}
                    className="h-9 rounded-xl text-xs font-bold bg-[#F58634] hover:bg-[#C2410C] text-white">
                    {ocupado === 'link' ? <Loader2 className="w-3.5 h-3.5 mr-1.5 animate-spin" /> : <Link2 className="w-3.5 h-3.5 mr-1.5" />}
                    {linkUrl ? 'Trocar link de cadastro' : 'Gerar link de cadastro'}
                  </Button>
                </div>
              </>
            )}

            {gestor ? (
              cadastroCarregado && (
                editandoCadastro ? (
                  <div className="rounded-2xl bg-white p-4 space-y-4">
                    <FormularioCadastro compacto valores={cadastro} erros={errosCadastro}
                      onMudar={(patch) => { setCadastro((v) => ({ ...v, ...patch })); setErrosCadastro((e) => { const n = { ...e }; Object.keys(patch).forEach((k) => delete n[k]); return n }) }} />
                    <div className="flex gap-2">
                      <Button size="sm" onClick={salvarCadastro} disabled={!!ocupado} className="h-9 rounded-xl text-xs font-bold">
                        {ocupado === 'cadastro' ? <Loader2 className="w-3.5 h-3.5 mr-1.5 animate-spin" /> : <Save className="w-3.5 h-3.5 mr-1.5" />} Salvar cadastro
                      </Button>
                      <Button variant="ghost" size="sm" className="h-9 rounded-xl text-xs" onClick={() => setEditandoCadastro(false)}>Fechar</Button>
                    </div>
                  </div>
                ) : (
                  <div className="space-y-2">
                    {Object.keys(cadastro).some((k) => CAMPOS_CADASTRO.some((c) => c.id === k)) && (
                      <div className="rounded-2xl bg-white p-4 grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-1.5 text-xs">
                        <Dado rotulo="Razão social" valor={cadastro.razaoSocial} />
                        <Dado rotulo="Nome fantasia" valor={cadastro.nomeFantasia} />
                        <Dado rotulo="CNPJ / CPF" valor={cadastro.documento} />
                        <Dado rotulo="Instagram" valor={cadastro.instagram} />
                        <Dado rotulo="Endereço" valor={enderecoEmLinha(cadastro)} largo />
                        <Dado rotulo="Representante" valor={[cadastro.repNome, cadastro.repCargo].filter(Boolean).join(' · ')} />
                        <Dado rotulo="CPF do representante" valor={cadastro.repCpf} />
                        <Dado rotulo="E-mail" valor={cadastro.repEmail} />
                        <Dado rotulo="Telefone" valor={cadastro.repTelefone} />
                        <Dado rotulo="Financeiro" valor={[cadastro.emailFinanceiro, cadastro.telefoneFinanceiro].filter(Boolean).join(' · ')} />
                        <Dado rotulo="Inscrição municipal" valor={cadastro.inscricaoMunicipal} />
                        <Dado rotulo="Observações" valor={cadastro.observacoes} largo />
                      </div>
                    )}
                    {!travado && (
                      <Button variant="outline" size="sm" className="h-9 rounded-xl text-xs font-bold" onClick={() => setEditandoCadastro(true)}>
                        {edit.cadastroRecebidoEm ? 'Corrigir cadastro' : 'Preencher cadastro à mão'}
                      </Button>
                    )}
                  </div>
                )
              )
            ) : (
              <p className="text-[11px] text-slate-400 flex items-center gap-1.5"><Lock className="w-3 h-3" /> Os dados do cadastro aparecem só para Owner e Admin.</p>
            )}
          </Bloco>

          {/* conclusão */}
          <Bloco titulo="Virar cliente" icone={<UserCheck className="w-3.5 h-3.5" />}
            descricao="Cria o cliente em Clientes Agência com o contrato atual (valor, início, meses e vencimento) — ou registra um contrato novo num cliente que já existe. Não cria login.">
            {edit.agencyClientId ? (
              <p className="text-sm font-bold text-emerald-700 flex items-center gap-1.5">
                <Check className="w-4 h-4" /> {edit.clienteVinculado ? 'Vinculado a' : 'Cliente criado:'} {edit.agencyClientNome || 'cliente'}
                <Link to="/admin/clientes" className="text-xs text-[#C2410C] hover:underline ml-1">abrir Clientes Agência</Link>
              </p>
            ) : !gestor ? (
              <p className="text-[11px] text-slate-400 flex items-center gap-1.5"><Lock className="w-3 h-3" /> Só Owner e Admin concluem o fechamento.</p>
            ) : edit.status === 'cancelado' ? (
              <p className="text-xs text-slate-400">Reabra o fechamento para concluir.</p>
            ) : (
              <div className="space-y-3">
                <label className="flex items-center gap-2 text-sm text-slate-600">
                  <Checkbox checked={vincular} onCheckedChange={(v) => { setVincular(v === true); setClienteEscolhido(null) }} />
                  Já é cliente (renovação ou contrato novo): vincular a um cliente existente
                </label>
                {vincular && (
                  clienteEscolhido ? (
                    <p className="text-sm text-slate-700">Vincular a <b>{clienteEscolhido.name}</b> <button type="button" className="text-xs text-[#C2410C] hover:underline ml-1" onClick={() => setClienteEscolhido(null)}>trocar</button></p>
                  ) : (
                    <SeletorCliente clientes={clientesAgencia} onEscolher={setClienteEscolhido} />
                  )
                )}
                {duplicado && !vincular && (
                  <div className="rounded-xl bg-amber-50 px-3 py-2 text-xs text-amber-800 space-y-2">
                    <p>Já existe um cliente chamado <b>{duplicado.name}</b>.</p>
                    <div className="flex gap-2 flex-wrap">
                      <Button size="sm" variant="outline" className="h-8 rounded-xl text-xs" onClick={() => { setVincular(true); setClienteEscolhido(duplicado); setDuplicado(null) }}>Vincular a ele</Button>
                      <Button size="sm" variant="ghost" className="h-8 rounded-xl text-xs" onClick={() => concluir(true)}>É outro cliente: criar mesmo assim</Button>
                    </div>
                  </div>
                )}
                {!edit.cadastroRecebidoEm && <p className="text-[11px] text-amber-700">O cadastro ainda não chegou — dá para concluir, mas o contrato precisa dele.</p>}
                <Button size="sm" onClick={() => concluir(false)} disabled={!!ocupado || salvando || (vincular && !clienteEscolhido)}
                  className="h-9 rounded-xl text-xs font-bold bg-[#F58634] hover:bg-[#C2410C] text-white">
                  {ocupado === 'concluir' ? <Loader2 className="w-3.5 h-3.5 mr-1.5 animate-spin" /> : <UserCheck className="w-3.5 h-3.5 mr-1.5" />}
                  {vincular ? 'Concluir e vincular' : 'Concluir e virar cliente'}
                </Button>
              </div>
            )}
          </Bloco>

          {/* contrato */}
          <Bloco titulo="Contrato" icone={<FileSignature className="w-3.5 h-3.5" />}
            descricao="Cria um RASCUNHO no sistema de contratos (contratos.example.com) com o cadastro e os valores. A revisão e o envio para assinatura acontecem lá.">
            {edit.contrato?.url && (
              <a href={edit.contrato.url} target="_blank" rel="noreferrer" className="text-sm font-bold text-[#C2410C] hover:underline inline-flex items-center gap-1.5">
                <ExternalLink className="w-3.5 h-3.5" /> Rascunho #{edit.contrato.id}{edit.contrato.modeloNome ? ` · ${edit.contrato.modeloNome}` : ''}
              </a>
            )}
            {!gestor ? (
              <p className="text-[11px] text-slate-400 flex items-center gap-1.5"><Lock className="w-3 h-3" /> Só Owner e Admin geram o contrato.</p>
            ) : edit.status === 'cancelado' ? null : (
              <div className="space-y-2">
                {erroModelos ? (
                  <p className="text-xs text-amber-700 bg-amber-50 rounded-xl px-3 py-2">{(erroModelos as Error).message}</p>
                ) : (
                  <div className="flex items-center gap-2 flex-wrap">
                    <Select value={modelo || undefined} onValueChange={setModelo} disabled={carregandoModelos || !!edit.contrato}>
                      <SelectTrigger className="rounded-xl h-9 w-72 text-xs"><SelectValue placeholder={carregandoModelos ? 'Carregando modelos…' : 'Modelo do contrato'} /></SelectTrigger>
                      <SelectContent>
                        {(modelosContrato?.modelos || []).map((m) => (
                          <SelectItem key={m.id} value={m.id} className="text-xs">{m.nome}{m.grupo ? ` · ${m.grupo}` : ''}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <Button size="sm" variant="outline" onClick={gerarContrato} disabled={!!ocupado || salvando || !modelo || carregandoModelos}
                      className="h-9 rounded-xl text-xs font-bold">
                      {ocupado === 'contrato' ? <Loader2 className="w-3.5 h-3.5 mr-1.5 animate-spin" /> : <FileSignature className="w-3.5 h-3.5 mr-1.5" />}
                      {edit.contrato ? 'Abrir rascunho' : 'Gerar rascunho do contrato'}
                    </Button>
                  </div>
                )}
                {edit.contrato && <p className="text-[11px] text-slate-400">Cada fechamento tem um rascunho só. Para trocar o modelo, ajuste no próprio sistema de contratos.</p>}
              </div>
            )}
          </Bloco>
        </div>

        <div className="flex items-center gap-2 flex-wrap pt-2 border-t border-slate-100">
          {!travado && (
            <Button onClick={() => salvar()} disabled={salvando || !!ocupado} className="h-10 rounded-xl text-xs font-bold">
              {salvando ? <Loader2 className="w-3.5 h-3.5 mr-1.5 animate-spin" /> : <Save className="w-3.5 h-3.5 mr-1.5" />} Salvar
            </Button>
          )}
          <div className="ml-auto flex gap-2">
            {edit.status === 'cancelado' ? (
              <Button variant="ghost" size="sm" onClick={() => mudarStatus('rascunho')} disabled={!!ocupado} className="h-10 rounded-xl text-xs font-bold">Reabrir</Button>
            ) : edit.status !== 'concluido' && (
              <Button variant="ghost" size="sm" onClick={() => mudarStatus('cancelado')} disabled={!!ocupado} className="h-10 rounded-xl text-xs font-bold text-slate-400 hover:text-destructive">Cancelar fechamento</Button>
            )}
            <Button variant="outline" onClick={onFechar} className="h-10 rounded-xl text-xs font-bold">Fechar</Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  )
}

/** Lista Clientes Agência para vincular (veio do vincular-cliente do Hub). */
function SeletorCliente({ clientes, onEscolher }: {
  clientes: { id: string; name: string; status: string }[] | undefined
  onEscolher: (c: { id: string; name: string }) => void
}) {
  const [busca, setBusca] = useState('')
  const filtrados = useMemo(() => {
    const termo = busca.trim().toLowerCase()
    return (clientes || [])
      .filter((c) => !termo || (c.name || '').toLowerCase().includes(termo))
      .sort((a, b) => (a.status === 'ativo' ? 0 : 1) - (b.status === 'ativo' ? 0 : 1))
      .slice(0, 40)
  }, [clientes, busca])
  return (
    <div className="space-y-2">
      <div className="relative">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
        <Input value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Buscar o cliente pelo nome…" className="pl-9 rounded-xl h-10 bg-white" />
      </div>
      <div className="max-h-60 overflow-y-auto space-y-1.5">
        {!clientes ? (
          <p className="text-xs text-slate-400 py-3 text-center">Carregando clientes…</p>
        ) : !filtrados.length ? (
          <p className="text-xs text-slate-400 py-3 text-center">Nenhum cliente com esse nome.</p>
        ) : filtrados.map((c) => (
          <button key={c.id} type="button" onClick={() => onEscolher(c)}
            className="w-full text-left rounded-xl bg-white border border-slate-100 hover:border-[#F58634]/40 hover:bg-[#FFD3B0]/20 px-3 py-2 transition-colors">
            <p className="text-sm font-bold text-slate-800 truncate flex items-center gap-2">
              {c.name}
              {c.status !== 'ativo' && <Badge variant="outline" className="text-[9px] font-black uppercase border-slate-200 text-slate-400">{c.status}</Badge>}
            </p>
          </button>
        ))}
      </div>
    </div>
  )
}

function Bloco({ titulo, icone, descricao, cor, children }: { titulo: string; icone?: React.ReactNode; descricao?: string; cor?: string; children: React.ReactNode }) {
  return (
    <div className={cn("rounded-2xl border p-4 md:p-5 space-y-4", cor || "border-slate-100")}>
      <div>
        <p className="text-[10px] uppercase font-black tracking-widest text-slate-500 flex items-center gap-1.5">{icone} {titulo}</p>
        {descricao && <p className="text-xs text-slate-400 mt-0.5">{descricao}</p>}
      </div>
      {children}
    </div>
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

function Dado({ rotulo, valor, largo }: { rotulo: string; valor?: string; largo?: boolean }) {
  if (!valor) return null
  return (
    <p className={cn("text-slate-600", largo && "sm:col-span-2")}>
      <span className="text-slate-400">{rotulo}: </span>{valor}
    </p>
  )
}

import { useEffect, useState } from "react"
import { Link } from "react-router-dom"
import { Check, Copy, DollarSign, FileDown, Handshake, Link2, Loader2, Presentation, Save } from "lucide-react"
import { useAuth } from "@/hooks/useAuth"
import { Button } from "@/components/ui/button"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { toast } from "sonner"
import { cn } from "@/lib/utils"
import { novoTokenDoLink } from "@/lib/comercial/exportar"
import { brl } from "@/lib/comercial/comercial"
import { agora, millis, useDocsComercial } from "@/lib/comercial/docs"
import { InputNumero } from "@/components/comercial/InputNumero"

/** commercial_docs `links/{token}` — o link público de visualização. Datas em ISO. */
export interface LinkDaProposta {
  id: string
  propostaId: string
  expiraEm?: string | null
  revogado?: boolean
  visualizacoes?: number
  ultimaVisualizacao?: string | null
  criadoEm?: string | null
}

const emData = (v: unknown): Date | null => {
  const ms = millis(v)
  return ms ? new Date(ms) : null
}

const VALIDADES = [7, 15, 30]

/** O link que vale agora (o mais novo que não venceu nem foi desativado). */
export function linkAtivo(links: LinkDaProposta[], propostaId: string, agora = new Date()): LinkDaProposta | null {
  return links
    .filter((l) => l.propostaId === propostaId && !l.revogado && (emData(l.expiraEm)?.getTime() || 0) > agora.getTime())
    .sort((a, b) => (emData(b.criadoEm)?.getTime() || 0) - (emData(a.criadoEm)?.getTime() || 0))[0] || null
}


/**
 * Exporta o PDF da versão documento SEM abrir a apresentação: carrega
 * /admin/comercial/apresentar/{id}?imprimir=1 num iframe fora da tela, e a própria página
 * chama a impressão com o título "Proposta [nome]" — que o navegador usa
 * como nome do arquivo em "Salvar como PDF".
 */
export function exportarPdfDaProposta(propostaId: string) {
  const iframe = document.createElement('iframe')
  iframe.setAttribute('aria-hidden', 'true')
  iframe.tabIndex = -1
  // tamanho de verdade (fora da tela): a página monta o documento no layout de computador
  iframe.style.cssText = 'position:fixed;left:-10000px;top:0;width:1200px;height:900px;border:0;opacity:0;pointer-events:none'
  let removido = false
  const remover = () => { if (!removido) { removido = true; setTimeout(() => iframe.remove(), 500) } }
  iframe.onload = () => {
    try { iframe.contentWindow?.addEventListener('afterprint', remover, { once: true }) } catch { /* outra origem: não acontece */ }
  }
  setTimeout(remover, 180000)
  iframe.src = `/admin/comercial/apresentar/${encodeURIComponent(propostaId)}?imprimir=1`
  document.body.appendChild(iframe)
}

/**
 * As ações de uma proposta salva: apresentar, exportar o PDF e o link público
 * de visualização (7 dias por padrão; dá para trocar o link ou tirar do ar) e
 * o "Fechar negócio", que abre o fechamento em /admin/comercial/fechamentos.
 * Usado na lista de propostas e nas propostas do diagnóstico.
 */
export function AcoesDaProposta({ propostaId, nome, links, compacto, semApresentar, anexo, tcv, valorImplantacao }: {
  propostaId: string
  /** O restaurante (ou o decisor): entra no endereço do link. */
  nome?: string
  links: LinkDaProposta[]
  compacto?: boolean
  /** No gerador o "Apresentar" já existe ao lado (e salva antes). */
  semApresentar?: boolean
  /** Proposta-anexo (PDF subido, sem dados estruturados): não tem o que apresentar, exportar ou compartilhar — só "Fechar negócio". */
  anexo?: boolean
  /** Só faz sentido em proposta-anexo: ela não tem gerador, então o valor é marcado à mão aqui. */
  tcv?: number | null
  valorImplantacao?: number | null
}) {
  const { user } = useAuth()
  const { salvar, atualizar } = useDocsComercial()
  const [aberto, setAberto] = useState(false)
  const [dias, setDias] = useState(7)
  const [ocupado, setOcupado] = useState<null | 'gerar' | 'tirar'>(null)
  const [copiado, setCopiado] = useState(false)

  const ativo = linkAtivo(links, propostaId)
  const url = ativo ? `${window.location.origin}/proposta/${ativo.id}` : ''
  const vence = ativo ? emData(ativo.expiraEm) : null

  const copiar = async (texto: string) => {
    try { await navigator.clipboard.writeText(texto); setCopiado(true); setTimeout(() => setCopiado(false), 1800) }
    catch { toast("Copie o link na caixa acima") }
  }

  const gerar = async () => {
    if (!user || ocupado) return
    setOcupado('gerar')
    try {
      // trocar o link = o antigo para de abrir na hora
      if (ativo) await atualizar('links', ativo.id, { revogado: true, revogadoEm: agora(), revogadoPor: user.id })
      const token = novoTokenDoLink(nome)
      await salvar('links', token, {
        propostaId,
        expiraEm: new Date(Date.now() + dias * 24 * 60 * 60 * 1000).toISOString(),
        criadoPor: user.id, criadoEm: agora(), revogado: false,
      })
      const novo = `${window.location.origin}/proposta/${token}`
      await copiar(novo)
      toast.success(ativo ? "Link trocado e copiado" : "Link gerado e copiado", { description: `Vale por ${dias} dias.${ativo ? ' O anterior parou de abrir.' : ''}` })
    } catch {
      toast.error("Não deu para gerar o link")
    } finally { setOcupado(null) }
  }

  const tirarDoAr = async () => {
    if (!user || !ativo || ocupado) return
    setOcupado('tirar')
    try {
      await atualizar('links', ativo.id, { revogado: true, revogadoEm: agora(), revogadoPor: user.id })
      toast.success("Link tirado do ar", { description: "Quem abrir agora vê que a proposta está indisponível." })
    } catch {
      toast.error("Não deu para tirar o link do ar")
    } finally { setOcupado(null) }
  }

  return (
    <div className="flex items-center gap-1 flex-wrap">
      {!semApresentar && !anexo && (
        <Link to={`/admin/comercial/apresentar/${propostaId}`} target="_blank" rel="noreferrer"
          className="h-9 px-3 rounded-xl text-xs font-bold text-primary hover:bg-primary/5 inline-flex items-center">
          <Presentation className="w-3.5 h-3.5 mr-1.5" /> Apresentar
        </Link>
      )}
      {!anexo && (
      <Button variant="ghost" size="sm" className="h-9 rounded-xl text-xs font-bold text-slate-500"
        title="Baixa a versão documento em PDF, já com o nome &quot;Proposta [cliente]&quot;"
        onClick={() => {
          exportarPdfDaProposta(propostaId)
          toast("Preparando o PDF…", { description: "Na janela de impressão, escolha “Salvar como PDF”. O nome já vem como Proposta [cliente]." })
        }}>
        <FileDown className="w-3.5 h-3.5 mr-1.5" /> PDF
      </Button>
      )}
      {!anexo && (
      <Popover open={aberto} onOpenChange={setAberto}>
        <PopoverTrigger asChild>
          <Button variant="ghost" size="sm" className={cn("h-9 rounded-xl text-xs font-bold", ativo ? "text-emerald-600" : "text-slate-500")}>
            <Link2 className="w-3.5 h-3.5 mr-1.5" /> {compacto ? 'Link' : ativo ? 'Link ativo' : 'Link'}
          </Button>
        </PopoverTrigger>
        <PopoverContent align="end" className="w-[min(360px,calc(100vw-1rem))] rounded-2xl p-4 space-y-3">
          <div>
            <p className="text-sm font-bold text-slate-800">Link de visualização</p>
            <p className="text-[11px] text-slate-500">A proposta como na apresentação, sem login. Sai do ar sozinho no fim do prazo. Mostra sempre a última versão salva.</p>
          </div>
          {ativo ? (
            <>
              <div className="flex items-center gap-1.5">
                <input readOnly value={url} onFocus={(e) => e.currentTarget.select()} aria-label="Link da proposta"
                  className="flex-1 min-w-0 h-9 rounded-lg border border-slate-200 bg-slate-50 px-2 text-xs text-slate-700" />
                <Button size="sm" className="h-9 rounded-lg text-xs font-bold shrink-0" onClick={() => copiar(url)}>
                  {copiado ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                </Button>
              </div>
              <p className="text-[11px] text-slate-500">
                Vale até <b>{vence?.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })}</b>
                {' · '}{ativo.visualizacoes ? `aberto ${ativo.visualizacoes} ${ativo.visualizacoes === 1 ? 'vez' : 'vezes'}` : 'ainda não foi aberto'}
              </p>
            </>
          ) : (
            <p className="text-xs text-slate-500">Nenhum link ativo para esta proposta.</p>
          )}
          <div className="flex items-center gap-2 flex-wrap">
            <div className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5" role="radiogroup" aria-label="Validade do link">
              {VALIDADES.map((d) => (
                <button key={d} type="button" role="radio" aria-checked={dias === d} onClick={() => setDias(d)}
                  className={cn("h-7 px-2.5 rounded-md text-[11px] font-bold", dias === d ? "bg-white text-primary shadow-sm" : "text-slate-500")}>
                  {d} dias
                </button>
              ))}
            </div>
            <Button size="sm" variant={ativo ? 'outline' : 'default'} className="h-8 rounded-lg text-xs font-bold" disabled={!!ocupado} onClick={gerar}>
              {ocupado === 'gerar' ? <Loader2 className="w-3.5 h-3.5 mr-1.5 animate-spin" /> : null}
              {ativo ? 'Trocar link' : 'Gerar link'}
            </Button>
            {ativo && (
              <Button size="sm" variant="ghost" className="h-8 rounded-lg text-xs font-bold text-slate-400 hover:text-destructive" disabled={!!ocupado} onClick={tirarDoAr}>
                {ocupado === 'tirar' ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : 'Tirar do ar'}
              </Button>
            )}
          </div>
        </PopoverContent>
      </Popover>
      )}
      {anexo && <ValorFechado propostaId={propostaId} tcv={tcv} valorImplantacao={valorImplantacao} compacto={compacto} />}
      {!semApresentar && (
        <Link to={`/admin/comercial/fechamentos?proposta=${encodeURIComponent(propostaId)}`}
          title="Abre o fechamento desta proposta (link de cadastro, cliente e contrato)"
          className="h-9 px-3 rounded-xl text-xs font-bold text-[#C2410C] hover:bg-[#FFD3B0]/40 inline-flex items-center">
          <Handshake className="w-3.5 h-3.5 mr-1.5" /> {compacto ? 'Fechar' : 'Fechar negócio'}
        </Link>
      )}
    </div>
  )
}

/**
 * Marca à mão o valor fechado (e o de implantação, se tiver) de uma
 * proposta-anexo — ela não passa pelo gerador, então não tem TCV calculado.
 * Grava em `propostas.tcv` (o mesmo campo que o gerador usaria) e
 * `propostas.valorImplantacao`; `fechamentoDaProposta` já lê os dois ao abrir
 * o fechamento depois.
 */
function ValorFechado({ propostaId, tcv, valorImplantacao, compacto }: {
  propostaId: string
  tcv?: number | null
  valorImplantacao?: number | null
  compacto?: boolean
}) {
  const { atualizar } = useDocsComercial()
  const [aberto, setAberto] = useState(false)
  const [valor, setValor] = useState<number | null>(tcv ?? null)
  const [implantacao, setImplantacao] = useState<number | null>(valorImplantacao ?? null)
  const [salvando, setSalvando] = useState(false)

  useEffect(() => {
    if (aberto) { setValor(tcv ?? null); setImplantacao(valorImplantacao ?? null) }
  }, [aberto, tcv, valorImplantacao])

  const salvar = async () => {
    setSalvando(true)
    try {
      await atualizar('propostas', propostaId, { tcv: valor, valorImplantacao: implantacao, atualizadoEm: agora() })
      toast.success("Valor salvo")
      setAberto(false)
    } catch {
      toast.error("Não deu para salvar o valor")
    } finally { setSalvando(false) }
  }

  return (
    <Popover open={aberto} onOpenChange={setAberto}>
      <PopoverTrigger asChild>
        <Button variant="ghost" size="sm" className={cn("h-9 rounded-xl text-xs font-bold", tcv != null ? "text-emerald-600" : "text-slate-500")}>
          <DollarSign className="w-3.5 h-3.5 mr-1.5" />
          {tcv != null ? `${brl(tcv)}${valorImplantacao ? ` + ${brl(valorImplantacao)} impl.` : ''}` : compacto ? 'Valor' : 'Valor fechado'}
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-[min(320px,calc(100vw-1rem))] rounded-2xl p-4 space-y-3">
        <div>
          <p className="text-sm font-bold text-slate-800">Valor do negócio</p>
          <p className="text-[11px] text-slate-500">Essa proposta é um anexo, sem gerador — marque aqui o valor fechado para aparecer na lista e nos relatórios.</p>
        </div>
        <div className="space-y-1.5">
          <p className="text-[10px] uppercase font-black tracking-widest text-slate-400">Valor fechado</p>
          <InputNumero value={valor} decimais={2} prefixo="R$" onValor={setValor} className="rounded-xl h-9" />
        </div>
        <div className="space-y-1.5">
          <p className="text-[10px] uppercase font-black tracking-widest text-slate-400">Valor de implantação (se tiver)</p>
          <InputNumero value={implantacao} decimais={2} prefixo="R$" onValor={setImplantacao} className="rounded-xl h-9" />
        </div>
        <Button size="sm" onClick={salvar} disabled={salvando} className="h-9 rounded-xl text-xs font-bold w-full">
          {salvando ? <Loader2 className="w-3.5 h-3.5 mr-1.5 animate-spin" /> : <Save className="w-3.5 h-3.5 mr-1.5" />} Salvar
        </Button>
      </PopoverContent>
    </Popover>
  )
}

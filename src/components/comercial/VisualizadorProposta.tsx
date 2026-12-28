import { useEffect, useState } from "react"
import { ChevronLeft, ChevronRight, Printer, X, LayoutList, FileText, Presentation, BadgeDollarSign } from "lucide-react"
import { cn } from "@/lib/utils"
import { estadoPadraoAlavancas, LINHAS_SEED, type LinhaServico, type Proposta } from "@/lib/comercial/comercial"
import { DeckProposta, opcoesDePreco, totalSlides, type DadosDeck } from "@/components/comercial/DeckProposta"
import { ControlesDePreco, type MudancaPreco } from "@/components/comercial/ControlesPreco"
import { DocumentoProposta } from "@/components/comercial/DocumentoProposta"

/** O que o deck precisa, a partir da proposta salva (usa o SNAPSHOT da linha). */
export function dadosDoDeck(proposta: Pick<Proposta, 'linhaSnapshot' | 'linhaId' | 'alavancas' | 'meses' | 'decisor' | 'restaurante' | 'nivel' | 'observacoes' | 'exibirBoleto' | 'destaquePreco' | 'exibirPix' | 'servicosSnapshot'> | null | undefined): DadosDeck | null {
  if (!proposta) return null
  const linha: LinhaServico | undefined = proposta.linhaSnapshot || LINHAS_SEED.find((l) => l.id === proposta.linhaId)
  if (!linha) return null
  return {
    linha,
    on: proposta.alavancas || estadoPadraoAlavancas(linha),
    meses: proposta.meses,
    decisor: proposta.decisor,
    restaurante: proposta.restaurante,
    nivel: proposta.nivel,
    observacoes: proposta.observacoes,
    exibirBoleto: proposta.exibirBoleto,
    destaquePreco: proposta.destaquePreco,
    exibirPix: proposta.exibirPix,
    catalogo: proposta.servicosSnapshot,
  }
}

/**
 * A proposta em tela cheia — slides para projetar, "ver tudo" para revisar e
 * documento para o PDF. Serve à equipe (/admin/comercial/apresentar/:id) e ao link público
 * de visualização (/proposta/:token). `titulo` vira o título da aba e, por
 * isso, o nome sugerido do PDF. `imprimirAoAbrir` abre direto no documento e
 * chama a impressão (é como a lista exporta sem abrir a apresentação).
 */
export function VisualizadorProposta({ dados, titulo, aoFechar, imprimirAoAbrir, aoMudarPreco }: {
  dados: DadosDeck
  titulo: string
  aoFechar?: () => void
  imprimirAoAbrir?: boolean
  /**
   * Só a equipe recebe: liga e desliga, ao vivo, o valor em destaque e as
   * condições (PIX, boleto). Quem grava é a página — o link público não passa.
   */
  aoMudarPreco?: (m: MudancaPreco) => void
}) {
  const [precoAberto, setPrecoAberto] = useState(false)
  const preco = opcoesDePreco(dados)
  /** slides = projetar na reunião · corrido = revisar · documento = PDF. */
  const [modo, setModo] = useState<'slides' | 'corrido' | 'documento'>(imprimirAoAbrir ? 'documento' : 'slides')
  const [idx, setIdx] = useState(0)
  const modoSlides = modo === 'slides'
  const total = totalSlides(dados)

  useEffect(() => { document.title = titulo }, [titulo])

  useEffect(() => {
    if (!imprimirAoAbrir) return
    let cancelado = false
    // espera as fontes e as imagens do documento antes de imprimir
    const t = setTimeout(async () => {
      try { await (document as any).fonts?.ready } catch { /* sem a API de fontes */ }
      if (!cancelado) window.print()
    }, 900)
    return () => { cancelado = true; clearTimeout(t) }
  }, [imprimirAoAbrir])

  useEffect(() => {
    const teclas = (e: KeyboardEvent) => {
      if (!modoSlides) return
      // não sequestra teclas de quem está digitando
      const alvo = e.target as HTMLElement | null
      if (alvo && (alvo.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(alvo.tagName))) return
      if (e.key === ' ') e.preventDefault()   // senão a página rola junto
      if (e.key === 'ArrowRight' || e.key === ' ') setIdx((i) => Math.min(i + 1, total - 1))
      if (e.key === 'ArrowLeft') setIdx((i) => Math.max(i - 1, 0))
    }
    window.addEventListener('keydown', teclas)
    return () => window.removeEventListener('keydown', teclas)
  }, [modoSlides, total])

  useEffect(() => { window.scrollTo({ top: 0 }) }, [idx])

  // Ctrl+P do usuário também deve sair como documento, não como slides
  useEffect(() => {
    const antes = () => setModo('documento')
    window.addEventListener('beforeprint', antes)
    return () => window.removeEventListener('beforeprint', antes)
  }, [])

  return (
    <div className={cn("min-h-screen apresentacao", modo === 'documento' ? "bg-slate-100" : "bg-[#07070C]")}>
      <style>{`
        @media print {
          /* o fundo off-white do app vazava como um bloco cinza no fim do PDF */
          html, body { background: #fff !important; }
          .apresentacao { background: #fff !important; }
          .apresentacao .controles { display: none !important; }
        }
      `}</style>

      {modo === 'documento' ? (
        <div className="bg-white min-h-screen px-4 py-8 print:p-0">
          <DocumentoProposta dados={dados} />
        </div>
      ) : (
        <div className="max-w-6xl mx-auto px-4 py-6">
          <DeckProposta dados={dados} slideAtual={modoSlides ? idx : undefined} />
        </div>
      )}

      {aoMudarPreco && precoAberto && modo !== 'documento' && (
        <div className="controles fixed bottom-[68px] sm:bottom-[84px] left-1/2 -translate-x-1/2 z-50 max-w-[calc(100vw-1rem)] rounded-2xl border border-[#FFB27A]/25 bg-[#0E0E1A]/95 backdrop-blur px-3 py-2.5">
          <ControlesDePreco escuro destaque={preco.destaque} pix={preco.pix} boleto={preco.boleto}
            projeto={!!dados.linha.projeto} aoMudar={aoMudarPreco} />
        </div>
      )}

      <div className="controles fixed bottom-3 sm:bottom-5 left-1/2 -translate-x-1/2 z-50 flex items-center gap-1 sm:gap-2 max-w-[calc(100vw-1rem)] overflow-x-auto rounded-full border border-[#FFB27A]/25 bg-[#0E0E1A]/95 backdrop-blur px-2 sm:px-3 py-2">
        {modoSlides && (
          <>
            <button onClick={() => setIdx((i) => Math.max(i - 1, 0))} disabled={idx === 0} aria-label="Slide anterior"
              className="w-9 h-9 rounded-full bg-[#F58634] text-white disabled:opacity-30 flex items-center justify-center">
              <ChevronLeft className="w-4 h-4" />
            </button>
            <span className="text-xs text-[#9A98AE] min-w-[52px] sm:min-w-[70px] text-center shrink-0">{idx + 1} de {total}</span>
            <button onClick={() => setIdx((i) => Math.min(i + 1, total - 1))} disabled={idx >= total - 1} aria-label="Próximo slide"
              className="w-9 h-9 rounded-full bg-[#F58634] text-white disabled:opacity-30 flex items-center justify-center">
              <ChevronRight className="w-4 h-4" />
            </button>
            <span className="w-px h-5 bg-white/10 mx-1" />
          </>
        )}
        <div className="flex items-center gap-0.5 rounded-full bg-white/5 p-0.5">
          {([
            ['slides', 'Apresentar', Presentation],
            ['corrido', 'Ver tudo', LayoutList],
            ['documento', 'Documento', FileText],
          ] as const).map(([valor, rotulo, Icone]) => (
            <button key={valor} onClick={() => setModo(valor)} aria-label={rotulo} title={rotulo}
              className={cn(
                "h-8 px-3 rounded-full text-xs font-bold flex items-center gap-1.5 transition-colors",
                modo === valor ? "bg-[#F58634] text-white" : "text-white/60 hover:text-white",
              )}>
              <Icone className="w-3.5 h-3.5" /> <span className="hidden sm:inline">{rotulo}</span>
            </button>
          ))}
        </div>
        {aoMudarPreco && (
          <button onClick={() => setPrecoAberto((a) => !a)} aria-pressed={precoAberto}
            title="Como mostrar o preço (valor em destaque, PIX, boleto)"
            className={cn("h-9 px-3 rounded-full text-xs font-bold flex items-center gap-1.5 transition-colors",
              precoAberto ? "bg-white/10 text-white" : "text-white/80 hover:text-white")}>
            <BadgeDollarSign className="w-3.5 h-3.5" /> <span className="hidden sm:inline">Preço</span>
          </button>
        )}
        <button onClick={() => { setModo('documento'); setTimeout(() => window.print(), 350) }}
          title="Salvar em PDF (versão documento)"
          className="h-9 px-3 rounded-full text-xs font-bold text-white/80 hover:text-white flex items-center gap-1.5">
          <Printer className="w-3.5 h-3.5" /> PDF
        </button>
        {aoFechar && (
          <button onClick={aoFechar} aria-label="Fechar apresentação" title="Fechar"
            className="h-9 px-3 rounded-full text-xs font-bold text-white/50 hover:text-white flex items-center gap-1.5">
            <X className="w-3.5 h-3.5" />
          </button>
        )}
      </div>
    </div>
  )
}

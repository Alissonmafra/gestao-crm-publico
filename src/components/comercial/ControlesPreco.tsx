import { cn } from "@/lib/utils"
import type { DestaquePreco } from "@/components/comercial/DeckProposta"

export interface MudancaPreco {
  destaque?: DestaquePreco
  pix?: boolean
  boleto?: boolean
}

/**
 * Como o preço aparece no slide de investimento: qual número é o herói
 * (total ou parcela no cartão) e se as condições alternativas — PIX à vista
 * e boleto — aparecem. Serve ao gerador (tema claro) e à barra da
 * apresentação (tema escuro), para mudar ao vivo na reunião.
 */
export function ControlesDePreco({ destaque, pix, boleto, projeto, aoMudar, escuro }: {
  destaque: DestaquePreco
  pix: boolean
  boleto: boolean
  /** Linha de projeto não tem boleto mensal. */
  projeto?: boolean
  aoMudar: (m: MudancaPreco) => void
  escuro?: boolean
}) {
  const segmento = (ativo: boolean) => cn(
    "h-8 px-3.5 rounded-full text-xs font-bold transition-colors whitespace-nowrap",
    ativo
      ? (escuro ? "bg-[#F58634] text-white" : "bg-white text-primary shadow-sm")
      : (escuro ? "text-white/60 hover:text-white" : "text-slate-400 hover:text-slate-600"),
  )
  const chave = (ligada: boolean) => cn(
    "h-9 text-xs font-bold px-4 rounded-full border transition-colors whitespace-nowrap",
    escuro
      ? (ligada ? "bg-[#F58634]/25 border-[#FFB27A]/50 text-white" : "border-white/10 text-white/50 hover:text-white")
      : (ligada ? "bg-primary/10 border-primary/40 text-primary" : "border-slate-200 text-slate-400 hover:border-slate-300"),
  )
  return (
    <div className="flex items-center gap-2 flex-wrap">
      <div role="radiogroup" aria-label="Valor em destaque"
        className={cn("flex items-center gap-0.5 rounded-full p-0.5", escuro ? "bg-white/5" : "bg-slate-100")}>
        <button type="button" role="radio" aria-checked={destaque === 'total'} onClick={() => aoMudar({ destaque: 'total' })}
          className={segmento(destaque === 'total')}>Valor total</button>
        <button type="button" role="radio" aria-checked={destaque === 'parcelado'} onClick={() => aoMudar({ destaque: 'parcelado' })}
          className={segmento(destaque === 'parcelado')}>Parcelado</button>
      </div>
      <button type="button" aria-pressed={pix} onClick={() => aoMudar({ pix: !pix })} className={chave(pix)}>
        PIX à vista
      </button>
      {!projeto && (
        <button type="button" aria-pressed={boleto} onClick={() => aoMudar({ boleto: !boleto })} className={chave(boleto)}>
          Boleto parcelado
        </button>
      )}
    </div>
  )
}

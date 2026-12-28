import { forwardRef } from "react"
import { Input } from "@/components/ui/input"
import { cn } from "@/lib/utils"

/**
 * Campo de número com separador de milhar em pt-BR — 150000 aparece como
 * "150.000" enquanto se digita.
 *
 * Emite `number | null` (null = campo vazio, que é diferente de zero). Usa
 * texto em vez de `type="number"`: o input nativo não aceita máscara, não
 * agrupa milhar e ainda muda o valor com a roda do mouse.
 */
export interface InputNumeroProps
  extends Omit<React.InputHTMLAttributes<HTMLInputElement>, 'value' | 'onChange' | 'type'> {
  value: number | null | undefined
  onValor: (v: number | null) => void
  /** Casas decimais aceitas (2 para dinheiro com centavos). */
  decimais?: number
  /** Prefixo dentro do campo, ex.: "R$". */
  prefixo?: string
}

/** "1.234,56" → 1234.56 · "" → null */
export function paraNumero(texto: string, decimais = 0): number | null {
  const limpo = String(texto ?? '').replace(/[^\d,.-]/g, '')
  if (!limpo.trim()) return null
  // pt-BR: ponto agrupa, vírgula decide os centavos
  const normalizado = limpo.replace(/\./g, '').replace(',', '.')
  const n = Number(normalizado)
  if (!Number.isFinite(n)) return null
  return decimais > 0 ? Math.round(n * 10 ** decimais) / 10 ** decimais : Math.round(n)
}

/** 1234.5 → "1.234,50" (com decimais) ou "1.234" (sem). */
export function paraTexto(valor: number | null | undefined, decimais = 0): string {
  if (valor == null || !Number.isFinite(valor)) return ''
  return valor.toLocaleString('pt-BR', {
    minimumFractionDigits: 0,
    maximumFractionDigits: decimais,
  })
}

export const InputNumero = forwardRef<HTMLInputElement, InputNumeroProps>(
  function InputNumero({ value, onValor, decimais = 0, prefixo, className, ...resto }, ref) {
    return (
      <div className="relative">
        {prefixo && (
          <span className="absolute left-3 top-1/2 -translate-y-1/2 text-xs text-slate-400 pointer-events-none">
            {prefixo}
          </span>
        )}
        <Input
          {...resto}
          ref={ref}
          type="text"
          inputMode={decimais > 0 ? 'decimal' : 'numeric'}
          value={paraTexto(value, decimais)}
          onChange={(e) => onValor(paraNumero(e.target.value, decimais))}
          className={cn(prefixo && "pl-9", className)}
        />
      </div>
    )
  },
)

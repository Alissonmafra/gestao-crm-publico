import { useEffect, useMemo, useState } from "react"
import { ArrowDown, ArrowUp, Loader2, Plus, RotateCcw, Save, Trash2 } from "lucide-react"
import { Card, CardContent } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { toast } from "sonner"
import { agora, useDocsComercial, useDocumento } from "@/lib/comercial/docs"
import { BONUS_COMERCIAL, limparBonus, type Bonus } from "@/lib/comercial/comercial"

/**
 * Os bônus das propostas ficam em commercial_docs `config/bonus` (`itens`). Sem o
 * doc, ou sem permissão para ler (quem não tem o módulo comercial), vale o
 * padrão do código. As propostas salvas guardam a própria cópia.
 */
export function useBonusComercial(): { bonus: Bonus[]; carregado: boolean; personalizado: boolean } {
  const { data, isLoading } = useDocumento<{ itens?: Bonus[] }>('config', 'bonus')
  const itens = data?.itens
  // memo: lista nova a cada render faria o editor (e os memos das linhas) rodar em loop
  return useMemo(() => {
    const salvos = limparBonus(itens)
    return { bonus: salvos.length ? salvos : BONUS_COMERCIAL, carregado: !isLoading, personalizado: salvos.length > 0 }
  }, [itens, isLoading])
}

/** Editor da lista de bônus: vale para todas as PRÓXIMAS propostas, de todas as linhas. */
export function EditorBonus() {
  const { salvar: salvarDoc } = useDocsComercial()
  const { bonus, carregado, personalizado } = useBonusComercial()
  const [itens, setItens] = useState<Bonus[]>([])
  const [mexeu, setMexeu] = useState(false)
  const [salvando, setSalvando] = useState(false)

  // espelha o que está salvo enquanto ninguém estiver editando
  useEffect(() => { if (!mexeu) setItens(bonus) }, [bonus, mexeu])

  const mudar = (novo: Bonus[]) => { setItens(novo); setMexeu(true) }
  const trocar = (i: number, campo: keyof Bonus, v: string) => mudar(itens.map((b, j) => (j === i ? { ...b, [campo]: v } : b)))
  const mover = (i: number, dir: -1 | 1) => {
    const j = i + dir
    if (j < 0 || j >= itens.length) return
    const novo = [...itens]; [novo[i], novo[j]] = [novo[j], novo[i]]
    mudar(novo)
  }

  const salvar = async () => {
    const limpos = limparBonus(itens)
    if (!limpos.length) { toast.error("Deixe pelo menos um bônus com título"); return }
    setSalvando(true)
    try {
      await salvarDoc('config', 'bonus', { itens: limpos, atualizadoEm: agora() })
      setMexeu(false)
      toast.success("Bônus salvos", { description: "Valem para as próximas propostas de todas as linhas." })
    } catch {
      toast.error("Erro ao salvar os bônus")
    } finally {
      setSalvando(false)
    }
  }

  return (
    <Card className="border-none shadow-sm bg-white rounded-[2rem]">
      <CardContent className="p-6 space-y-4">
        <p className="text-xs text-slate-400">
          A tela “Bônus inclusos” de todas as propostas, de todas as linhas. Editar aqui vale para as
          PRÓXIMAS propostas — as salvas guardam a própria cópia.
          {!personalizado && carregado && ' Hoje está na lista padrão.'}
        </p>
        {!carregado ? (
          <Loader2 className="w-5 h-5 animate-spin text-slate-300" />
        ) : (
          <div className="space-y-2">
            {itens.map((b, i) => (
              <div key={i} className="flex items-center gap-2 flex-wrap sm:flex-nowrap">
                <span className="w-5 text-[11px] font-bold text-slate-300 text-right shrink-0">{i + 1}</span>
                <Input value={b.t} onChange={(e) => trocar(i, 't', e.target.value)} placeholder="Título do bônus"
                  aria-label={`Título do bônus ${i + 1}`} className="rounded-xl h-10 text-sm font-bold sm:w-[300px] shrink-0" />
                <Input value={b.d} onChange={(e) => trocar(i, 'd', e.target.value)} placeholder="Uma linha explicando"
                  aria-label={`Descrição do bônus ${i + 1}`} className="rounded-xl h-10 text-sm flex-1 min-w-[200px]" />
                <div className="flex shrink-0">
                  <Button type="button" variant="ghost" size="icon" className="h-9 w-9" aria-label="Subir" disabled={i === 0} onClick={() => mover(i, -1)}><ArrowUp className="w-4 h-4" /></Button>
                  <Button type="button" variant="ghost" size="icon" className="h-9 w-9" aria-label="Descer" disabled={i === itens.length - 1} onClick={() => mover(i, 1)}><ArrowDown className="w-4 h-4" /></Button>
                  <Button type="button" variant="ghost" size="icon" className="h-9 w-9 text-slate-400 hover:text-red-500" aria-label="Remover" onClick={() => mudar(itens.filter((_, j) => j !== i))}><Trash2 className="w-4 h-4" /></Button>
                </div>
              </div>
            ))}
          </div>
        )}
        <div className="flex items-center gap-2 flex-wrap pt-1">
          <Button type="button" variant="outline" size="sm" className="h-9 rounded-xl text-xs font-bold"
            onClick={() => mudar([...itens, { t: '', d: '' }])}>
            <Plus className="w-3.5 h-3.5 mr-1.5" /> Adicionar bônus
          </Button>
          <Button type="button" variant="ghost" size="sm" className="h-9 rounded-xl text-xs font-bold text-slate-400"
            onClick={() => mudar(BONUS_COMERCIAL)}>
            <RotateCcw className="w-3.5 h-3.5 mr-1.5" /> Voltar à lista padrão
          </Button>
          <div className="ml-auto flex gap-2">
            {mexeu && (
              <Button type="button" variant="ghost" size="sm" className="h-9 rounded-xl text-xs font-bold text-slate-400"
                onClick={() => setMexeu(false)}>Descartar</Button>
            )}
            <Button type="button" size="sm" className="h-9 rounded-xl text-xs font-bold" disabled={!mexeu || salvando} onClick={salvar}>
              {salvando ? <Loader2 className="w-3.5 h-3.5 mr-1.5 animate-spin" /> : <Save className="w-3.5 h-3.5 mr-1.5" />}
              Salvar bônus
            </Button>
          </div>
        </div>
      </CardContent>
    </Card>
  )
}

import { useEffect, useState } from "react"
import { Loader2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Textarea } from "@/components/ui/textarea"
import {
  Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle,
} from "@/components/ui/dialog"
import {
  CONFIG_REUNIOES_PADRAO, DOMINIO_REUNIOES, useConfigReunioes, useSalvarConfigReunioes,
} from "@/hooks/useCommercialMeetings"

/**
 * Config compartilhada por Reuniões Comerciais e Reuniões (rotina com
 * cliente): mesma rodada automática, mesma tabela — só o que cada tela
 * mostra depois é que separa. Contas do workspace aqui = sempre sincroniza.
 */
export function ConfigReunioesDialog({ aberto, onFechar }: { aberto: boolean; onFechar: () => void }) {
  const { data: config } = useConfigReunioes()
  const salvar = useSalvarConfigReunioes()
  const [contas, setContas] = useState('')
  const [padroes, setPadroes] = useState('')

  useEffect(() => {
    if (!aberto || !config) return
    setContas(config.contas.join('\n'))
    setPadroes(config.padroes.join('\n'))
  }, [aberto, config])

  const linhas = (s: string) => [...new Set(s.split(/[\n,;]+/).map((x) => x.trim()).filter(Boolean))]
  const listaContas = linhas(contas).map((c) => c.toLowerCase())
  const listaPadroes = linhas(padroes)
  const invalidas = listaContas.filter((c) => !c.endsWith(DOMINIO_REUNIOES) || !/^[^\s@]+@[^\s@]+$/.test(c))

  const gravar = async () => {
    if (invalidas.length || !listaContas.length || !listaPadroes.length) return
    await salvar.mutateAsync({ contas: listaContas, padroes: listaPadroes }).then(onFechar).catch(() => {})
  }

  return (
    <Dialog open={aberto} onOpenChange={(o) => { if (!o && !salvar.isPending) onFechar() }}>
      <DialogContent className="rounded-3xl sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Configurar reuniões</DialogTitle>
          <DialogDescription>
            A rodada automática (de hora em hora, das 8h às 20h, de segunda a sábado) lê a agenda destas contas do workspace e resume as reuniões cujo título tem um destes trechos. Vale tanto para Reuniões Comerciais quanto para Reuniões (rotina com cliente).
          </DialogDescription>
        </DialogHeader>
        <div className="grid gap-4">
          <label className="grid gap-1.5">
            <span className="text-xs font-bold text-slate-600">Contas sempre sincronizadas (uma por linha, só {DOMINIO_REUNIOES})</span>
            <Textarea rows={4} value={contas} onChange={(e) => setContas(e.target.value)} className="rounded-xl text-xs font-mono"
              placeholder={CONFIG_REUNIOES_PADRAO.contas.join('\n')} />
            {invalidas.length > 0 && <span className="text-[11px] text-red-600">Fora do domínio ou inválidas: {invalidas.join(', ')}</span>}
          </label>
          <label className="grid gap-1.5">
            <span className="text-xs font-bold text-slate-600">Trechos do título que marcam reunião de venda (um por linha)</span>
            <Textarea rows={3} value={padroes} onChange={(e) => setPadroes(e.target.value)} className="rounded-xl text-xs font-mono"
              placeholder={CONFIG_REUNIOES_PADRAO.padroes.join('\n')} />
            <span className="text-[11px] text-slate-400">Maiúsculas e acentos não importam. As internas usam "- Sua Agência"; as de venda, "& Sua Agência". O que não bater continua lido como reunião comum e cai em "Outra".</span>
          </label>
        </div>
        <DialogFooter>
          <Button onClick={gravar} disabled={salvar.isPending || !!invalidas.length || !listaContas.length || !listaPadroes.length}
            className="w-full h-11 rounded-xl font-bold">
            {salvar.isPending && <Loader2 className="w-4 h-4 animate-spin mr-2" />} Salvar
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

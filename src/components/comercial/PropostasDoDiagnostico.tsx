import { useMemo, useState } from "react"
import { Link } from "react-router-dom"
import { FileSignature, FolderOpen, Loader2, Plus } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { AcoesDaProposta, type LinkDaProposta } from "@/components/comercial/AcoesDaProposta"
import { brl, type LinhaServico, type Proposta } from "@/lib/comercial/comercial"
import { millis, useColecao } from "@/lib/comercial/docs"
import { tempoAtras } from "@/lib/comercial/diagnostico"
import { cn } from "@/lib/utils"

const ROTULO_STATUS: Record<string, string> = {
  rascunho: 'Rascunho', apresentada: 'Apresentada', fechada: 'Fechada', perdida: 'Perdida',
}

/**
 * As propostas feitas a partir deste diagnóstico (`diagnosticoId` na
 * proposta) — quantas forem: uma por linha, uma revisada depois da
 * negociação. "Nova proposta" cria já com restaurante, decisor e nível do
 * diagnóstico e abre no gerador para ajustar.
 */
export function PropostasDoDiagnostico({ diagnosticoId, linhas, onNova, montando }: {
  diagnosticoId: string
  linhas: LinhaServico[]
  onNova: (linhaId: string) => void
  montando: boolean
}) {
  const { data: todas } = useColecao<Proposta>('propostas')
  const { data: links } = useColecao<LinkDaProposta>('links')
  const vendaveis = useMemo(() => linhas.filter((l) => !l.arquivado), [linhas])
  const [linhaId, setLinhaId] = useState<string>('')
  const escolhida = linhaId || vendaveis[0]?.id || ''

  const ordenadas = useMemo(() => (
    (todas || [])
      .filter((p) => p.diagnosticoId === diagnosticoId)
      .sort((a, b) => millis(b.atualizadoEm) - millis(a.atualizadoEm))
  ), [todas, diagnosticoId])

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2 flex-wrap">
        <Select value={escolhida || undefined} onValueChange={setLinhaId}>
          <SelectTrigger className="rounded-xl h-10 w-56 text-xs"><SelectValue placeholder="Escolha a linha" /></SelectTrigger>
          <SelectContent>
            {vendaveis.map((l) => <SelectItem key={l.id} value={l.id} className="text-xs">{l.nome}</SelectItem>)}
          </SelectContent>
        </Select>
        <Button className="h-10 rounded-xl text-xs font-bold" disabled={!escolhida || montando} onClick={() => onNova(escolhida)}>
          {montando ? <Loader2 className="w-4 h-4 mr-1.5 animate-spin" /> : <Plus className="w-4 h-4 mr-1.5" />}
          Nova proposta deste diagnóstico
        </Button>
        <p className="text-[11px] text-slate-400 flex-1 min-w-[200px]">
          Já sai com restaurante, decisor e nível daqui e abre no gerador para você ajustar.
        </p>
      </div>

      {todas === null ? (
        <div className="py-4 flex justify-center"><Loader2 className="w-5 h-5 animate-spin text-primary" /></div>
      ) : !ordenadas.length ? (
        <p className="text-sm text-slate-400">Nenhuma proposta feita a partir deste diagnóstico ainda.</p>
      ) : (
        <div className="divide-y divide-slate-100">
          {ordenadas.map((p) => {
            const ms = millis(p.atualizadoEm)
            const quando = ms ? new Date(ms) : undefined
            return (
              <div key={p.id} className="flex items-center gap-3 py-3 flex-wrap">
                <div className="p-2.5 rounded-xl bg-primary/5 text-primary shrink-0"><FileSignature className="w-4 h-4" /></div>
                <div className="min-w-[180px] flex-1">
                  <p className="text-sm font-bold text-slate-800 truncate">
                    {p.anexoPath ? `Anexo · ${p.anexoNome}` : `${p.linhaSnapshot?.nome || p.linhaId} · ${p.linhaSnapshot?.projeto ? '45 dias' : `${p.meses} meses`}`}
                  </p>
                  <p className="text-[11px] text-slate-400">
                    {p.tcv != null ? brl(p.tcv) : '—'}{p.valorImplantacao ? ` + ${brl(p.valorImplantacao)} implantação` : ''}{quando ? ` · ${tempoAtras(quando)}` : ''}
                  </p>
                </div>
                <span className={cn("text-[10px] font-black uppercase tracking-wide rounded-md border px-2 py-0.5 shrink-0",
                  p.status === 'fechada' ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                    : p.status === 'perdida' ? "bg-slate-50 text-slate-400 border-slate-200"
                      : "bg-primary/5 text-primary border-primary/20")}>
                  {ROTULO_STATUS[p.status] || p.status}
                </span>
                {!p.anexoPath && (
                  <Link to={`/admin/comercial?proposta=${p.id}`}
                    className="h-9 px-3 rounded-xl text-xs font-bold text-slate-600 hover:bg-slate-50 inline-flex items-center">
                    <FolderOpen className="w-3.5 h-3.5 mr-1.5" /> Abrir no gerador
                  </Link>
                )}
                <AcoesDaProposta propostaId={p.id} nome={p.restaurante || p.decisor} links={links || []} compacto anexo={!!p.anexoPath} tcv={p.tcv} valorImplantacao={p.valorImplantacao} />
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}

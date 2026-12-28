import { useEffect, useState } from "react"
import { toast } from "sonner"
import { FileText, Loader2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import {
  Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle,
} from "@/components/ui/dialog"

/** O teto do texto colado. Uma reunião de 90 min tem uns 85 mil caracteres. */
export const LIMITE_TEXTO_COLADO = 400000
const MINIMO = 200

/** Hoje (YYYY-MM-DD) no fuso de São Paulo. */
const hojeEmSaoPaulo = () => new Intl.DateTimeFormat('en-CA', {
  timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit', day: '2-digit',
}).format(new Date())

/**
 * Reunião sem transcrição automática (WhatsApp, outra conta, fora do Meet):
 * cola o texto ou anexa o arquivo (.txt, .vtt, .srt, .md ou Word .docx). O
 * texto passa pelo mesmo resumo SPIN das reuniões que entram sozinhas.
 */
export function ColarTranscricaoDialog({ aberto, onFechar, onEnviar, titulo, tituloPadrao, dataPadrao }: {
  aberto: boolean
  onFechar: () => void
  onEnviar: (dados: { titulo: string; data: string; texto: string }) => Promise<void>
  titulo: string
  tituloPadrao?: string
  dataPadrao?: string
}) {
  const [nome, setNome] = useState('')
  const [data, setData] = useState('')
  const [texto, setTexto] = useState('')
  const [enviando, setEnviando] = useState(false)
  const [lendo, setLendo] = useState(false)

  useEffect(() => {
    if (!aberto) return
    setNome(tituloPadrao || ''); setData(dataPadrao || hojeEmSaoPaulo()); setTexto('')
  }, [aberto, tituloPadrao, dataPadrao])

  const lerArquivo = async (f: File | null) => {
    if (!f) return
    setLendo(true)
    try {
      if (/\.docx$/i.test(f.name)) {
        const mammoth = await import('mammoth')
        const { value } = await mammoth.extractRawText({ arrayBuffer: await f.arrayBuffer() })
        setTexto(value)
      } else if (f.type.startsWith('text/') || /\.(txt|vtt|srt|md)$/i.test(f.name)) {
        setTexto(await f.text())
      } else {
        toast.error("Use .txt ou Word (.docx)", { description: "Para PDF, copie o texto e cole aqui." })
      }
    } catch {
      toast.error("Não deu para ler o arquivo")
    } finally { setLendo(false) }
  }

  const enviar = async () => {
    if (texto.trim().length < MINIMO || texto.length > LIMITE_TEXTO_COLADO || enviando) return
    setEnviando(true)
    try { await onEnviar({ titulo: nome.trim(), data, texto: texto.trim() }); onFechar() }
    catch (e) { toast.error("Não deu para enviar a transcrição", { description: e instanceof Error ? e.message : undefined }) }
    finally { setEnviando(false) }
  }

  return (
    <Dialog open={aberto} onOpenChange={(o) => { if (!o && !enviando) onFechar() }}>
      <DialogContent className="rounded-[2rem] sm:max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{titulo}</DialogTitle>
          <DialogDescription>Cole a transcrição ou anexe o arquivo. A IA lê como se a reunião tivesse entrado sozinha.</DialogDescription>
        </DialogHeader>
        <div className="grid gap-3">
          <div className="grid sm:grid-cols-[1fr_170px] gap-3">
            <Input value={nome} onChange={(e) => setNome(e.target.value)} placeholder="Nome da reunião" className="rounded-xl h-10" aria-label="Nome da reunião" />
            <Input type="date" value={data} onChange={(e) => setData(e.target.value)} className="rounded-xl h-10" aria-label="Data da reunião" />
          </div>
          <label className="flex items-center gap-2 text-xs font-bold text-primary cursor-pointer w-fit">
            {lendo ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <FileText className="w-3.5 h-3.5" />}
            Anexar arquivo (.txt ou Word)
            <input type="file" accept=".txt,.vtt,.srt,.md,.docx,text/plain" className="hidden"
              onChange={(e) => { lerArquivo(e.target.files?.[0] || null); e.target.value = '' }} />
          </label>
          <Textarea rows={12} value={texto} onChange={(e) => setTexto(e.target.value)} placeholder="Cole aqui a transcrição completa."
            className="rounded-xl text-xs font-mono" aria-label="Transcrição" />
          <p className="text-[11px] text-slate-400 tabular-nums">
            {texto.length.toLocaleString('pt-BR')} caracteres
            {texto.length > LIMITE_TEXTO_COLADO ? ' · passa do limite de 400 mil' : texto.trim() && texto.trim().length < MINIMO ? ' · curto demais para uma transcrição' : ''}
          </p>
        </div>
        <DialogFooter>
          <Button onClick={enviar} disabled={enviando || texto.trim().length < MINIMO || texto.length > LIMITE_TEXTO_COLADO} className="w-full h-11 rounded-xl font-bold">
            {enviando && <Loader2 className="w-4 h-4 animate-spin mr-2" />} Processar transcrição
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

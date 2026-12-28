import { useState } from "react"
import { Download, FileText, Globe, Printer, Loader2 } from "lucide-react"
import {
  Dialog, DialogContent, DialogHeader, DialogTitle,
} from "@/components/ui/dialog"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { toast } from "sonner"
import { htmlRelatorioProjecao, nomeArquivo } from "@/lib/comercial/relatorio"
import { metricasAtuais, type ProjecaoDiagnostico } from "@/lib/comercial/diagnostico"

/**
 * Mandar a projeção para o cliente: PDF (pela impressão do navegador),
 * arquivo .html e .doc (abre no Word e no Google Docs). O relatório é
 * material de cliente — só os números da projeção, nunca as notas da
 * reunião nem as bandas internas.
 */
export function ExportarProjecao({ restaurante, decisor, projecao }: {
  restaurante?: string
  decisor?: string
  projecao?: ProjecaoDiagnostico | null
}) {
  const [aberto, setAberto] = useState(false)
  const [nome, setNome] = useState('')
  const [ocupado, setOcupado] = useState<string | null>(null)

  const temNumeros = !!projecao && !!metricasAtuais(projecao.entradas)
  const nomeFinal = (nome.trim() || restaurante?.trim() || 'Restaurante')

  const gerarHtml = () => htmlRelatorioProjecao({
    restaurante: nomeFinal,
    decisor: decisor?.trim() || undefined,
    projecao: projecao!,
    geradoEm: new Date().toISOString(),
  })

  const baixar = (conteudo: string, arquivo: string, mime: string) => {
    const url = URL.createObjectURL(new Blob([conteudo], { type: `${mime};charset=utf-8` }))
    const a = document.createElement('a')
    a.href = url
    a.download = arquivo
    document.body.appendChild(a)
    a.click()
    a.remove()
    setTimeout(() => URL.revokeObjectURL(url), 2000)
  }

  /**
   * Impressão num iframe oculto — vira PDF pelo "Salvar como PDF" do
   * navegador. Usa `srcdoc` (e não document.write): assim o `load` é o do
   * relatório, nunca o do about:blank — que imprimiria página em branco.
   */
  const imprimir = () => {
    const iframe = document.createElement('iframe')
    iframe.setAttribute('aria-hidden', 'true')
    iframe.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0;opacity:0'
    iframe.onload = () => {
      const janela = iframe.contentWindow
      if (!janela) { iframe.remove(); return }
      janela.focus()
      janela.print()
      // o print é modal; só recolhe o iframe depois que a janela fecha
      const limpar = () => setTimeout(() => iframe.remove(), 500)
      janela.addEventListener('afterprint', limpar, { once: true })
      setTimeout(limpar, 120000)
    }
    iframe.srcdoc = gerarHtml()
    document.body.appendChild(iframe)
  }

  const exportar = (formato: 'pdf' | 'html' | 'doc') => {
    if (!temNumeros) return
    setOcupado(formato)
    try {
      if (formato === 'pdf') {
        imprimir()
        toast.success("Relatório pronto para imprimir", { description: "Escolha “Salvar como PDF” na janela de impressão." })
      } else if (formato === 'html') {
        baixar(gerarHtml(), nomeArquivo(nomeFinal, 'html'), 'text/html')
        toast.success("Arquivo .html baixado")
      } else {
        // .doc = HTML com mime do Word: abre no Word e importa no Google Docs
        baixar(gerarHtml(), nomeArquivo(nomeFinal, 'doc'), 'application/msword')
        toast.success("Arquivo .doc baixado", { description: "Abre no Word e importa no Google Docs." })
      }
      setAberto(false)
    } catch {
      toast.error("Erro ao gerar o relatório")
    } finally {
      setOcupado(null)
    }
  }

  return (
    <>
      <Button variant="outline" size="sm" disabled={!temNumeros}
        title={temNumeros ? undefined : "Preencha faturamento, ticket e recorrência para exportar"}
        onClick={() => { setNome(restaurante?.trim() || ''); setAberto(true) }}
        className="h-9 rounded-xl font-bold text-xs">
        <Download className="w-3.5 h-3.5 mr-1.5" /> Enviar ao cliente
      </Button>

      <Dialog open={aberto} onOpenChange={setAberto}>
        <DialogContent className="rounded-3xl max-w-lg">
          <DialogHeader>
            <DialogTitle className="text-base">Enviar a projeção ao cliente</DialogTitle>
          </DialogHeader>
          <p className="text-xs text-slate-400">
            Um relatório só com a projeção — cenário, alavancas, resultado e o plano de ação.
            As notas da reunião e os números internos ficam de fora.
          </p>

          <div className="space-y-1.5">
            <p className="text-[10px] uppercase font-black tracking-widest text-slate-400">
              Nome no relatório
            </p>
            <Input value={nome} onChange={(e) => setNome(e.target.value)}
              placeholder="Nome do restaurante" className="rounded-xl h-10" />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-1">
            <BotaoFormato icone={<Printer className="w-4 h-4" />} rotulo="PDF"
              descricao="Imprimir / salvar" ocupado={ocupado === 'pdf'} onClick={() => exportar('pdf')} />
            <BotaoFormato icone={<FileText className="w-4 h-4" />} rotulo="Word · Docs"
              descricao="Arquivo .doc" ocupado={ocupado === 'doc'} onClick={() => exportar('doc')} />
            <BotaoFormato icone={<Globe className="w-4 h-4" />} rotulo="HTML"
              descricao="Link / anexo" ocupado={ocupado === 'html'} onClick={() => exportar('html')} />
          </div>
        </DialogContent>
      </Dialog>
    </>
  )
}

function BotaoFormato({ icone, rotulo, descricao, ocupado, onClick }: {
  icone: React.ReactNode
  rotulo: string
  descricao: string
  ocupado: boolean
  onClick: () => void
}) {
  return (
    <button type="button" onClick={onClick} disabled={ocupado}
      className="rounded-2xl border border-slate-200 hover:border-primary/40 hover:bg-primary/5 transition-colors px-4 py-3.5 text-left disabled:opacity-60">
      <span className="text-primary flex items-center gap-2 font-bold text-sm">
        {ocupado ? <Loader2 className="w-4 h-4 animate-spin" /> : icone} {rotulo}
      </span>
      <span className="text-[11px] text-slate-400 block mt-0.5">{descricao}</span>
    </button>
  )
}

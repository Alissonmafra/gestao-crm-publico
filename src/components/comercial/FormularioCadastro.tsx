import { useRef, useState } from "react"
import { Loader2, Search } from "lucide-react"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { SECOES_CADASTRO, UFS, aplicarMascara, so, type CampoCadastro, type DadosCadastro } from "@/lib/comercial/fechamento"
import { cn } from "@/lib/utils"

/**
 * O formulário de cadastro do fechamento (veio do Agência Hub) — serve a página
 * pública /cadastro/:token e a edição interna do gestor. Máscara na
 * digitação, erro por campo e busca do endereço pelo CEP (ViaCEP).
 */
export function FormularioCadastro({ valores, erros, onMudar, desabilitado, compacto }: {
  valores: DadosCadastro
  /** id do campo → mensagem (só aparece depois da tentativa de envio). */
  erros?: Record<string, string>
  onMudar: (patch: Record<string, string>) => void
  desabilitado?: boolean
  /** Dentro de um diálogo: títulos menores. */
  compacto?: boolean
}) {
  const [buscandoCep, setBuscandoCep] = useState(false)
  const cepEmVoo = useRef<string | null>(null)

  /** CEP completo busca o endereço; falhou, os campos seguem editáveis. */
  const buscarCep = async (cep: string) => {
    const d = so(cep)
    if (d.length !== 8) return
    cepEmVoo.current = d
    setBuscandoCep(true)
    const abortar = new AbortController()
    const relogio = setTimeout(() => abortar.abort(), 6000)
    try {
      const r = await fetch(`https://viacep.com.br/ws/${d}/json/`, { signal: abortar.signal })
      const j = await r.json()
      if (cepEmVoo.current !== d || j?.erro) return
      const patch: Record<string, string> = {}
      if (j.logradouro) patch.logradouro = j.logradouro
      if (j.bairro) patch.bairro = j.bairro
      if (j.localidade) patch.cidade = j.localidade
      if (j.uf) patch.estado = j.uf
      if (Object.keys(patch).length) onMudar(patch)
    } catch {
      /* sem internet ou serviço fora: preenche na mão */
    } finally {
      clearTimeout(relogio)
      if (cepEmVoo.current === d) setBuscandoCep(false)
    }
  }

  return (
    <div className={compacto ? "space-y-6" : "space-y-8"}>
      {SECOES_CADASTRO.map((secao, i) => (
        <section key={secao.id} className="space-y-4">
          <div>
            <h2 className={cn("font-bold text-slate-900", compacto ? "text-sm" : "text-lg")}>
              <span className="text-[#F58634]">{i + 1}.</span> {secao.titulo}
            </h2>
            {secao.descricao && <p className="text-sm text-slate-400 mt-0.5">{secao.descricao}</p>}
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {secao.campos.map((campo) => (
              <CampoRender key={campo.id} campo={campo}
                valor={valores[campo.id] || ''}
                erro={erros?.[campo.id]}
                desabilitado={desabilitado}
                carregando={campo.tipo === 'cep' && buscandoCep}
                onMudar={(v) => {
                  onMudar({ [campo.id]: aplicarMascara(campo.tipo, v) })
                  if (campo.tipo === 'cep') buscarCep(v)
                }} />
            ))}
          </div>
        </section>
      ))}
    </div>
  )
}

function CampoRender({ campo, valor, erro, onMudar, desabilitado, carregando }: {
  campo: CampoCadastro
  valor: string
  erro?: string
  onMudar: (v: string) => void
  desabilitado?: boolean
  carregando?: boolean
}) {
  const classe = cn("rounded-xl h-11", erro && "border-red-300 focus-visible:ring-red-200")
  return (
    <div id={`campo-${campo.id}`} className={cn("space-y-1.5", (campo.largo || campo.tipo === 'textarea') && "sm:col-span-2")}>
      <label htmlFor={`entrada-${campo.id}`} className="text-[11px] uppercase font-black tracking-widest text-slate-500 flex items-center gap-1.5">
        {campo.rotulo}
        {campo.obrigatorio && <span className="text-[#F58634]">*</span>}
        {carregando && <Loader2 className="w-3 h-3 animate-spin text-[#F58634]" />}
      </label>

      {campo.tipo === 'textarea' ? (
        <Textarea id={`entrada-${campo.id}`} rows={3} value={valor} disabled={desabilitado} maxLength={1500}
          placeholder={campo.placeholder}
          className={cn("rounded-xl text-sm", erro && "border-red-300")}
          onChange={(e) => onMudar(e.target.value)} />
      ) : campo.tipo === 'uf' ? (
        <Select value={valor || undefined} disabled={desabilitado} onValueChange={onMudar}>
          <SelectTrigger id={`entrada-${campo.id}`} className={classe}><SelectValue placeholder="UF" /></SelectTrigger>
          <SelectContent className="max-h-72">
            {UFS.map((uf) => <SelectItem key={uf} value={uf} className="text-sm">{uf}</SelectItem>)}
          </SelectContent>
        </Select>
      ) : (
        <div className="relative">
          {campo.tipo === 'cep' && <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-300" />}
          <Input
            id={`entrada-${campo.id}`}
            value={valor}
            disabled={desabilitado}
            placeholder={campo.placeholder}
            maxLength={200}
            inputMode={campo.tipo === 'email' ? 'email' : ['cpf', 'documento', 'telefone', 'cep', 'numero'].includes(campo.tipo) ? 'numeric' : 'text'}
            autoComplete={campo.tipo === 'email' ? 'email' : campo.tipo === 'telefone' ? 'tel' : 'off'}
            className={cn(classe, campo.tipo === 'cep' && "pl-9")}
            onChange={(e) => onMudar(e.target.value)} />
        </div>
      )}

      {erro ? (
        <p className="text-[11px] font-bold text-red-600">{erro}</p>
      ) : campo.ajuda ? (
        <p className="text-[11px] text-slate-400">{campo.ajuda}</p>
      ) : null}
    </div>
  )
}

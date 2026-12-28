import { memo, useEffect, useRef, useState } from "react"
import { Bold, Flame, List, RemoveFormatting } from "lucide-react"
import { sanitizarNotas } from "@/lib/comercial/notas"
import { cn } from "@/lib/utils"

/**
 * O "Google Docs" da reunião: um contentEditable com o mínimo que a mesa
 * pede — negrito, o DESTAQUE EM VERMELHO das dores e listas. O componente
 * emite sempre HTML já sanitizado; o DOM interno fica intocado enquanto o
 * vendedor digita (nada de resetar innerHTML no meio da frase).
 *
 * Vermelho e negrito são INDEPENDENTES e funcionam como liga/desliga: o
 * botão acende quando o cursor está num trecho marcado; tocar de novo tira.
 * Com o cursor parado, o toque liga/desliga o vermelho do que vem a seguir
 * (antes só saía clicando em "limpar"). O vermelho é feito à mão (não pelo
 * execCommand), porque o do navegador não sabia desfazer o que voltava do
 * banco como <span class="dor">.
 */
export const EditorNotas = memo(function EditorNotas({ value, onChange, placeholder, grande }: {
  /** HTML sanitizado vindo do doc. */
  value: string
  /** Recebe o HTML JÁ sanitizado a cada edição. */
  onChange: (html: string) => void
  placeholder?: string
  /** Modo apresentação: texto maior e mais área, para ler na tela do cliente. */
  grande?: boolean
}) {
  const elRef = useRef<HTMLDivElement | null>(null)
  /** O último HTML que NÓS emitimos — eco do doc não pode resetar o cursor. */
  const ultimoEmitido = useRef<string | null>(null)

  // valor externo mudou de verdade (outra pessoa/outra ficha): reflete no DOM.
  // Re-sanitiza SEMPRE na entrada — qualquer membro do Comercial pode gravar
  // `notas`, então HTML vindo do doc é insumo não confiável (XSS).
  useEffect(() => {
    const el = elRef.current
    if (!el) return
    if (ultimoEmitido.current === value) return
    const seguro = sanitizarNotas(value || '')
    if (el.innerHTML === seguro) { ultimoEmitido.current = value; return }
    el.innerHTML = seguro
    ultimoEmitido.current = value
  }, [value])

  const emitir = () => {
    const el = elRef.current
    if (!el) return
    const limpo = sanitizarNotas(el.innerHTML)
    ultimoEmitido.current = limpo
    onChange(limpo)
  }

  const comando = (fn: () => void) => (e: React.MouseEvent) => {
    // mousedown roubaria a seleção do editor antes do comando agir
    e.preventDefault()
    elRef.current?.focus()
    fn()
    emitir()
  }

  const [ativos, setAtivos] = useState({ negrito: false, dor: false })
  // o estado dos botões acompanha o cursor dentro do editor
  useEffect(() => {
    const aoMover = () => {
      const el = elRef.current
      const sel = window.getSelection()
      if (!el || !sel?.rangeCount || !el.contains(sel.anchorNode)) return
      setAtivos({ negrito: document.queryCommandState('bold'), dor: !!dorEm(sel.anchorNode, el) })
    }
    document.addEventListener('selectionchange', aoMover)
    return () => document.removeEventListener('selectionchange', aoMover)
  }, [])

  // negrito como <b> (sem styleWithCSS): o vermelho liga o modo "CSS" do
  // navegador, e o negrito virava <span style=…>, que não era gravado
  const negrito = () => {
    document.execCommand('styleWithCSS', false, 'false')
    document.execCommand('bold')
  }

  const vermelho = () => {
    const el = elRef.current
    const sel = window.getSelection()
    if (!el || !sel?.rangeCount || !el.contains(sel.anchorNode)) return
    const range = sel.getRangeAt(0)
    if (range.collapsed) {
      const atual = dorEm(range.startContainer, el)
      // "\u200B": um ponto invisível para o cursor ter onde ficar
      const marca = document.createTextNode('\u200B')
      if (atual) {
        // sai do vermelho: o que vier depois fica fora do destaque
        atual.after(marca)
      } else {
        const span = document.createElement('span')
        span.className = 'dor'
        span.appendChild(marca)
        range.insertNode(span)
      }
      const r = document.createRange()
      r.setStart(marca, 1)
      r.collapse(true)
      sel.removeAllRanges()
      sel.addRange(r)
      return
    }
    if (todoEmDor(range, el)) tirarDor(range, el, sel)
    else {
      document.execCommand('styleWithCSS', false, 'true')
      document.execCommand('foreColor', false, '#dc2626')
      document.execCommand('styleWithCSS', false, 'false')
    }
  }

  // removeFormat não alcança <span class="dor"> (formatação por classe, que é
  // como o destaque volta do banco) — substituir a seleção pelo próprio
  // texto puro limpa TUDO, inclusive o vermelho persistido.
  const limpar = () => {
    document.execCommand('removeFormat')
    const sel = window.getSelection()
    if (!sel?.rangeCount || sel.isCollapsed) return
    const el = elRef.current
    if (!el || !el.contains(sel.anchorNode)) return
    document.execCommand('insertText', false, sel.toString())
  }

  return (
    <div className="rounded-2xl border border-slate-200 focus-within:border-primary/40 focus-within:ring-2 focus-within:ring-primary/10 transition-colors bg-white">
      <div className="flex items-center gap-1 px-2 py-1.5 border-b border-slate-100">
        <Botao rotulo="Negrito (toque de novo para tirar)" atalho="Ctrl+B" ativo={ativos.negrito} onMouseDown={comando(negrito)}>
          <Bold className="w-3.5 h-3.5" />
        </Botao>
        <Botao rotulo="Destacar dor em vermelho (toque de novo para tirar)" ativo={ativos.dor} onMouseDown={comando(vermelho)} destaque>
          <Flame className="w-3.5 h-3.5" />
        </Botao>
        <Botao rotulo="Lista" onMouseDown={comando(() => document.execCommand('insertUnorderedList'))}>
          <List className="w-3.5 h-3.5" />
        </Botao>
        <Botao rotulo="Limpar formatação (tira negrito e o vermelho do trecho selecionado)"
          onMouseDown={comando(limpar)}>
          <RemoveFormatting className="w-3.5 h-3.5" />
        </Botao>
        <p className="ml-auto text-[10px] text-slate-300 pr-1 hidden sm:block">
          selecione e toque na chama para marcar a dor · de novo para tirar
        </p>
      </div>
      <div
        ref={elRef}
        contentEditable
        suppressContentEditableWarning
        data-placeholder={placeholder || 'Anote a reunião aqui…'}
        onInput={emitir}
        onBlur={emitir}
        onKeyDown={(e) => {
          if ((e.metaKey || e.ctrlKey) && !e.shiftKey && e.key.toLowerCase() === 'b') { e.preventDefault(); negrito(); emitir() }
        }}
        onPaste={(e) => {
          // colar sempre como texto puro — formatação de fora não entra
          e.preventDefault()
          const texto = e.clipboardData.getData('text/plain')
          document.execCommand('insertText', false, texto)
        }}
        className={cn(
          "px-4 py-3 text-slate-700 leading-relaxed outline-none",
          grande ? "min-h-[60vh] text-lg md:text-xl px-6 py-5 leading-loose" : "min-h-[16rem] text-sm",
          "empty:before:content-[attr(data-placeholder)] empty:before:text-slate-300",
          "[&_.dor]:text-red-600",
          "[&_b]:font-bold [&_u]:underline",
          "[&_ul]:list-disc [&_ul]:pl-5 [&_ul]:my-1",
        )}
      />
    </div>
  )
})

function Botao({ rotulo, atalho, destaque, ativo, onMouseDown, children }: {
  rotulo: string
  atalho?: string
  destaque?: boolean
  /** O cursor está num trecho com esta marca. */
  ativo?: boolean
  onMouseDown: (e: React.MouseEvent) => void
  children: React.ReactNode
}) {
  return (
    <button type="button" title={atalho ? `${rotulo} (${atalho})` : rotulo} aria-pressed={ativo}
      onMouseDown={onMouseDown}
      className={cn(
        "w-8 h-8 rounded-lg flex items-center justify-center transition-colors",
        destaque ? "text-red-500 hover:bg-red-50" : "text-slate-400 hover:text-slate-600 hover:bg-slate-50",
        ativo && (destaque ? "bg-red-100 text-red-600" : "bg-slate-200 text-slate-800"),
      )}>
      {children}
    </button>
  )
}

// ---------- o destaque em vermelho, à mão ----------

const VERMELHOS = /(220,\s*38,\s*38|#dc2626|239,\s*68,\s*68|#ef4444)/i

/** O elemento é um destaque de dor? (a classe gravada, ou a cor que o editor aplica) */
function ehDor(n: Node): n is HTMLElement {
  if (!(n instanceof HTMLElement)) return false
  if (n.classList.contains('dor')) return true
  const tag = n.tagName
  if (tag === 'SPAN') return VERMELHOS.test(n.style.color || '')
  if (tag === 'FONT') return VERMELHOS.test(n.getAttribute('color') || '')
  return false
}

/** O destaque de dor que contém o nó, dentro do editor. */
function dorEm(no: Node | null, raiz: HTMLElement): HTMLElement | null {
  for (let n: Node | null = no; n && n !== raiz; n = n.parentNode) if (ehDor(n)) return n
  return null
}

/** Todo texto do trecho selecionado já está em vermelho? */
function todoEmDor(range: Range, raiz: HTMLElement): boolean {
  const andar = document.createTreeWalker(range.commonAncestorContainer, NodeFilter.SHOW_TEXT)
  let algum = false
  for (let n = andar.currentNode.nodeType === Node.TEXT_NODE ? andar.currentNode : andar.nextNode(); n; n = andar.nextNode()) {
    if (!range.intersectsNode(n) || !(n.textContent || '').replace(/\u200B/g, '').trim()) continue
    algum = true
    if (!dorEm(n, raiz)) return false
  }
  return algum
}

/** Troca cada destaque do fragmento pelo próprio conteúdo. */
function desembrulhar(frag: DocumentFragment | HTMLElement) {
  frag.querySelectorAll('span, font').forEach((s) => { if (ehDor(s)) s.replaceWith(...Array.from(s.childNodes)) })
}

/** Tira o vermelho SÓ do trecho selecionado (o resto do destaque continua vermelho). */
function tirarDor(range: Range, raiz: HTMLElement, sel: Selection) {
  const dono = dorEm(range.commonAncestorContainer, raiz)
  const trecho = range.extractContents()
  desembrulhar(trecho)
  const primeiro = trecho.firstChild
  const ultimo = trecho.lastChild
  if (dono) {
    // a seleção estava dentro de UM destaque: ele se parte em antes · trecho · depois
    const resto = document.createRange()
    resto.setStart(range.endContainer, range.endOffset)
    resto.setEnd(dono, dono.childNodes.length)
    const depois = resto.extractContents()
    const cauda = document.createElement('span')
    cauda.className = 'dor'
    cauda.appendChild(depois)
    dono.after(trecho)
    if ((cauda.textContent || '').length) (ultimo || dono).after(cauda)
    if (!(dono.textContent || '').length) dono.remove()
  } else {
    range.insertNode(trecho)
  }
  if (primeiro && ultimo) {
    const r = document.createRange()
    r.setStartBefore(primeiro)
    r.setEndAfter(ultimo)
    sel.removeAllRanges()
    sel.addRange(r)
  }
}

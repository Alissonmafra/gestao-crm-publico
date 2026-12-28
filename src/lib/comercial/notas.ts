import type { Diagnostico } from './diagnostico'

/**
 * As notas livres da reunião de diagnóstico — o "Google Docs" da ficha.
 *
 * O editor é um contentEditable; o que se grava no diagnóstico é SEMPRE o HTML
 * passado por `sanitizarNotas` (allowlist mínima: negrito, itálico,
 * sublinhado, listas, parágrafos e `<span class="dor">` para o destaque em
 * vermelho). O serializador `notasParaTexto` converte esse HTML no texto que
 * vai ao prompt da IA, com os destaques virando marcas [DOR CENTRAL]…[/DOR].
 *
 * Implementado com um tokenizador de string próprio (sem DOMParser) para ser
 * puro e testável em node — o insumo é bem-comportado: ou saiu do próprio
 * contentEditable do navegador, ou já passou pelo sanitizador antes.
 */

/** Cores que o botão "vermelho" do editor produz (execCommand foreColor). */
const CORES_DOR = ['#dc2626', 'rgb(220, 38, 38)', '#ef4444', 'rgb(239, 68, 68)']

const TAGS_COM_CONTEUDO_DESCARTADO = new Set([
  'script', 'style', 'iframe', 'object', 'embed', 'svg', 'head', 'title', 'meta', 'link', 'noscript',
])

/** span/font deste tag é um destaque de dor? (class dor, ou cor vermelha). */
function ehDestaqueDor(tagAberta: string): boolean {
  const t = tagAberta.toLowerCase()
  if (/class\s*=\s*["'][^"']*\bdor\b/.test(t)) return true
  return CORES_DOR.some((cor) => t.includes(cor))
}

function nomeDaTag(token: string): string {
  const m = /^<\/?\s*([a-zA-Z][a-zA-Z0-9]*)/.exec(token)
  return m ? m[1].toLowerCase() : ''
}

/** Percorre o HTML chamando os handlers — o coração do sanitizador e do serializador. */
function percorrer(html: string, visitante: {
  texto: (t: string) => void
  abre: (nome: string, tokenOriginal: string) => void
  fecha: (nome: string) => void
}) {
  const tokens = String(html || '').split(/(<[^>]*>)/)
  let descartandoAte: string | null = null
  for (const token of tokens) {
    if (!token) continue
    if (token[0] !== '<') {
      if (!descartandoAte) visitante.texto(token)
      continue
    }
    if (token.startsWith('<!') || token.startsWith('<?')) continue
    const nome = nomeDaTag(token)
    if (!nome) continue
    const fechamento = token.startsWith('</')
    if (descartandoAte) {
      if (fechamento && nome === descartandoAte) descartandoAte = null
      continue
    }
    if (TAGS_COM_CONTEUDO_DESCARTADO.has(nome)) {
      // tag void (ex.: <link>) não abre conteúdo; as demais descartam até fechar
      if (!fechamento && !token.endsWith('/>') && nome !== 'link' && nome !== 'meta') descartandoAte = nome
      continue
    }
    if (fechamento) visitante.fecha(nome)
    else visitante.abre(nome, token)
  }
}

const NORMALIZA: Record<string, string> = {
  b: 'b', strong: 'b', i: 'i', em: 'i', u: 'u',
  div: 'div', p: 'div', ul: 'ul', ol: 'ul', li: 'li',
}

/**
 * Reduz qualquer HTML ao vocabulário das notas. Nenhum atributo sobrevive
 * (nada de on*, href, style) — a única exceção é a classe `dor` do span.
 */
export function sanitizarNotas(html: string): string {
  const saida: string[] = []
  // spans/fonts aninhados: lembrar o que cada abertura virou (dor, negrito ou nada)
  const pilhaSpan: ('dor' | 'b' | null)[] = []
  percorrer(html, {
    // o ponto invisível que o editor usa para posicionar o cursor não é gravado
    texto: (t) => saida.push(t.replace(/\u200B/g, '')),
    abre: (nome, token) => {
      if (nome === 'br') { saida.push('<br>'); return }
      if (nome === 'span' || nome === 'font') {
        const dor = ehDestaqueDor(token)
        // negrito em CSS (o navegador às vezes grava assim) vira <b>
        const negrito = !dor && /font-weight\s*:\s*(bold|[6-9]00)/i.test(token)
        pilhaSpan.push(dor ? 'dor' : negrito ? 'b' : null)
        if (dor) saida.push('<span class="dor">')
        else if (negrito) saida.push('<b>')
        return
      }
      const alvo = NORMALIZA[nome]
      if (alvo) saida.push(`<${alvo}>`)
      // tag desconhecida: some, o conteúdo fica
    },
    fecha: (nome) => {
      if (nome === 'span' || nome === 'font') {
        const era = pilhaSpan.pop()
        if (era === 'dor') saida.push('</span>')
        else if (era === 'b') saida.push('</b>')
        return
      }
      const alvo = NORMALIZA[nome]
      if (alvo) saida.push(`</${alvo}>`)
    },
  })
  return saida.join('')
}

function decodificarEntidades(t: string): string {
  return t
    .replace(/&nbsp;/g, ' ')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#0?39;/g, "'")
    .replace(/&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)))
    .replace(/&amp;/g, '&')
}

/**
 * O HTML das notas vira o texto do prompt: destaques em vermelho viram
 * [DOR CENTRAL]…[/DOR], itens de lista viram "- ", blocos viram quebras.
 */
export function notasParaTexto(html: string): string {
  const partes: string[] = []
  const pilhaSpan: boolean[] = []
  percorrer(html, {
    texto: (t) => partes.push(decodificarEntidades(t)),
    abre: (nome, token) => {
      if (nome === 'br') { partes.push('\n'); return }
      if (nome === 'li') { partes.push('- '); return }
      if (nome === 'span' || nome === 'font') {
        const dor = ehDestaqueDor(token)
        pilhaSpan.push(dor)
        if (dor) partes.push('[DOR CENTRAL] ')
      }
    },
    fecha: (nome) => {
      if (nome === 'span' || nome === 'font') {
        if (pilhaSpan.pop()) partes.push(' [/DOR]')
        return
      }
      if (nome === 'div' || nome === 'p' || nome === 'li' || nome === 'ul' || nome === 'ol') {
        partes.push('\n')
      }
    },
  })
  return partes.join('')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
}

function escaparHtml(t: string): string {
  return t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
}

/**
 * Migração da ficha v1: o cenário estruturado antigo vira o texto inicial
 * das notas (uma vez só — depois disso a verdade é o editor). Dificuldades
 * marcadas como dor entram já destacadas em vermelho.
 */
export function notasDeCenarioLegado(d: Diagnostico): string | null {
  const c = d.cenario
  if (!c) return null
  const linhas: string[] = []
  const add = (rotulo: string, valor?: string | number | string[] | null) => {
    if (valor === undefined || valor === null || valor === '') return
    const texto = Array.isArray(valor) ? valor.join(', ') : String(valor)
    if (texto.trim()) linhas.push(`<div><b>${escaparHtml(rotulo)}:</b> ${escaparHtml(texto)}</div>`)
  }
  add('Canais de venda', c.canais)
  add('Canal principal', c.canalPrincipal)
  add('Verba de marketing hoje', c.verbaMarketing != null ? `R$ ${c.verbaMarketing.toLocaleString('pt-BR')}/mês` : undefined)
  add('Marketing atual', c.marketingAtual)
  add('Equipe interna', c.equipeInterna)
  const dif = (c.dificuldades || []).filter((x) => x.texto?.trim())
  if (dif.length) {
    linhas.push('<div><b>Dificuldades:</b></div><ul>' + dif.map((x) => (
      `<li>${x.dor ? `<span class="dor">${escaparHtml(x.texto.trim())}</span>` : escaparHtml(x.texto.trim())}</li>`
    )).join('') + '</ul>')
  }
  add('Impacto sentido', c.impacto)
  add('Notas', c.contexto)
  return linhas.length ? linhas.join('') : null
}

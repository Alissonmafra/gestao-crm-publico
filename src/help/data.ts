import type { HelpArticle, HelpModule } from './types'
import { articles as adminClientes } from './articles/admin-clientes'
import { articles as adminOperacao } from './articles/admin-operacao'
import { articles as adminAutomacao } from './articles/admin-automacao'
import { articles as adminComercial } from './articles/admin-comercial'
import { articles as clienteCrm } from './articles/cliente-crm'
import { articles as clienteGestao } from './articles/cliente-gestao'
import { articles as clienteConfig } from './articles/cliente-config'
import { articles as sistema } from './articles/sistema'
import generatedJson from './generated.json'

export type Box = [number, number, number, number]
export interface Generated {
  generatedAt?: string
  articles: Record<string, {
    w: number
    h: number
    marks: Record<string, Box>
    elements?: Partial<Record<'botoes' | 'abas' | 'colunas' | 'filtros' | 'secoes', string[]>>
    shots: Record<string, { w: number; h: number; marks: { label: string; box: Box | null }[] }>
  }>
}
export const generated = generatedJson as unknown as Generated

export const ARTICLES: HelpArticle[] = [...adminClientes, ...adminOperacao, ...adminAutomacao, ...adminComercial, ...clienteCrm, ...clienteGestao, ...clienteConfig, ...sistema]
export const BY_SLUG = new Map(ARTICLES.map((a) => [a.slug, a]))

export const MODULES: { name: HelpModule; description: string; color: string }[] = [
  { name: 'Clientes da Agência', description: 'Cadastro, contratos, financeiro e movimentação dos clientes', color: 'bg-blue-500' },
  { name: 'Sucesso do Cliente (CS)', description: 'Motivos de saída, métricas, priorização, ligações e reuniões de resultado', color: 'bg-emerald-500' },
  { name: 'Equipe e Tarefas', description: 'Equipe da agência, chat interno, calendário, vídeo maker, tarefas e playbooks', color: 'bg-violet-500' },
  { name: 'Automação e IA', description: 'Agentes de WhatsApp e IA, conversão de anúncios, formulários de leads', color: 'bg-amber-500' },
  { name: 'Comercial', description: 'Roteiro do closer, propostas, diagnósticos e reuniões comerciais da agência', color: 'bg-orange-500' },
  { name: 'CRM do Cliente', description: 'Dashboard, leads, funil, WhatsApp e campanhas de cada cliente', color: 'bg-rose-500' },
  { name: 'Conteúdo Social', description: 'Calendário editorial, posts e aprovação de conteúdo', color: 'bg-fuchsia-500' },
  { name: 'Gestão do Cliente', description: 'Plano de ação, agendamentos, faturamento e arquivos', color: 'bg-cyan-600' },
  { name: 'Configurações', description: 'Funil, time, usuários e opções da conta', color: 'bg-zinc-500' },
  { name: 'Sistema', description: 'Login e troca de cliente', color: 'bg-slate-500' },
]

export const imageOf = (slug: string, shot?: string) => `/help/img/${slug}${shot ? `--${shot}` : ''}.jpg`
export const helpPath = (slug: string) => `/ajuda/tela/${slug}`

const norm = (s: string) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')
const index = ARTICLES.map((a) => ({
  a,
  head: norm([a.title, ...(a.keywords ?? [])].join(' ')),
  body: norm([a.summary, a.module, ...a.whenToUse, ...a.steps.flatMap((s) => [s.title, s.text]), ...(a.glossary ?? []).flatMap((g) => [g.term, g.meaning]), ...(a.tips ?? []), ...(a.problems ?? []).flatMap((p) => [p.question, p.answer])].join(' ')),
}))

/** Busca simples: todas as palavras precisam aparecer; título e palavras-chave valem mais. */
export function searchArticles(q: string): HelpArticle[] {
  const words = norm(q).split(/\s+/).filter((w) => w.length > 1)
  if (words.length === 0) return []
  return index
    .map(({ a, head, body }) => ({ a, score: words.every((w) => head.includes(w) || body.includes(w)) ? words.reduce((s, w) => s + (head.includes(w) ? 5 : 1), 0) : 0 }))
    .filter((r) => r.score > 0)
    .sort((x, y) => y.score - x.score)
    .map((r) => r.a)
}

/** Guia da tela em que a pessoa está (usado pelo botão "?" do topo). */
export function articleForPath(pathname: string): HelpArticle | undefined {
  const exact = ARTICLES.find((a) => a.route === pathname)
  if (exact) return exact
  return ARTICLES.find((a) => a.route.includes(':') && new RegExp('^' + a.route.replace(/:[^/]+/g, '[^/]+') + '$').test(pathname))
}

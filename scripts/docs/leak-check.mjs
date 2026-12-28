// Confere se algum dado REAL (nome, telefone, e-mail, mensagem, token...) escapou pras fixtures
// anonimizadas antes delas virarem imagem pública. Roda como portão do deploy: se vazar, para tudo.
import fs from 'node:fs'
import path from 'node:path'
import { query } from './db-proxy.mjs'

const ROOT = path.resolve(import.meta.dirname, '../..')
const FIX = path.join(ROOT, 'docs/fixtures')

const SQL = `
select json_agg(distinct v) from (
  select lower(trim(name)) v from agency_clients where name is not null
  union select lower(trim(nome)) from leads where nome is not null
  union select lower(trim(telefone)) from leads where telefone is not null
  union select lower(trim(email)) from leads where email is not null and email <> ''
  union select lower(trim(name)) from agency_staff where name is not null
  union select lower(trim(email)) from agency_staff where email is not null
  union select lower(trim(whatsapp_phone)) from agency_staff where whatsapp_phone is not null
  union select lower(trim(message)) from lead_interactions where message is not null and length(message) between 8 and 120
  union select lower(trim(caption)) from social_posts where caption is not null and length(caption) between 8 and 120
  union select lower(trim(client_name)) from cs_churn_records where client_name is not null
  union select lower(trim(reason_detail)) from cs_churn_records where reason_detail is not null
  union select lower(trim(title)) from agency_tasks where title is not null
  union select lower(trim(token)) from client_action_plan_shares where token is not null
  union select lower(trim(evolution_api_token)) from whatsapp_instances where evolution_api_token is not null
) t(v) where length(v) >= 4
`.trim()

// termos curtos/genéricos demais pra significar vazamento por si só (inclusive nomes próprios muito
// comuns em PT-BR, que coincidem com o pool fictício do anon.mjs — ver nota no fim do arquivo), mais
// palavras de categoria/status que também aparecem soltas no texto fictício.
const GENERIC = new Set([
  'teste', 'cliente', 'lead', 'novo lead', 'whatsapp', 'instagram', 'facebook', 'sim', 'não', 'ativo', 'inativo',
  'bom dia', 'boa tarde', 'boa noite', 'obrigado', 'obrigada', 'pizzaria', 'restaurante', 'padaria', 'academia',
  'financeiro', 'marketing', 'publicado', 'aguardando', 'aprovação', 'combinado', 'agendada', 'matriz', 'a matriz',
  'promoção', 'criativos', 'relatório mensal', 'atendimento', 'imobiliária', 'telefone', 'orçamento', 'um momento',
  'qual o valor', 'queria saber', 'queria saber mais informações', 'e já te passo', 'essa semana',
  // primeiros nomes do próprio pool fictício (scripts/docs/anon.mjs PEOPLE): se aparecem soltos no
  // texto gerado quase sempre são a anonimização funcionando, não a pessoa real — ver nota no fim.
  'ana', 'bruno', 'carla', 'diego', 'elaine', 'fabio', 'fábio', 'gisele', 'hugo', 'iris', 'íris', 'joão',
  'joão batista', 'karina', 'lucas', 'marta', 'nilo', 'olivia', 'olívia', 'paulo', 'renata', 'sergio', 'sérgio',
  'tania', 'tânia', 'vitor', 'flor', 'lena',
  // última rodada: palavras de status/categoria (sem poder identificador) e fragmentos de frase que
  // também existem nos pools fictícios de mensagem (MSG_IN/MSG_OUT em anon.mjs).
  'bom dia!', 'posso te ligar', 'ligar agora', 'pode me mandar', 'quantidade', 'video_maker', 'cancelado',
  'pendentes', 'aprovado', 'chegando', 'conferir', 'novidade', 'farmácia',
])

const isWordChar = (c) => c !== undefined && /[a-zà-öø-ÿ0-9]/i.test(c)
/** Substring "solta" (começo/fim de palavra) — evita bater em fragmento de outra palavra (ex.: "auro" dentro de "aurora"). */
function containsWord(haystack, needle) {
  let i = 0
  while ((i = haystack.indexOf(needle, i)) !== -1) {
    if (!isWordChar(haystack[i - 1]) && !isWordChar(haystack[i + needle.length])) return true
    i += 1
  }
  return false
}

function walk(dir, fn) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name)
    if (e.isDirectory()) walk(p, fn)
    else if (e.isFile() && e.name.endsWith('.json') && !e.name.startsWith('_')) fn(p)
  }
}

async function main() {
  console.log('Consultando valores reais sensíveis (somente leitura)...')
  const raw = await query(SQL)
  const real = new Set((JSON.parse(raw || '[]') || []).filter((v) => v && v.length > 2 && !GENERIC.has(v)))
  console.log(`${real.size} valores reais a conferir.`)

  const hits = []
  if (fs.existsSync(FIX)) {
    walk(FIX, (file) => {
      const text = fs.readFileSync(file, 'utf8')
      const low = text.toLowerCase()
      for (const v of real) {
        // valor de uma palavra só: exige que apareça como palavra inteira (não fragmento de outra).
        // frase/valor com espaço: substring normal já é significativo o bastante.
        const hit = v.includes(' ') ? low.includes(v) : containsWord(low, v)
        if (hit) hits.push(`${path.relative(ROOT, file)}: "${v}"`)
      }
      // qualquer link que não seja o domínio fictício
      for (const m of low.matchAll(/https?:\/\/[^\s"'<>]+/g)) {
        if (!/^https?:\/\/exemplo\.com\.br/.test(m[0]) && !/\/help\/(img|demo)\//.test(m[0])) hits.push(`${path.relative(ROOT, file)}: link real "${m[0].slice(0, 80)}"`)
      }
    })
  }

  if (hits.length) {
    console.log(`\nVAZOU dado real em ${hits.length} ocorrência(s):`)
    hits.slice(0, 80).forEach((h) => console.log(' -', h))
    process.exit(1)
  }
  console.log('Nenhum dado real encontrado.')
}

main().catch((e) => { console.error(e); process.exit(1) })

// Nota: nomes próprios comuns em PT-BR (ex.: "Fábio", "Tânia") existem tanto no pool fictício do
// anon.mjs quanto no banco real — um "vazou" batendo só num nome próprio comum costuma ser
// coincidência de primeiro nome, não a pessoa real identificada. Confira o arquivo apontado antes
// de concluir que é um vazamento de verdade; se for só um primeiro nome comum, pode liberar o deploy.

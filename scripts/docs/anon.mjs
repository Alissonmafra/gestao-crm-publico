// Anonimiza as respostas da API antes de virarem dados de demonstração.
// Regra: nega por padrão. Todo texto é trocado, salvo datas, números e códigos técnicos conhecidos.
const hash = (s) => { let h = 2166136261; for (const ch of String(s)) h = Math.imul(h ^ ch.codePointAt(0), 16777619) >>> 0; return h }
const pick = (pool, s) => pool[hash(s) % pool.length]

const BIZ = ['Padaria Aurora', 'Academia Vértice', 'Clínica Bem Viver', 'Pizzaria Dona Lena', 'Ótica Horizonte', 'Loja Trilha Calçados', 'Imobiliária Porto Alto', 'Studio Flor de Lis', 'Auto Center Pioneiro', 'Restaurante Sabor da Serra', 'Moda Nogueira', 'Pet Shop Amigo Fiel', 'Contábil Exata', 'Hamburgueria Brasa 12', 'Escola Saber Mais', 'Turismo Rota Azul', 'Farmácia Vida Nova', 'Cafeteria Grão Nobre', 'Construtora Alicerce', 'Barbearia Navalha', 'Sorveteria Polar', 'Floricultura Jasmim', 'Mercado Bom Preço', 'Advocacia Prado', 'Joalheria Safira']
const SUFIXO = ['', '', ' Centro', ' Prime', ' Vila Nova', ' Express', ' Matriz']
const biz = (v) => pick(BIZ, v) + pick(SUFIXO, 's' + v)
const PEOPLE = ['Ana Ribeiro', 'Bruno Teles', 'Carla Mendes', 'Diego Farias', 'Elaine Prado', 'Fábio Rocha', 'Gisele Nunes', 'Hugo Martins', 'Íris Campos', 'João Batista', 'Karina Lopes', 'Lucas Vieira', 'Marta Siqueira', 'Nilo Castro', 'Olívia Pinto', 'Paulo Freitas', 'Renata Dias', 'Sérgio Alves', 'Tânia Moura', 'Vitor Leal']
const CITY = ['Vila Serena', 'Campo Belo', 'Porto Claro', 'Monte Verde', 'Santa Aurora']
const STAGE = ['Novo Lead', 'Em Contato', 'Proposta Enviada', 'Negociação', 'Ganho', 'Perdido']
const MSG_IN = ['Oi, vi o anúncio e queria saber mais informações.', 'Bom dia! Qual o valor do orçamento?', 'Vocês atendem na minha região?', 'Ainda tem disponibilidade essa semana?', 'Pode me mandar o catálogo?']
const MSG_OUT = ['Olá! Tudo bem? Já te chamo com os detalhes.', 'Claro, um momento que já te passo os valores.', 'Posso te ligar agora pra explicar melhor?', 'Perfeito, vou verificar e já retorno.']
const TASK = ['Revisar criativos da semana', 'Ligar pro cliente sobre renovação', 'Aprovar posts pendentes', 'Atualizar relatório mensal', 'Agendar reunião de resultados']
const NOTE = ['Cliente satisfeito com os resultados.', 'Pediu ajuste no prazo de entrega.', 'Combinado retorno na próxima semana.', 'Aguardando aprovação do orçamento.']
const REASON_DETAIL = ['Cliente relatou dificuldade financeira no período.', 'Decidiu internalizar a equipe de marketing.', 'Fim de ciclo do contrato, sem renovação.', 'Mudança na direção da empresa.']
const CAPTION = ['Novidade chegando! Venha conferir as condições especiais desta semana.', 'Agende sua visita e conheça nossos serviços de perto.', 'Promoção imperdível só até domingo!']
const TEXT = ['Texto de exemplo usado apenas para ilustrar a documentação.', 'Conteúdo de demonstração: os dados desta tela são fictícios.', 'Descrição fictícia do negócio, com serviços e área de atendimento.']

// textos técnicos que podem aparecer como estão
const SAFE_KEY = /(^|_)(status|type|state|channel|network|severity|currency|date|day|month|week|hour|time|level|tag|tone|language|locale|color|platform|gender|device|position|mode|source|medium|period|category|role|model|unit|freq|frequency|kind|weekday|held|contact_made|retention_attempted|has_contract|has_social_media|has_video_maker|has_traffic_paid|is_active|is_current)$|_at$|_date$|^(key|status|etapa_funil|reason|lead_source|canal|origem|direction)$/i
const TECH = /^(\d{4}-\d{2}(-\d{2})?([T ].*)?|-?\d+(\.\d+)?|#[0-9a-f]{3,8}|true|false|pt-BR|BRL|-?\d{1,2}:\d{2}.*|\d{1,2}-\d{1,2})$/
const NAMEKEY = /(^|_|[a-z])(name|username|title|handle|label|instance|page|author|actor|business|owner|caption|keyword|text|summary|body|subject|client|cliente)$|_name$|^nome/i
const CODE = /^([A-Z0-9]+(_[A-Z0-9]+)*|[a-z]+(_[a-z0-9]+)*)$/
const TECHKEY = /(type|status|state|destination|format|position|category|level|event|key|channel|network|tag|source|medium|mode|unit|canal|role|platform|device|gender|stage|kind|tone|etapa)$/i
const MONEY = /(spend|cost|value|budget|balance|revenue|price|valor|gasto|custo|amount|investimento|receita|monthly_value|ltv)/i
const IMG = /(image|thumb|photo|picture|avatar|logo|media_url|preview|video|cover|full_picture|url_img|foto)/i

const cache = new Map()
export const reverse = new Map()
const rev = (fake, real) => { reverse.set(fake, real); return fake }
function fakeString(key, v, ctx) {
  const k = key.toLowerCase()
  if (v === '') return v
  if (/reason_detail|detalhe/.test(k)) return pick(REASON_DETAIL, v)
  if (/^https?:|^data:|^\/\//.test(v)) return IMG.test(k) || /\.(jpe?g|png|webp|gif|mp4)/i.test(v) ? `/help/demo/foto-${1 + (hash(v) % 6)}.svg` : 'https://exemplo.com.br/'
  if (/token|secret|password|hash|apikey|api_key/.test(k)) return 'demo' + (hash(v) % 9999)
  if (/e-?mail/.test(k) || /@[\w-]+\./.test(v)) return pick(PEOPLE, v).split(' ')[0].toLowerCase().normalize('NFD').replace(/[^a-z]/g, '') + '@exemplo.com.br'
  if (/phone|whats|telefone|celular|jid|remote|whatsapp_phone/.test(k)) return '5535' + String(900000000 + (hash(v) % 99999999))
  if (/(^|_)(id|ids)$|external|resource/.test(k) && !/ /.test(v)) return rev(/^\d+$/.test(v) ? String(hash(v)).padStart(v.length, '7').slice(0, v.length) : 'demo-' + hash(v).toString(36), v)
  if (/^\d{8,}$/.test(v)) return String(hash(v)).padStart(v.length, '7').slice(0, v.length)
  if (NAMEKEY.test(k) ? /^\d{4}-\d{2}/.test(v) : (SAFE_KEY.test(k) && v.length < 60 && !/@/.test(v)) || TECH.test(v) || (CODE.test(v) && TECHKEY.test(k))) return v
  const m = k + '|' + v
  if (cache.has(m)) return cache.get(m)
  let out
  if (/^etapa_funil$|^stage$|pipeline_stage/.test(k) || (k === 'name' && /stage|etapa|pipeline/.test(ctx))) out = pick(STAGE, v)
  else if (/^(message|texto_mensagem)$/.test(k) && /direction/.test(ctx)) out = pick(ctx.includes('in') ? MSG_IN : MSG_OUT, v)
  else if (/message|texto|conteudo_mensagem/.test(k)) out = pick([...MSG_IN, ...MSG_OUT], v)
  else if (/push_name|contact_name|nome_contato/.test(k)) out = pick(PEOPLE, v)
  else if (/task_title|titulo_tarefa/.test(k) || (k === 'title' && /task/.test(ctx))) out = pick(TASK, v)
  else if (/caption|legenda/.test(k)) out = pick(CAPTION, v)
  else if (/note|obs|observ/.test(k)) out = pick(NOTE, v)
  else if (/city|cidade/.test(k)) out = pick(CITY, v)
  else if (/address|endereco|logradouro/.test(k)) out = 'Rua das Acácias, ' + (10 + (hash(v) % 900))
  else if (/employee|staff|responsavel|funcionario|assigned|owner|vendedor/.test(k) || (k === 'name' && /staff|employee/.test(ctx))) out = pick(PEOPLE, v)
  else if (/lead_name|contact|nome_lead/.test(k) || (k === 'name' && /lead/.test(ctx)) || (k === 'nome' && !/cliente|account|empresa/.test(ctx))) out = pick(PEOPLE, v)
  else if (/^(title|name|nome)$|_title$|_name$|client_name|empresa/.test(k)) out = biz(v)
  else if (v.length > 60) out = pick(TEXT, v)
  else out = pick(PEOPLE, v)
  cache.set(m, out)
  return out
}
export const cleanName = (k, v, ctx) => (CODE.test(v) && /_/.test(v) && v.length > 8 && !TECHKEY.test(k) && !SAFE_KEY.test(k) && !/(^|_)id$/.test(k) ? fakeString(k, v, ctx) : v)

export function anon(v, key = '', ctx = '') {
  if (v === null || typeof v === 'boolean') return v
  if (typeof v === 'number') {
    if (MONEY.test(key) && !/_count|_id$|count$/.test(key)) return Math.round(v * 73.7) / 100
    return v
  }
  if (typeof v === 'string') return fakeString(key, v, ctx)
  // listas de frases (histórico de mensagens, textos longos) ficam curtas pra foto mostrar o resto da tela
  if (Array.isArray(v) && v.length > 6 && v.every((x) => typeof x === 'object')) v = v.slice(0, 6)
  if (Array.isArray(v)) return v.map((x) => anon(x, key, ctx))
  const out = {}
  for (const [k, x] of Object.entries(v)) {
    const nk = /^[\w.$-]{1,60}$/.test(k) ? k : fakeString('keyword', k, ctx)
    out[nk] = anon(x, k, ctx + ' ' + key)
  }
  return out
}

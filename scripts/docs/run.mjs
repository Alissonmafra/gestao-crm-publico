// Documentação automática do minha-gestao.
//   npm run docs         → fotografa todas as telas com os dados fictícios e atualiza src/help/generated.json
//   npm run docs:dados   → renova os dados fictícios (lê o banco em modo somente leitura e anonimiza)
//   npm run docs:check   → confere se toda tela tem guia e se os itens numerados ainda existem
// Opções: --so=slug1,slug2 limita as telas. --faltam (com docs:dados) só busca o que falta.
import fs from 'node:fs'
import path from 'node:path'
import crypto from 'node:crypto'
import { spawn } from 'node:child_process'
import { pathToFileURL } from 'node:url'

const ROOT = path.resolve(import.meta.dirname, '../..')
const FIX = path.join(ROOT, 'docs/fixtures')
const IMG = path.join(ROOT, 'public/help/img')
const OUT = path.join(ROOT, 'src/help/generated.json')
const mode = process.argv[2] ?? 'capturar'
const only = (process.argv.find((a) => a.startsWith('--so=')) ?? '').slice(5).split(',').filter(Boolean)

// rotas que existem no App.tsx mas não precisam de guia (redirect/alias/página legal)
const SKIP_ROUTES = new Set(['/kanban', '/wa/:slug', '/admin/playbooks/:folderId', '/politica-privacidade', '/termos-servico'])

// ---- inventário: rotas do App.tsx vs. artigos
const appSrc = fs.readFileSync(path.join(ROOT, 'src/App.tsx'), 'utf8')
const routes = [...appSrc.matchAll(/<Route path="([^"]+)"/g)].map((m) => m[1]).filter((r) => r !== '*' && !r.startsWith('/ajuda'))
const files = fs.readdirSync(path.join(ROOT, 'src/help/articles')).filter((f) => f.endsWith('.ts'))
let articles = []
for (const f of files) articles.push(...(await import(pathToFileURL(path.join(ROOT, 'src/help/articles', f)))).articles)
const bySlug = new Map(articles.map((a) => [a.slug, a]))
const problems = []
for (const r of routes) if (!SKIP_ROUTES.has(r) && !articles.some((a) => a.route === r)) problems.push(`Tela sem guia: ${r}`)
for (const a of articles) {
  if (!routes.includes(a.route)) problems.push(`Guia de tela que não existe mais: ${a.slug} (${a.route})`)
  for (const r of a.related ?? []) if (!bySlug.has(r)) problems.push(`Guia "${a.slug}" cita "${r}", que não existe`)
}
if (bySlug.size !== articles.length) problems.push('Há guias com o mesmo slug')
if (mode === 'conferir') {
  const gen = fs.existsSync(OUT) ? JSON.parse(fs.readFileSync(OUT, 'utf8')) : { articles: {} }
  for (const a of articles) if (!gen.articles[a.slug]) problems.push(`Guia sem imagem: ${a.slug} (rode npm run docs)`)
  problems.push(...(gen.warnings ?? []))
  console.log(problems.length ? problems.map((p) => '- ' + p).join('\n') : 'Documentação em dia.')
  process.exit(problems.some((p) => /^Tela sem guia|^Guia/.test(p)) ? 1 : 0)
}

const { chromium } = await import('playwright-core')
fs.mkdirSync(FIX, { recursive: true })
fs.mkdirSync(IMG, { recursive: true })
const metaFile = path.join(FIX, '_meta.json')
const collect = mode === 'dados'
let db = null, anonLib = null
let meta = fs.existsSync(metaFile) ? JSON.parse(fs.readFileSync(metaFile, 'utf8')) : {}

if (collect) {
  db = await import('./db-proxy.mjs')
  anonLib = await import('./anon.mjs')
  const one = async (sql) => {
    const raw = (await db.query(sql)).trim()
    return raw ? JSON.parse(raw) : null
  }
  if (!only.length && !process.argv.includes('--faltam')) for (const f of fs.readdirSync(FIX)) fs.rmSync(path.join(FIX, f))

  // usuário "logado" fictício: um admin/owner real, pra bater com as regras de permissão reais
  const adminRow = await one(`select json_build_object('user_id', user_id, 'email', email) from agency_staff where role in ('owner','admin') and user_id is not null and is_active order by created_at limit 1`)
  // cliente de demonstração: conta ativa com mais atividade (leads + posts + tarefas), pra toda tela ter o que mostrar
  const accountRow = await one(`
    select json_build_object('id', id, 'name', name, 'slug', slug) from accounts a
    where exists (select 1 from leads where account_id = a.id)
    order by (select count(*) from leads where account_id = a.id) desc
    limit 1
  `)
  if (!adminRow || !accountRow) throw new Error('Não achei um admin/owner ativo ou uma conta de demonstração com leads — confira o banco.')

  const fakeUserId = '00000000-0000-4000-8000-' + crypto.createHash('sha1').update(adminRow.user_id).digest('hex').slice(0, 12)
  const fakeAccount = { id: '00000000-0000-4000-9000-' + crypto.createHash('sha1').update(accountRow.id).digest('hex').slice(0, 12), name: anonLib.anon(accountRow.name, 'name', 'account'), slug: 'demo' }
  anonLib.reverse.set(fakeUserId, adminRow.user_id)
  anonLib.reverse.set(fakeAccount.id, accountRow.id)

  meta = {
    date: (only.length || process.argv.includes('--faltam')) && meta.date ? meta.date : new Date().toISOString(),
    adminUserId: adminRow.user_id,
    fakeUserId,
    demoAccountId: accountRow.id,
    fakeAccount,
  }
  fs.writeFileSync(metaFile, JSON.stringify(meta, null, 1))
}

// chaves usadas pelo app (mesmas do .env.docs.local usado no build local da documentação)
const API_BASE = process.env.DOCS_API_BASE || 'https://gestao.example.com'
const ANON_KEY = process.env.DOCS_ANON_KEY || 'SUA_CHAVE_ANON_SUPABASE_AQUI'
const AUTH_HOST = new URL(API_BASE).hostname
const STORAGE_KEY = `sb-${AUTH_HOST.split('.')[0]}-auth-token`

const keyOf = (method, url, body) => {
  const u = new URL(url)
  const q = [...u.searchParams].map(([k, v]) => `${k}=${v}`).sort().join('&')
  return crypto.createHash('sha1').update([method, u.pathname, q, body ?? ''].join('|')).digest('hex').slice(0, 20)
}
const missing = new Set()

async function api(route) {
  const req = route.request(), method = req.method(), url = req.url(), body = req.postData()
  const u = new URL(url)
  if (method !== 'GET' && method !== 'HEAD') return route.fulfill({ status: 204, body: '' })
  const file = path.join(FIX, keyOf(method, url, body) + '.json')
  if (collect && !fs.existsSync(file)) {
    let pathWithQuery = u.pathname + u.search
    // troca qualquer id/token fictício (já anonimizado antes) pelo valor real, pra consulta real funcionar
    for (const [fake, real] of anonLib.reverse) if (pathWithQuery.includes(fake)) pathWithQuery = pathWithQuery.replaceAll(fake, real)
    try {
      const data = await db.answer(method, pathWithQuery)
      const name = u.pathname.replace(/^\/rest\/v1\/|^\/functions\/v1\//, '')
      fs.writeFileSync(file, JSON.stringify(anonLib.anon(data, '', name)))
    } catch (e) {
      missing.add(`${method} ${u.pathname}: ${String(e.message).split('\n')[0].slice(0, 160)}`)
      return route.fulfill({ contentType: 'application/json', body: u.pathname.includes('/rest/v1/') ? '[]' : '{}' })
    }
  }
  if (!fs.existsSync(file)) {
    missing.add(`${method} ${u.pathname}`)
    return route.fulfill({ contentType: 'application/json', body: u.pathname.includes('/rest/v1/') ? '[]' : '{}' })
  }
  return route.fulfill({ contentType: 'application/json', body: fs.readFileSync(file, 'utf8') })
}

// resposta fixa pro supabase-js nunca precisar de rede de verdade pra validar a sessão
function fakeAuthUser() {
  return { id: meta.fakeUserId, aud: 'authenticated', role: 'authenticated', email: 'demo@exemplo.com.br', email_confirmed_at: meta.date, app_metadata: {}, user_metadata: {}, created_at: meta.date }
}
async function authRoute(route) {
  const u = new URL(route.request().url())
  if (u.pathname.endsWith('/auth/v1/user')) return route.fulfill({ contentType: 'application/json', body: JSON.stringify(fakeAuthUser()) })
  if (u.pathname.includes('/auth/v1/token')) {
    const now = Math.floor(Date.now() / 1000)
    return route.fulfill({
      contentType: 'application/json',
      body: JSON.stringify({ access_token: 'demo-token', token_type: 'bearer', expires_in: 3600, expires_at: now + 3600, refresh_token: 'demo-refresh', user: fakeAuthUser() }),
    })
  }
  return route.fulfill({ status: 204, body: '' })
}

const PORT = 5187
const server = spawn('npx', ['vite', 'preview', '--port', String(PORT), '--strictPort'], { cwd: ROOT, stdio: 'ignore', detached: true })
process.on('exit', () => { try { process.kill(-server.pid) } catch {} })
for (let i = 0; i < 30; i++) {
  await new Promise((r) => setTimeout(r, 500))
  try { if ((await fetch(`http://localhost:${PORT}/`)).ok) break } catch {}
  if (i === 29) throw new Error(`vite preview não respondeu na porta ${PORT} a tempo`)
}
const browser = await chromium.launch({ args: ['--lang=pt-BR'] })

const loc = async (page, t) => {
  let l
  if (t.role) {
    const loose = page.getByRole(t.role, t.name ? { name: t.name } : {})
    if (!t.name) l = loose
    else {
      const exact = page.getByRole(t.role, { name: t.name, exact: true }).locator('visible=true')
      const starts = page.getByRole(t.role, { name: new RegExp('^\\s*' + t.name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')) }).locator('visible=true')
      l = (await exact.count()) > (t.nth ?? 0) ? exact : (await starts.count()) > (t.nth ?? 0) ? starts : loose
    }
  } else if (t.label) l = page.getByLabel(t.label)
  else if (t.placeholder) l = page.getByPlaceholder(t.placeholder)
  else if (t.text) l = page.getByText(t.text, { exact: t.exact ?? false })
  else l = page.locator(t.css)
  return l.locator('visible=true').nth(t.nth ?? 0)
}

async function open(a) {
  const ctx = await browser.newContext({ viewport: { width: 1480, height: 900 }, deviceScaleFactor: 1.25, locale: 'pt-BR', timezoneId: 'America/Sao_Paulo', reducedMotion: 'reduce' })
  const page = await ctx.newPage()
  if (meta.date) await page.clock.install({ time: new Date(meta.date) })
  if (!['login', 'login-admin'].includes(a.slug)) {
    const now = Math.floor(Date.now() / 1000)
    const session = { access_token: 'demo-token', token_type: 'bearer', expires_in: 3600, expires_at: now + 3600, refresh_token: 'demo-refresh', user: fakeAuthUser() }
    await page.addInitScript(({ key, session, account }) => {
      localStorage.setItem(key, JSON.stringify(session))
      if (account) localStorage.setItem('currentAccount', JSON.stringify(account))
    }, { key: STORAGE_KEY, session, account: a.access === 'Cliente' || a.access === 'Público (sem login)' ? meta.fakeAccount : meta.fakeAccount })
  }
  await page.route('**/*', (r) => {
    const u = new URL(r.request().url())
    if (u.hostname === AUTH_HOST && u.pathname.startsWith('/rest/v1/')) return api(r)
    if (u.hostname === AUTH_HOST && u.pathname.startsWith('/functions/v1/')) return api(r)
    if (u.hostname === AUTH_HOST && u.pathname.startsWith('/auth/v1/')) return authRoute(r)
    if (u.hostname === AUTH_HOST && u.pathname.startsWith('/storage/v1/')) return r.fulfill({ status: 404, body: '' })
    if (u.hostname === 'localhost') return r.continue()
    if (/fonts\.googleapis|fonts\.gstatic/.test(u.hostname)) return r.continue()
    return u.protocol.startsWith('data') ? r.continue() : r.abort()
  })
  await page.goto(`http://localhost:${PORT}${urlOf(a.route)}`)
  await settle(page)
  return { ctx, page }
}
function urlOf(route) {
  return route.replace(':token', 'demo-token').replace(':folderId', '1').replace(':slug', 'demo')
}
async function settle(page) {
  await page.waitForLoadState('networkidle', { timeout: collect ? 60000 : 15000 }).catch(() => {})
  await page.waitForFunction(() => !document.querySelector('[data-slot=skeleton], .animate-pulse'), null, { timeout: 4000 }).catch(() => {})
  await page.waitForTimeout(700)
}
async function fit(page) {
  const h = await page.evaluate(() => Math.max(document.documentElement.scrollHeight, ...[...document.querySelectorAll('main')].map((m) => m.scrollHeight + 60)))
  await page.setViewportSize({ width: 1480, height: Math.round(Math.min(1650, Math.max(760, h))) })
  await page.waitForTimeout(500)
}
async function measure(page, t, warn) {
  try {
    const b = await (await loc(page, t)).boundingBox({ timeout: 1500 })
    const v = page.viewportSize()
    if (!b || b.y + b.height / 2 > v.height || b.y < 0 || b.x + b.width / 2 > v.width) { warn?.(); return null }
    return [b.x / v.width, b.y / v.height, b.width / v.width, b.height / v.height].map((n) => Math.round(n * 1e4) / 1e4)
  } catch { warn?.(); return null }
}
// só registra nomes que existem no código (nunca dado da tela)
const SRC = []
for (const e of fs.readdirSync(path.join(ROOT, 'src'), { recursive: true })) if (/\.(tsx|ts)$/.test(e) && !String(e).startsWith('help')) SRC.push(fs.readFileSync(path.join(ROOT, 'src', String(e)), 'utf8'))
const CODE = SRC.join('\n')
const known = (s) => s.length > 1 && s.length < 60 && CODE.includes(s)
const inventory = (page) => page.evaluate(() => {
  const root = document.querySelector('main') ?? document.body
  const txt = (els) => [...new Set([...els].filter((e) => e.offsetParent !== null).map((e) => (e.innerText || e.getAttribute('aria-label') || '').trim().split('\n')[0].trim()).filter(Boolean))]
  return {
    botoes: txt(root.querySelectorAll('button:not([role=tab]), header button, a[class*=inline-flex]')),
    abas: txt(root.querySelectorAll('[role=tab]')),
    colunas: txt(root.querySelectorAll('th')),
    filtros: [...new Set([...root.querySelectorAll('input[placeholder],textarea[placeholder]')].map((e) => e.placeholder))],
    secoes: txt(root.querySelectorAll('h2,h3')),
  }
})

const gen = fs.existsSync(OUT) ? JSON.parse(fs.readFileSync(OUT, 'utf8')) : { articles: {} }
const warnings = []
const list = only.length ? articles.filter((a) => only.includes(a.slug)) : articles
async function screen(n, a) {
  process.stdout.write(`[${n + 1}/${list.length}] ${a.slug}\n`)
  const warn = (m) => warnings.push(`${a.slug}: ${m}`)
  const entry = { marks: {}, shots: {} }
  try {
    let { ctx, page } = await open(a)
    page.on('pageerror', (e) => warn('erro na tela: ' + e.message.slice(0, 120)))
    await fit(page)
    await settle(page)
    if (!collect) {
      for (const [i, s] of a.steps.entries()) if (s.mark) { const b = await measure(page, s.mark, () => warn(`passo ${i + 1} sem marcação (${JSON.stringify(s.mark)})`)); if (b) entry.marks[i] = b }
      await page.screenshot({ path: path.join(IMG, a.slug + '.jpg'), type: 'jpeg', quality: 72 })
      const v = page.viewportSize(); entry.w = v.width; entry.h = v.height
      const inv = await inventory(page)
      entry.elements = Object.fromEntries(Object.entries(inv).map(([k, l]) => [k, l.filter(known).slice(0, 30)]).filter(([, l]) => l.length))
    }
    await ctx.close()
    for (const s of a.shots ?? []) {
      ;({ ctx, page } = await open(a))
      try {
        await fit(page)
        for (const act of s.actions) {
          if (act.click) await (await loc(page, act.click)).click({ timeout: 4000 })
          else if (act.fill) await (await loc(page, act.fill)).fill(act.value, { timeout: 4000 })
          else if (act.scroll) await (await loc(page, act.scroll)).scrollIntoViewIfNeeded({ timeout: 4000 })
          else if (act.wait) await page.waitForTimeout(Math.min(act.wait, 4000))
          await settle(page)
        }
        const popup = await page.locator('[role=dialog],[role=listbox],[role=menu]').locator('visible=true').count()
        if (!popup && !s.actions.some((x) => x.scroll)) {
          await fit(page)
          const last = s.actions.findLast((x) => x.click)
          if (last) await (await loc(page, last.click)).evaluate((e) => { const r = e.getBoundingClientRect(); if (r.top > innerHeight * 0.45) { let p = e.parentElement; while (p && p.scrollHeight <= p.clientHeight + 4) p = p.parentElement; (p ?? document.documentElement).scrollTop += r.top - 120 } }).catch(() => {})
          await page.waitForTimeout(400)
        }
        if (!collect) {
          const marks = []
          for (const m of s.marks ?? []) { const b = await measure(page, m.target, () => warn(`imagem ${s.id} sem "${m.label}"`)); marks.push({ label: m.label, box: b }) }
          await page.screenshot({ path: path.join(IMG, `${a.slug}--${s.id}.jpg`), type: 'jpeg', quality: 72 })
          const v = page.viewportSize(); entry.shots[s.id] = { w: v.width, h: v.height, marks }
        }
      } catch (e) { warn(`imagem "${s.id}" não saiu: ${e.message.split('\n')[0].slice(0, 120)}`) }
      await ctx.close()
    }
  } catch (e) { warn('tela não abriu: ' + e.message.split('\n')[0]) }
  if (!collect) gen.articles[a.slug] = entry
}
const queue = [...list.entries()]
await Promise.all(Array.from({ length: 3 }, async () => { for (let job; (job = queue.shift()); ) await screen(...job) }))
await browser.close()
if (!collect) {
  if (!only.length) for (const s of Object.keys(gen.articles)) if (!bySlug.has(s)) delete gen.articles[s]
  gen.generatedAt = new Date().toISOString()
  gen.warnings = only.length ? gen.warnings ?? [] : warnings
  fs.writeFileSync(OUT, JSON.stringify(gen))
}
console.log('\nAvisos:', warnings.length); warnings.forEach((w) => console.log(' -', w))
if (missing.size) { console.log('Sem dados:', missing.size); [...missing].forEach((m) => console.log(' -', m)) }
if (problems.length) { console.log('Pendências:'); problems.forEach((p) => console.log(' -', p)) }
process.exit(0)

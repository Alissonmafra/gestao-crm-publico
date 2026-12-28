// Acesso somente-leitura ao banco de produção pra popular dados de demonstração.
//   query(sql)      -> roda SQL via SSH no Postgres da VPS, dentro de BEGIN READ ONLY ... ROLLBACK.
//   answer(method, url, body) -> encaminha a chamada exatamente como o app faria, pro PostgREST
//                                 real da VPS (com a service role key), sem reimplementar a sintaxe
//                                 de query string: o backend já É PostgREST, então só repassamos.
import { spawn } from 'node:child_process'

const SSH_HOST = 'root@203.0.113.10'
const DB_CONTAINER = 'app_db'
const API_BASE = process.env.DOCS_API_BASE || 'https://gestao.example.com'
// só exigida por answer() (busca de fixtures via API) — query() não precisa dela.
const SERVICE_ROLE_KEY = process.env.DOCS_SERVICE_ROLE_KEY

// Manda o SQL pelo stdin (não como argumento) — evita todo problema de aspas/escaping do shell
// remoto ao atravessar o ssh, igual ao padrão já usado o resto desta sessão (echo/cat | ssh ...).
function sshStdin(args, stdin) {
  return new Promise((resolve, reject) => {
    const p = spawn('ssh', ['-o', 'ControlMaster=auto', '-o', 'ControlPersist=120', '-o', 'ControlPath=/tmp/docs-ssh-%r@%h:%p', SSH_HOST, ...args])
    let out = '', err = ''
    p.stdout.on('data', (d) => (out += d))
    p.stderr.on('data', (d) => (err += d))
    p.on('close', (code) => (code === 0 ? resolve(out) : reject(new Error(err || `ssh exit ${code}`))))
    p.stdin.end(stdin)
  })
}

/** SQL somente-leitura (BEGIN READ ONLY ... ROLLBACK), saída em uma linha JSON por registro (-t -A). */
export async function query(sql) {
  const wrapped = `BEGIN READ ONLY;\n${sql};\nROLLBACK;\n`
  const out = await sshStdin(['docker', 'exec', '-i', DB_CONTAINER, 'psql', '-U', 'postgres', '-d', 'postgres', '-v', 'ON_ERROR_STOP=1', '-qAt'], wrapped)
  return out.trim()
}

/** Repassa a chamada (método + path + querystring + corpo) pro PostgREST real, com a service role key. */
export async function answer(method, pathWithQuery, body) {
  if (!SERVICE_ROLE_KEY) throw new Error('DOCS_SERVICE_ROLE_KEY não definida — exporte a service_role key do minha-gestao antes de rodar npm run docs:dados')
  const res = await fetch(`${API_BASE}${pathWithQuery}`, {
    method,
    headers: {
      apikey: SERVICE_ROLE_KEY,
      Authorization: `Bearer ${SERVICE_ROLE_KEY}`,
      'Content-Type': 'application/json',
      Prefer: 'count=exact',
    },
    body: method === 'GET' || method === 'HEAD' ? undefined : body,
  })
  const text = await res.text()
  if (!res.ok) throw new Error(`${res.status} ${text.slice(0, 200)}`)
  return text ? JSON.parse(text) : null
}

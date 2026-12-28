// Token por delegação em todo o domínio do Google Workspace: a conta de
// serviço (chave em GOOGLE_MEET_SA_KEY_JSON) assina um JWT "agindo como"
// qualquer conta @example.com, pros escopos liberados pro Client ID dela
// no Admin Console. Usado hoje pra ler Calendar/Meet/Docs
// (commercial-meetings) e pra criar/cancelar evento com Meet
// (cs-results-meeting-calendar) — cada chamador pede só os escopos que usa.
import { importPKCS8, SignJWT } from 'npm:jose@5';

export class ErroGoogleAuth extends Error {
  constructor(msg: string, public status = 503) { super(msg); }
}

const texto = (v: unknown): string => (typeof v === 'string' ? v : v == null ? '' : String(v));

const CACHE_TOKENS = new Map<string, { token: string; expira: number }>();
let chaveSA: { email: string; chave: Awaited<ReturnType<typeof importPKCS8>> } | null = null;

async function contaDeServico(semGoogle: string) {
  if (chaveSA) return chaveSA;
  const bruto = Deno.env.get('GOOGLE_MEET_SA_KEY_JSON');
  if (!bruto) throw new ErroGoogleAuth(semGoogle, 503);
  let sa: { client_email?: string; private_key?: string };
  try { sa = JSON.parse(bruto); } catch { throw new ErroGoogleAuth(`${semGoogle} (a chave da conta de serviço está mal configurada)`, 503); }
  if (!sa.client_email || !sa.private_key) throw new ErroGoogleAuth(`${semGoogle} (a chave da conta de serviço está incompleta)`, 503);
  chaveSA = { email: sa.client_email, chave: await importPKCS8(sa.private_key, 'RS256') };
  return chaveSA;
}

/** Token da conta de serviço AGINDO COMO `usuario`, pros `escopos` pedidos. Cache de 50 min por (usuário, escopos). */
export async function tokenComoUsuario(usuario: string, escopos: string, semGoogle: string): Promise<string> {
  const chaveCache = `${usuario}::${escopos}`;
  const guardado = CACHE_TOKENS.get(chaveCache);
  if (guardado && guardado.expira > Date.now()) return guardado.token;
  const sa = await contaDeServico(semGoogle);
  const agora = Math.floor(Date.now() / 1000);
  const assertion = await new SignJWT({ scope: escopos })
    .setProtectedHeader({ alg: 'RS256', typ: 'JWT' })
    .setIssuer(sa.email)
    .setSubject(usuario)
    .setAudience('https://oauth2.googleapis.com/token')
    .setIssuedAt(agora)
    .setExpirationTime(agora + 3600)
    .sign(sa.chave);
  const r = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion }),
  });
  const tok = await r.json().catch(() => ({}));
  if (!r.ok || tok.error) {
    const erro = texto(tok.error);
    if (erro === 'unauthorized_client' || erro === 'access_denied') throw new ErroGoogleAuth(semGoogle, 503);
    if (erro === 'invalid_grant') throw new ErroGoogleAuth(`O Google recusou a conta ${usuario} (${texto(tok.error_description) || erro}). Confira se ela existe no Workspace.`, 400);
    throw new Error(`troca do token: ${texto(tok.error_description) || erro || r.status}`);
  }
  CACHE_TOKENS.set(chaveCache, { token: tok.access_token, expira: Date.now() + 50 * 60_000 });
  return tok.access_token;
}

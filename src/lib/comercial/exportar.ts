import { sanitizarNotas } from './notas';

/**
 * Exportações do Comercial: as notas do diagnóstico em Word, o nome dos
 * arquivos (com o nome do cliente, como a equipe salva) e o token do link
 * público da proposta.
 */

/** Nome de arquivo com o nome do cliente: mantém acento e espaço, tira o que o sistema de arquivos recusa. */
export function nomeDeArquivo(base: string | undefined, padrao: string): string {
  // eslint-disable-next-line no-control-regex
  const limpo = String(base || '').replace(/[\\/:*?"<>|\u0000-\u001f]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 80);
  return limpo || padrao;
}

/** "Armazém Pub - Notas da reunião.doc" */
export function arquivoDasNotas(restaurante?: string, decisor?: string): string {
  return `${nomeDeArquivo(restaurante || decisor, 'Diagnóstico')} - Notas da reunião.doc`;
}

/** "Proposta Armazém Pub" — vira o título da página e, por isso, o nome do PDF. */
export function tituloDaProposta(restaurante?: string, decisor?: string): string {
  return `Proposta ${nomeDeArquivo(restaurante || decisor, 'Sua Agência')}`;
}

const escapar = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/**
 * As notas como documento do Word (HTML com o mime do Word: abre no Word e
 * importa no Google Docs). O destaque de dor vira vermelho de verdade (estilo
 * inline — o Word não lê a classe da tela).
 */
export function htmlDasNotas(d: { restaurante?: string; decisor?: string; notas?: string; quando?: Date }): string {
  const corpo = sanitizarNotas(d.notas || '')
    .replace(/<span class="dor">/g, '<span style="color:#dc2626">')
    .replace(/<div>/g, '<p>').replace(/<\/div>/g, '</p>');
  const titulo = nomeDeArquivo(d.restaurante || d.decisor, 'Diagnóstico');
  const data = (d.quando || new Date()).toLocaleDateString('pt-BR', { day: '2-digit', month: 'long', year: 'numeric' });
  return `<!doctype html><html><head><meta charset="utf-8"><title>${escapar(titulo)} - Notas da reunião</title>
<style>body{font-family:Calibri,Arial,sans-serif;font-size:11pt;line-height:1.5;color:#1e293b}h1{font-size:18pt;margin:0 0 4pt}p.meta{color:#64748b;margin:0 0 16pt}ul{margin:4pt 0 4pt 18pt}</style>
</head><body>
<h1>${escapar(titulo)}</h1>
<p class="meta">Notas da reunião de diagnóstico${d.decisor ? ` · ${escapar(d.decisor)}` : ''} · ${data}</p>
${corpo.trim() ? corpo : '<p><i>Sem notas.</i></p>'}
</body></html>`;
}

/** Baixa um texto como arquivo (no navegador). */
export function baixarArquivo(conteudo: string, arquivo: string, mime: string) {
  const url = URL.createObjectURL(new Blob(['﻿', conteudo], { type: `${mime};charset=utf-8` }));
  const a = document.createElement('a');
  a.href = url;
  a.download = arquivo;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

// ---------- o link público da proposta ----------

/** Letras e números sem os que se confundem (0/o, 1/l/i). */
const ALFABETO_DO_CODIGO = 'abcdefghjkmnpqrstuvwxyz23456789';
export const TAMANHO_DO_CODIGO = 10;

/** "Frutos de Goiás" → "frutos-de-goias". */
export function slugDoLink(nome: string | undefined): string {
  return String(nome || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
    .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40).replace(/-+$/, '');
}

/**
 * O token do link: o nome do cliente (para a pessoa reconhecer) + um código
 * aleatório de 10 caracteres (~50 bits — é ele que protege o link, junto com
 * a validade). Ex.: "frutos-de-goias-k7m2qx9a4d".
 */
export function novoTokenDoLink(
  nome: string | undefined,
  aleatorio: (n: number) => Uint8Array = (n) => crypto.getRandomValues(new Uint8Array(n)),
): string {
  const bytes = aleatorio(TAMANHO_DO_CODIGO);
  const codigo = Array.from(bytes, (b) => ALFABETO_DO_CODIGO[b % ALFABETO_DO_CODIGO.length]).join('');
  const slug = slugDoLink(nome);
  return slug ? `${slug}-${codigo}` : codigo;
}

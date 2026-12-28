// Extrai um "cliente inferido" do título da tarefa/série quando o account_id está vazio.
// É só para exibição — não altera o dado no banco.

const NON_CLIENT_TOKENS = [
  // dias da semana
  'segunda', 'terça', 'terca', 'quarta', 'quinta', 'sexta', 'sábado', 'sabado', 'domingo',
  // periodicidade / rotina
  'diaria', 'diária', 'semanal', 'quinzenal', 'mensal', 'trimestral', 'anual',
  'otimização', 'otimizacao', 'relatório', 'relatorio',
  // áreas genéricas
  'tráfego pago', 'trafego pago', 'social media', 'video maker', 'vídeo maker',
  'design', 'designer', 'administrativo', 'comercial',
];

function norm(s: string): string {
  return s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim();
}

function looksLikeClient(part: string): boolean {
  const p = norm(part);
  if (p.length < 2) return false;
  for (const tok of NON_CLIENT_TOKENS) {
    const nt = norm(tok);
    if (p === nt) return false;
    if (p.startsWith(nt + ' ') || p.endsWith(' ' + nt)) return false;
  }
  // rejeita se for uma sequência de dias unidos por "e"/","
  if (/^(segunda|terca|quarta|quinta|sexta|sabado|domingo)([\s,e]+(segunda|terca|quarta|quinta|sexta|sabado|domingo))+$/i.test(p)) {
    return false;
  }
  return true;
}

export function inferClientFromTitle(title: string | null | undefined): string {
  if (!title) return '';
  const parts = title.split(/\s+-\s+/).map((s) => s.trim()).filter(Boolean);
  if (parts.length <= 1) return title.trim();

  // Prefere a última parte se parecer um nome de cliente
  for (let i = parts.length - 1; i >= 0; i--) {
    if (looksLikeClient(parts[i])) return parts[i];
  }
  // Nenhuma parte parece cliente — devolve o título inteiro (sem enganar)
  return title.trim();
}

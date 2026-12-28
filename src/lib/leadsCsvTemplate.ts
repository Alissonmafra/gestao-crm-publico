export const LEADS_CSV_HEADERS = [
  'nome',
  'telefone',
  'email',
  'cidade',
  'uf',
  'interesse',
  'nicho',
  'valor',
  'observacoes',
  'lead_source',
  'etapa',
] as const;

export function downloadLeadsTemplate() {
  const example = [
    'João Silva',
    '11999999999',
    'joao@email.com',
    'São Paulo',
    'SP',
    'Serviço A',
    'Varejo',
    '1500',
    'Interessado em orçamento',
    'Meta',
    'Novo Lead',
  ];
  const example2 = [
    'Maria Souza',
    '5511988887777',
    '',
    'Rio de Janeiro',
    'RJ',
    '',
    '',
    '',
    '',
    'Google',
    'Em atendimento',
  ];
  const csv = [
    LEADS_CSV_HEADERS.join(','),
    example.map(csvEscape).join(','),
    example2.map(csvEscape).join(','),
  ].join('\n');

  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = 'modelo_leads.csv';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

function csvEscape(v: string): string {
  if (v == null) return '';
  const s = String(v);
  if (/[",;\n]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
  return s;
}

export function normalizePhone(phone: string): string {
  if (!phone) return '';
  return phone.replace(/\D/g, '');
}

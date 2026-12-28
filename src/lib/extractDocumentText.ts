// Extrai texto de arquivos enviados pelo usuário (PDF, DOCX, TXT/MD) para
// alimentar a geração de Plano de Ação por IA. Tudo roda no navegador —
// nenhum arquivo é enviado para um servidor de parsing externo.

const MAX_CHARS = 60_000; // suficiente para um documento grande, evita estourar o limite de contexto da IA

function truncate(text: string): string {
  return text.length > MAX_CHARS ? text.slice(0, MAX_CHARS) + '\n\n[...conteúdo truncado...]' : text;
}

async function extractPdf(file: File): Promise<string> {
  const pdfjsLib = await import('pdfjs-dist');
  const workerUrl = (await import('pdfjs-dist/build/pdf.worker.min.mjs?url')).default;
  pdfjsLib.GlobalWorkerOptions.workerSrc = workerUrl;

  const buffer = await file.arrayBuffer();
  const pdf = await pdfjsLib.getDocument({ data: buffer }).promise;
  const pages: string[] = [];
  for (let i = 1; i <= pdf.numPages; i++) {
    const page = await pdf.getPage(i);
    const content = await page.getTextContent();
    const text = content.items.map((it: any) => ('str' in it ? it.str : '')).join(' ');
    pages.push(text);
  }
  return pages.join('\n\n');
}

async function extractDocx(file: File): Promise<string> {
  const mammoth = await import('mammoth');
  const buffer = await file.arrayBuffer();
  const result = await mammoth.extractRawText({ arrayBuffer: buffer });
  return result.value;
}

async function extractPlainText(file: File): Promise<string> {
  return file.text();
}

export async function extractDocumentText(file: File): Promise<string> {
  const name = file.name.toLowerCase();
  let text: string;
  if (name.endsWith('.pdf') || file.type === 'application/pdf') {
    text = await extractPdf(file);
  } else if (name.endsWith('.docx') || file.type === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document') {
    text = await extractDocx(file);
  } else if (name.endsWith('.txt') || name.endsWith('.md') || file.type.startsWith('text/')) {
    text = await extractPlainText(file);
  } else {
    throw new Error(`Formato não suportado: ${file.name}. Use PDF, DOCX, TXT ou MD.`);
  }
  text = text.replace(/\u0000/g, '').trim();
  if (!text) throw new Error(`Não foi possível extrair texto de ${file.name} (arquivo vazio ou digitalizado como imagem).`);
  return truncate(text);
}

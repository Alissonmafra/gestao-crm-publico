import { CREDENCIAL_ESTRATEGICA, DIRECAO_ESTRATEGICA } from './comercial'
import {
  ALAVANCAS_INFO, SERVICOS_QUADRO, ferramentasPorAlavanca,
  analiseIsolada, metricasAtuais, type FerramentaCrescimento,
  numeroBr, resultadoProjecao,
  type ProjecaoDiagnostico,
} from './diagnostico'

/**
 * O relatório da projeção para MANDAR AO CLIENTE — um HTML autocontido
 * (sem imagem externa, sem script) que serve de PDF (via impressão do
 * navegador), de arquivo .html e de .doc para abrir no Word/Google Docs.
 *
 * É material de cliente: entram só os números da projeção e as ferramentas
 * escolhidas. Nada de banda de negociação, guia do vendedor ou notas da
 * reunião — isso é interno e nunca sai daqui.
 */

/** Laranja da Sua Agência (o relatório é material de cliente). */
const LARANJA = '#F58634'
const CORES: Record<string, { forte: string; suave: string }> = {
  ticket: { forte: LARANJA, suave: '#FFF1E6' },
  clientes: { forte: '#10B981', suave: '#DCFCE7' },
  recorrencia: { forte: '#0EA5E9', suave: '#DBEAFE' },
}

export interface DadosRelatorio {
  restaurante: string
  decisor?: string
  projecao: ProjecaoDiagnostico
  /** ISO da geração — passado de fora para a função ficar pura. */
  geradoEm: string
}

function escapar(s: string): string {
  return String(s ?? '')
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;')
}

/** Contagem de gente/pedido é número inteiro no material do cliente. */
function inteiro(v: number): string {
  return Math.round(v).toLocaleString('pt-BR')
}

function moeda(v: number): string {
  return new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(v)
}

/** Nome de arquivo seguro (sem acento problemático nem barra). */
export function nomeArquivo(base: string, extensao: string): string {
  const limpo = String(base || 'projecao').normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-zA-Z0-9\s-]/g, '')
    .trim().replace(/\s+/g, '-').slice(0, 48) || 'projecao'
  return `Projecao-${limpo}.${extensao}`
}

/** O HTML completo do relatório. Puro: mesma entrada, mesma saída. */
export function htmlRelatorioProjecao(dados: DadosRelatorio): string {
  const { projecao } = dados
  const atuais = metricasAtuais(projecao.entradas)
  const resultado = resultadoProjecao(projecao.entradas, projecao.alavancas)
  const isolada = analiseIsolada(projecao.entradas)
  const e = projecao.entradas
  const data = new Date(dados.geradoEm).toLocaleDateString('pt-BR', {
    day: '2-digit', month: 'long', year: 'numeric',
  })

  const stat = (rotulo: string, valor: string) =>
    `<div class="stat"><div class="rot">${escapar(rotulo)}</div><div class="val">${escapar(valor)}</div></div>`

  const secaoAtual = `
    <section>
      <h2>Cenário atual</h2>
      <div class="grid">
        ${e.faturamentoAtual != null ? stat('Faturamento atual', moeda(e.faturamentoAtual)) : ''}
        ${e.faturamentoMeta != null ? stat('Faturamento objetivo', moeda(e.faturamentoMeta)) : ''}
        ${e.ticketMedio != null ? stat('Ticket médio', moeda(e.ticketMedio)) : ''}
        ${e.recorrencia != null ? stat('Recorrência por mês', `${numeroBr(e.recorrencia)}x`) : ''}
        ${atuais ? stat('Pedidos por mês', inteiro(atuais.pedidosMes)) : ''}
        ${atuais ? stat('Clientes únicos por mês', inteiro(atuais.clientesUnicosMes)) : ''}
      </div>
    </section>`

  const secaoAlavancas = `
    <section>
      <h2>As três alavancas do crescimento</h2>
      <p class="intro">Todo restaurante cresce de três formas: vendendo melhor, vendendo mais e vendendo mais vezes.</p>
      <div class="alavancas">
        ${ALAVANCAS_INFO.map((info) => `
          <div class="alavanca" style="background:${CORES[info.id].suave}">
            <div class="rot">${escapar(info.rotulo)}</div>
            <div class="pct" style="color:${CORES[info.id].forte}">+${Math.round(projecao.alavancas[info.id])}%</div>
            <div class="sub">${escapar(info.subtitulo)}</div>
          </div>`).join('')}
      </div>
    </section>`

  const secaoResultado = resultado ? `
    <section>
      <h2>Resultado projetado</h2>
      <div class="grid">
        ${stat('Ticket projetado', moeda(Math.round(resultado.ticketProjetado * 100) / 100))}
        ${stat('Clientes projetados', inteiro(resultado.clientesProjetados))}
        ${stat('Recorrência projetada', `${numeroBr(resultado.recorrenciaProjetada)}x`)}
        ${stat('Pedidos projetados', inteiro(resultado.pedidosProjetados))}
      </div>
      <div class="destaque">
        <div class="rot">Faturamento projetado</div>
        <div class="numero">${escapar(moeda(Math.round(resultado.faturamentoProjetado)))}</div>
      </div>
      ${resultado.gap != null ? `
        <div class="meta" style="background:${resultado.metaAtingida ? '#DCFCE7' : '#FEF2F2'}">
          <div class="meta-t" style="color:${resultado.metaAtingida ? '#15803D' : '#DC2626'}">
            ${resultado.metaAtingida ? 'Meta alcançada' : 'Caminho até a meta'}
          </div>
          <div class="meta-s">${resultado.metaAtingida
            ? `A projeção supera o objetivo em ${escapar(moeda(Math.abs(resultado.gap)))}.`
            : `Faltam ${escapar(moeda(Math.abs(resultado.gap)))} por mês para o objetivo.`}</div>
        </div>` : ''}
    </section>` : ''

  const secaoIsolada = isolada && isolada.sozinha > 0 ? `
    <section>
      <h2>Por que trabalhar as três juntas</h2>
      <div class="comparativo">
        <div class="col">
          <div class="rot">Uma alavanca sozinha</div>
          <div class="pct" style="color:#DC2626">+${numeroBr(isolada.sozinha)}%</div>
          <div class="sub">Esforço concentrado em uma frente só</div>
        </div>
        <div class="col destaque-col">
          <div class="rot">As três juntas</div>
          <div class="pct" style="color:${LARANJA}">+${numeroBr(isolada.juntas)}%</div>
          <div class="sub">Cada uma precisa crescer bem menos</div>
        </div>
      </div>
    </section>` : ''

  // O relatório é o que o CLIENTE leva. Ele lista só o que foi marcado, então
  // já respeita a linha por consequência — mas separa quem executa o quê, na
  // mesma leitura da tela: a Sua Agência executa, e dirige o que fica com a casa.
  const itemHtml = (f: FerramentaCrescimento, cor: { forte: string }) => {
    const nota = projecao.ferramentas?.[f.id]?.nota?.trim()
    return `<li>
      <div class="li-t">
        <strong>${escapar(f.rotulo)}</strong>
        <span class="impacto" style="color:${cor.forte}">+${f.impactoMin}% a +${f.impactoMax}%</span>
      </div>
      <p class="desc">${escapar(f.descricao)}</p>
      ${nota ? `<p class="nota">${escapar(nota)}</p>` : ''}
    </li>`
  }

  const blocosFerramentas = ALAVANCAS_INFO.map((info) => {
    const marcadas = ferramentasPorAlavanca(info.id).filter((f) => projecao.ferramentas?.[f.id]?.marcada)
    if (!marcadas.length) return ''
    const cor = CORES[info.id]
    // Mesma leitura da tela: o que a Sua Agência executa e o que a casa executa sob
    // direção da Sua Agência. O cliente leva por escrito quem faz o quê.
    const daAgencia = marcadas.filter((f) => !SERVICOS_QUADRO.includes(f.servicoId))
    const daCasa = marcadas.filter((f) => SERVICOS_QUADRO.includes(f.servicoId))
    return `
      <div class="bloco" style="border-top:4px solid ${cor.forte}">
        <h3>${escapar(info.rotulo)}</h3>
        ${daAgencia.length ? `<p class="grupo">A Sua Agência executa</p><ul>${daAgencia.map((f) => itemHtml(f, cor)).join('')}</ul>` : ''}
        ${daCasa.length ? `<p class="grupo">O restaurante executa · dirigido pela Sua Agência</p><ul>${daCasa.map((f) => itemHtml(f, cor)).join('')}</ul>` : ''}
      </div>`
  }).join('')

  // O que sustenta o plano — vai ANTES das frentes de execução de propósito:
  // o cliente lê primeiro a capacidade de decidir, depois o que será feito.
  const secaoDirecao = `
    <section class="direcao">
      <h2>Direção Estratégica</h2>
      <p class="intro">Presente em todas as linhas. Não é uma frente de execução: é o que
      decide quais alavancas puxar, em que ordem, e o que muda na operação.</p>
      <div class="grid-direcao">
        ${DIRECAO_ESTRATEGICA.map((g) => `
          <div>
            <p class="grupo-dir">${escapar(g.titulo)}</p>
            <ul class="lista-dir">${g.itens.map((i) => `<li>${escapar(i)}</li>`).join('')}</ul>
          </div>`).join('')}
      </div>
      <p class="credencial">${CREDENCIAL_ESTRATEGICA.map(escapar).join(' · ')}</p>
    </section>`

  const secaoFerramentas = blocosFerramentas ? `
    <section>
      <h2>O plano de ação</h2>
      <p class="intro">As frentes selecionadas para chegar lá, com o impacto esperado de cada uma.</p>
      ${blocosFerramentas}
      <p class="rodape-nota">A Sua Agência executa as frentes de serviço e dirige, tática e
      estrategicamente, as ações que ficam com o restaurante.</p>
    </section>` : ''

  return `<!DOCTYPE html>
<html lang="pt-BR"><head><meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>Projeção de Crescimento — ${escapar(dados.restaurante)}</title>
<style>
  *{box-sizing:border-box;margin:0;padding:0}
  body{font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',system-ui,Arial,sans-serif;background:#F8FAFC;color:#0F172A;line-height:1.55;padding:24px}
  .folha{max-width:900px;margin:0 auto;background:#fff;border-radius:20px;overflow:hidden;box-shadow:0 10px 40px rgba(15,23,42,.08)}
  .capa{background:${LARANJA};color:#fff;padding:44px 40px;text-align:center}
  .capa .marca{font-size:12px;letter-spacing:3px;text-transform:uppercase;opacity:.85;font-weight:700}
  .capa h1{font-size:30px;font-weight:800;margin:10px 0 6px}
  .capa .data{font-size:13px;opacity:.85}
  .capa .cliente{display:inline-block;margin-top:18px;padding:10px 22px;background:rgba(255,255,255,.18);border-radius:999px;font-weight:700}
  section{padding:30px 40px;border-bottom:1px solid #F1F5F9}
  h2{font-size:19px;font-weight:800;color:${LARANJA};margin-bottom:16px;display:flex;align-items:center;gap:10px}
  h2::before{content:'';width:4px;height:19px;background:${LARANJA};border-radius:2px}
  .intro{font-size:13px;color:#64748B;margin:-8px 0 16px}
  .grid{display:grid;gap:12px;grid-template-columns:repeat(auto-fit,minmax(190px,1fr))}
  .stat{background:#F8FAFC;padding:14px 16px;border-radius:12px}
  .stat .rot,.alavanca .rot,.col .rot,.destaque .rot{font-size:11px;color:#64748B;text-transform:uppercase;letter-spacing:.6px;font-weight:700}
  .stat .val{font-size:19px;font-weight:800;margin-top:2px}
  .alavancas,.comparativo{display:grid;gap:12px;grid-template-columns:repeat(3,1fr)}
  .comparativo{grid-template-columns:repeat(2,1fr)}
  .alavanca,.col{padding:20px;border-radius:14px;text-align:center;background:#F8FAFC}
  .destaque-col{background:${CORES.ticket.suave}}
  .alavanca .pct,.col .pct{font-size:30px;font-weight:800;margin:6px 0 2px}
  .alavanca .sub,.col .sub{font-size:12px;color:#64748B}
  .destaque{margin-top:14px;padding:26px;border-radius:16px;text-align:center;background:${CORES.ticket.suave};border:2px solid ${LARANJA}}
  .destaque .numero{font-size:38px;font-weight:800;color:${LARANJA};margin-top:6px}
  .meta{margin-top:12px;padding:18px;border-radius:12px;text-align:center}
  .meta-t{font-size:16px;font-weight:800}
  .meta-s{font-size:13px;color:#475569;margin-top:2px}
  .bloco{background:#fff;border:1px solid #F1F5F9;border-radius:14px;padding:18px 20px;margin-bottom:14px}
  .direcao{background:#FFF7F0;border:1px solid #FFD3B0;border-radius:16px;padding:20px 22px}
    .grid-direcao{display:grid;grid-template-columns:repeat(3,1fr);gap:18px;margin-top:14px}
    .grupo-dir{font-size:9px;text-transform:uppercase;letter-spacing:.12em;font-weight:800;color:#F58634;margin-bottom:6px}
    .lista-dir{list-style:none;padding:0;margin:0}
    .lista-dir li{font-size:11px;color:#475569;line-height:1.5;padding-left:10px;position:relative;margin-bottom:3px}
    .lista-dir li:before{content:'';position:absolute;left:0;top:6px;width:3px;height:3px;border-radius:50%;background:#FFB27A}
    .credencial{font-size:11px;font-weight:700;color:#C2410C;margin-top:14px}
    .grupo{font-size:9px;text-transform:uppercase;letter-spacing:.12em;font-weight:800;color:#94a3b8;margin:10px 0 4px}
    .rodape-nota{font-size:10px;color:#94a3b8;line-height:1.6;margin-top:14px}
    .bloco h3{font-size:15px;font-weight:800;margin-bottom:10px}
  .bloco ul{list-style:none}
  .bloco li{padding:10px 0;border-bottom:1px dashed #F1F5F9}
  .bloco li:last-child{border-bottom:none}
  .li-t{display:flex;justify-content:space-between;align-items:baseline;gap:12px;flex-wrap:wrap}
  .impacto{font-size:12px;font-weight:800;white-space:nowrap}
  .desc{font-size:13px;color:#64748B;margin-top:2px}
  .nota{margin-top:6px;font-size:13px;background:#FFFBEB;color:#92400E;padding:8px 10px;border-radius:8px}
  .rodape{padding:22px 40px;text-align:center;color:#94A3B8;font-size:12px;background:#F8FAFC}
  @media (max-width:640px){
    body{padding:0}.folha{border-radius:0}section{padding:24px}
    .alavancas,.comparativo{grid-template-columns:1fr}.destaque .numero{font-size:30px}
  }
  @media print{
    body{background:#fff;padding:0}
    .folha{box-shadow:none;max-width:none;border-radius:0}
    section{break-inside:avoid;page-break-inside:avoid}
    .bloco,.destaque,.meta{break-inside:avoid;page-break-inside:avoid}
    @page{margin:14mm}
  }
</style></head>
<body><div class="folha">
  <div class="capa">
    <div class="marca">Sua Agência</div>
    <h1>Projeção de Crescimento</h1>
    <div class="data">${escapar(data)}</div>
    <div class="cliente">${escapar(dados.restaurante || 'Restaurante')}</div>
  </div>
  ${secaoAtual}
  ${secaoAlavancas}
  ${secaoResultado}
  ${secaoIsolada}
  ${secaoDirecao}
  ${secaoFerramentas}
  <div class="rodape">
    Projeção preparada pela Sua Agência${dados.decisor ? ` para ${escapar(dados.decisor)}` : ''} ·
    estimativa baseada nos números informados pelo restaurante
  </div>
</div></body></html>`
}

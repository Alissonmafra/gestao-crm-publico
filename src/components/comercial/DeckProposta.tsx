import { useMemo } from "react"
import {
  alavancasEfetivas,
  bonusDaLinha,
  brl,
  financeiro,
  itensDaLinha,
  pilaresProposta,
  planosDaOferta,
  SERVICOS_SEED,
  type Financeiro,
  type LinhaServico,
  type Servico,
} from "@/lib/comercial/comercial"

/**
 * O deck da proposta comercial — porte fiel do artefato HTML que o comercial
 * usava via Claude, agora dentro da Gestão e alimentado pelo catálogo de
 * serviços. Tema escuro próprio (é a peça que o cliente vê), independente do
 * visual claro do sistema.
 *
 * IMPORTANTE: bandas de negociação (alvo/piso) NUNCA entram aqui.
 */

/** Logo em versão clara — o wordmark original é preto e sumiria no fundo. */
const LOGO_CLARO = '/comercial/logo-agencia-branco.png'
const LOGO_ESCURO = '/comercial/logo-agencia.png'
const ICONE = '/comercial/icone-agencia.png'

export interface DadosDeck {
  linha: LinhaServico
  on: Record<string, boolean>
  meses: number
  decisor?: string
  restaurante?: string
  nivel?: string
  observacoes?: string
  exibirBoleto?: boolean
  /**
   * Qual número é o herói do slide de investimento: o valor total ou a
   * parcela no cartão. O à vista nunca é o herói — puxava a conversa para
   * o preço com desconto e o cliente queria o desconto parcelado.
   */
  destaquePreco?: DestaquePreco
  /** Mostra a condição à vista no PIX (secundária). Sem o campo = proposta antiga, que sempre mostrava. */
  exibirPix?: boolean
  /** Catálogo de serviços (bullets e âncoras). Sem isso, usa o seed. */
  catalogo?: Servico[]
}

export type DestaquePreco = 'total' | 'parcelado'

/** Como o preço aparece, com o padrão de propostas antigas (que tinham o PIX à mostra). */
export function opcoesDePreco(d: Pick<DadosDeck, 'destaquePreco' | 'exibirPix' | 'exibirBoleto'>) {
  return {
    destaque: (d.destaquePreco === 'parcelado' ? 'parcelado' : 'total') as DestaquePreco,
    pix: d.exibirPix ?? true,
    boleto: !!d.exibirBoleto,
  }
}

/** O que vem com o contrato e fica fora do investimento — vai para a página de condições. */
export function condicoesDaProposta(L: LinhaServico, fin: { meses: number }, on?: Record<string, boolean>): string[] {
  const efetivo = on ? alavancasEfetivas(L, on) : {}
  return [
    `Contrato de ${L.projeto ? (L.duracaoTexto?.toLowerCase() || 'projeto') : `${fin.meses} meses`}.`,
    ...(L.verbaMinima > 0 ? [`Verba de mídia a partir de ${brl(L.verbaMinima)}/mês, paga diretamente às plataformas (Meta, Google) — não entra no investimento.`] : []),
    ...(itensDaLinha(L).some((i) => i.servicoId === 'crm') ? ['Disparos de WhatsApp: R$ 0,30 por envio, cobrados conforme o uso.'] : []),
    ...itensDaLinha(L).filter((i) => i.condicaoExtra && efetivo[i.id]).map((i) => i.condicaoExtra as string),
    'Proposta válida por 7 dias.',
  ]
}

/** "R$ 9.500/mês × 6 meses + R$ 1.500 pontual" — a conta por trás do total separado. */
export function contaDaAncoragem(fin: Pick<Financeiro, 'ancoragemPorMes' | 'ancoragemPontual' | 'meses'>): string {
  return `${brl(fin.ancoragemPorMes || 0)}/mês × ${fin.meses} meses${fin.ancoragemPontual ? ` + ${brl(fin.ancoragemPontual)} pontual` : ''}`
}

export function slidesDaProposta(d: DadosDeck): React.ReactNode[] {
  const catalogo = d.catalogo?.length ? d.catalogo : SERVICOS_SEED
  const fin = financeiro(d.linha, d.on, d.meses, catalogo)
  const pilares = pilaresProposta(d.linha, d.on, catalogo)
  const L = d.linha
  const rotuloTempo = L.projeto ? `TEMPO DO PROJETO → ${L.duracaoTexto}` : `TEMPO DO PROJETO → ${fin.meses} MESES`

  const html = (s: string) => <span dangerouslySetInnerHTML={{ __html: s }} />
  const slides: React.ReactNode[] = []

  // capa
  slides.push(
    <Slide key="capa" centro>
      <img src={LOGO_CLARO} alt="Sua Agência" className="h-11 w-auto mb-auto self-start" />
      <Eyebrow>Proposta comercial</Eyebrow>
      <h1 className="tit">Linha <em className="not-italic text-[#FFB27A]">{L.nome}</em></h1>
      <p className="sub">{L.promessa}</p>
      <div className="text-sm text-[#9A98AE] mt-6 leading-relaxed">
        {d.decisor && <><b className="text-white font-bold">{d.decisor}</b><br /></>}
        {d.restaurante && <>{d.restaurante}<br /></>}
        {d.nivel && <>Diagnóstico: <b className="text-white font-bold">{d.nivel}</b><br /></>}
        {new Date().toLocaleDateString('pt-BR', { day: '2-digit', month: 'long', year: 'numeric' })}
      </div>
    </Slide>
  )

  // oferta conjunta: os planos aparecem depois da metodologia e dos bônus
  const planos = planosDaOferta(L, d.on, catalogo)

  // visão geral
  slides.push(
    <Slide key="visao">
      <h1 className="tit text-center">Implementação do Método<br />Umami na <em className="not-italic text-[#FFB27A]">prática</em></h1>
      <FaixaTempo>{rotuloTempo}</FaixaTempo>
      <div className="grid grid-cols-1 md:grid-cols-4 gap-3.5 mt-2">
        {pilares.map((p) => (
          <div key={p.titulo} className="bg-white/[.035] border border-[#FFB27A]/20 rounded-2xl p-5">
            <h3 className="font-bold text-sm mb-3 text-white">{p.titulo}</h3>
            <ul className="space-y-2">
              {p.itens.slice(0, 6).map((x, i) => (
                <li key={i} className="text-xs leading-snug text-[#CFCCE4] pl-3 relative before:content-[''] before:absolute before:left-0 before:top-1.5 before:w-[5px] before:h-[5px] before:rounded-full before:bg-[#FFB27A]">
                  {html(x)}
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
    </Slide>
  )

  // detalhe dos pilares
  const nomes = [
    <>Onboarding &<br /><em className="not-italic text-[#FFB27A]">Direção Estratégica</em></>,
    <>Implementação &<br /><em className="not-italic text-[#FFB27A]">Execução Especializada</em></>,
    <>Mensuração, <em className="not-italic text-[#FFB27A]">Retenção</em><br />e Otimização</>,
    <>Acompanhamento<br /><em className="not-italic text-[#FFB27A]">Estratégico Contínuo</em></>,
  ]
  pilares.forEach((p, i) => {
    slides.push(
      <Slide key={`pilar-${i}`}>
        <Eyebrow>Entregáveis</Eyebrow>
        <h1 className="tit">{nomes[i]}</h1>
        <ul className="mt-4 space-y-3">
          {p.itens.map((x, j) => (
            <li key={j} className="relative pl-7 text-[15px] leading-normal text-[#E8E6F5] before:content-[''] before:absolute before:left-0 before:top-[7px] before:w-[13px] before:h-[13px] before:rounded-full before:bg-[#F58634] before:shadow-[0_0_0_3px_rgba(245,134,52,.2)]">
              {html(x)}
            </li>
          ))}
        </ul>
      </Slide>
    )
  })

  // consultoria mensal
  slides.push(
    <Slide key="consultoria">
      <h1 className="tit text-center">Consultoria <em className="not-italic text-[#FFB27A]">Mensal</em></h1>
      <p className="sub text-center mx-auto mb-7"><b className="text-white">O ouro está aqui.</b></p>
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {[
          { t: 'Gestão', destaque: false, ps: ['Acompanhamento dos entregáveis do time de marketing gastronômico e reservas/atendimento.', 'Revisão de faturamento, ocupação do salão e margem do delivery, com projeção dos próximos movimentos.'] },
          { t: 'Estratégia', destaque: true, ps: ['Nossos especialistas definem planos de ação por salão e delivery, com calendário de ofertas sazonais e metas.', 'Priorizamos as melhorias e aplicamos boas práticas do seu segmento, sempre orientadas a dados reais.'] },
          { t: 'Funil de Vendas', destaque: false, ps: ['Análise e otimização dos funis de aquisição e recorrência.', 'Buscamos continuamente oportunidades para elevar a taxa de conversão e proteger a margem.'] },
        ].map((c) => (
          <div key={c.t} className={c.destaque
            ? "rounded-2xl p-6 bg-gradient-to-br from-[#F58634]/50 to-[#F58634]/15 border border-[#F58634]"
            : "rounded-2xl p-6 bg-white/[.035] border border-[#FFB27A]/20"}>
            <h3 className="font-bold text-xl mb-3.5 pb-3 border-b border-[#FFB27A]/20">{c.t}</h3>
            {c.ps.map((p, i) => (
              <p key={i} className="text-[13px] leading-relaxed text-[#DCDAEE] mb-3 pl-5 relative before:content-['✓'] before:absolute before:left-0 before:top-0 before:text-[#FFB27A] before:font-bold">{p}</p>
            ))}
          </div>
        ))}
      </div>
    </Slide>
  )

  // cronograma
  const marcos: [string, string, number, number][] = L.projeto
    ? [['Mise en place', '(Arrumar a Casa)', 0, 45], ['Prova de Sabor', '(Validação)', 25, 75], ['Temperar & Apurar', '(Otimizações)', 55, 100], ['Atração & Fidelização', '', 0, 100]]
    : [['Mise en place', '(Arrumar a Casa)', 0, 18], ['Prova de Sabor', '(Validação)', 0, 55], ['Temperar & Apurar', '(Otimizações)', 38, 80], ['Casa cheia', '(Escala)', 58, 100], ['Atração & Fidelização', '', 0, 100]]
  const colunas = L.projeto
    ? ['Semana 1', 'Semana 3', 'Semana 5', 'Semana 6']
    : fin.meses >= 12
      ? ['Mês 1', 'Mês 2', 'Mês 3', 'Mês 6', 'Mês 12']
      : [...new Set([1, 2, 3, 4, fin.meses].filter((n) => n <= fin.meses))].map((n) => `Mês ${n}`)
  slides.push(
    <Slide key="cronograma">
      <h1 className="tit text-center">Cronograma</h1>
      <div className="mt-4">
        <div className="grid gap-2 mb-3.5" style={{ gridTemplateColumns: `200px repeat(${colunas.length}, 1fr)` }}>
          <span />
          {colunas.map((c) => <span key={c} className="text-xs font-bold text-center text-[#FFD3B0]">{c}</span>)}
        </div>
        {marcos.map(([a, b, ini, fim]) => (
          <div key={a} className="grid grid-cols-[200px_1fr] gap-3.5 items-center mb-3.5">
            <div className="text-[13px] leading-snug">
              <b className="block font-bold text-white">{a}</b>
              {b && <span className="text-[#FFB27A] text-xs">{b}</span>}
            </div>
            <div className="h-[26px] bg-white/5 rounded-lg relative overflow-hidden">
              <div className="absolute top-0 bottom-0 rounded-lg bg-gradient-to-r from-[#FFB27A] to-[#FFF4EC]"
                style={{ left: `${ini}%`, width: `${fim - ini}%` }} />
            </div>
          </div>
        ))}
      </div>
    </Slide>
  )

  // bônus
  slides.push(
    <Slide key="bonus">
      <h1 className="tit text-center">Bônus <em className="not-italic text-[#FFB27A]">inclusos</em></h1>
      <p className="sub text-center mx-auto mb-6">Tudo o que vem junto com a linha {L.nome} e não entra na conta do investimento.</p>
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        {bonusDaLinha(L).map((b) => (
          <div key={b.t} className="bg-white/[.035] border border-[#FFB27A]/20 rounded-xl p-4 text-center text-[12.5px] leading-snug text-[#DCDAEE]">
            <b className="block text-white text-[13px] mb-1">{b.t}</b>{b.d}
          </div>
        ))}
      </div>
    </Slide>
  )

  // oferta conjunta: cada plano sozinho, depois os dois lado a lado
  if (planos.length >= 2) {
    planos.forEach((p, i) => {
      slides.push(
        <Slide key={`plano-${p.id}`}>
          <Eyebrow>{`Plano ${i + 1} de ${planos.length}`}</Eyebrow>
          <h1 className="tit"><em className="not-italic text-[#FFB27A]">{p.nome}</em></h1>
          <p className="sub">{p.promessa}</p>
          <div className="grid grid-cols-1 md:grid-cols-[1fr_260px] gap-5 items-start mt-1">
            <ul className="space-y-3">
              {p.entregas.map((x, j) => (
                <li key={j} className="relative pl-7 text-[15px] leading-normal text-[#E8E6F5] before:content-[''] before:absolute before:left-0 before:top-[7px] before:w-[13px] before:h-[13px] before:rounded-full before:bg-[#F58634] before:shadow-[0_0_0_3px_rgba(245,134,52,.2)]">
                  {html(x)}
                </li>
              ))}
            </ul>
            <div className="rounded-2xl p-6 text-center bg-white/[.035] border border-[#FFB27A]/20">
              <small className="block text-[11px] tracking-[.16em] uppercase font-bold text-[#FFD3B0] mb-2">Contratado sozinho</small>
              <strong className="font-extrabold text-4xl tracking-tighter">{brl(p.preco)}</strong>
              <small className="block text-[12px] text-[#9A98AE] mt-2">{L.duracaoTexto ? `projeto de ${L.duracaoTexto.toLowerCase()}` : 'por mês'}</small>
            </div>
          </div>
        </Slide>
      )
    })

    // tabela: cada serviço, em qual plano ele está, e o conjunto com tudo
    const linhas = new Map<string, string>()
    planos.forEach((p) => p.servicos.forEach((s) => { if (!linhas.has(s.servicoId)) linhas.set(s.servicoId, s.rotulo) }))
    const separado = planos.reduce((s, p) => s + p.preco, 0)
    const colunas = `minmax(160px,1.6fr) repeat(${planos.length + 1}, minmax(0,1fr))`
    slides.push(
      <Slide key="lado-a-lado">
        <h1 className="tit text-center">Lado a <em className="not-italic text-[#FFB27A]">lado</em></h1>
        <p className="sub text-center mx-auto mb-5">O que entra em cada plano — e o que você leva juntando os dois.</p>
        <div className="rounded-2xl overflow-hidden border border-[#FFB27A]/20 text-[13px]">
          <div className="grid bg-white/[.05] font-bold text-white" style={{ gridTemplateColumns: colunas }}>
            <span className="px-4 py-3" />
            {planos.map((p) => <span key={p.id} className="px-3 py-3 text-center">{p.nome}</span>)}
            <span className="px-3 py-3 text-center bg-[#F58634]/40">{L.nome}</span>
          </div>
          {[...linhas.entries()].map(([id, rotulo]) => (
            <div key={id} className="grid border-t border-white/5" style={{ gridTemplateColumns: colunas }}>
              <span className="px-4 py-2.5 text-[#DCDAEE]">{rotulo}</span>
              {planos.map((p) => (
                <span key={p.id} className="px-3 py-2.5 text-center">
                  {p.servicos.some((s) => s.servicoId === id) ? <b className="text-[#FFB27A]">✓</b> : <span className="text-white/20">—</span>}
                </span>
              ))}
              <span className="px-3 py-2.5 text-center bg-[#F58634]/15"><b className="text-white">✓</b></span>
            </div>
          ))}
          <div className="grid border-t border-[#FFB27A]/30 font-bold" style={{ gridTemplateColumns: colunas }}>
            <span className="px-4 py-3.5 text-white">Investimento</span>
            {planos.map((p) => <span key={p.id} className="px-3 py-3.5 text-center text-[15px]">{brl(p.preco)}</span>)}
            <span className="px-3 py-3.5 text-center text-[17px] bg-[#F58634]/40 text-white">{brl(fin.tcv)}</span>
          </div>
        </div>
        {separado > fin.tcv && (
          <p className="text-center text-[15px] text-[#FFD3B0] mt-5">
            Separados, os {planos.length} planos somam <s>{brl(separado)}</s>. Juntos, <b className="text-white">{brl(fin.tcv)}</b> — <b className="text-white">{brl(separado - fin.tcv)} a menos</b>, com uma estratégia só para tudo.
          </p>
        )}
      </Slide>
    )
  }

  // ancoragem
  if (fin.ancoragem.length) {
    const meio = Math.ceil(fin.ancoragem.length / 2)
    const Coluna = ({ itens }: { itens: typeof fin.ancoragem }) => (
      <div className="rounded-2xl px-5 py-2 bg-gradient-to-b from-[#F58634]/40 to-[#F58634]/10 border border-[#FFB27A]/20">
        {itens.map((i, k) => (
          <div key={`${i.rotulo}-${k}`} className="py-3.5 text-center border-b border-white/10 last:border-0">
            <small className="block text-xs text-[#D6D3EC] leading-snug mb-1">{i.rotulo}{i.prefixo ? <><br />{i.prefixo}</> : null}</small>
            <strong className="font-bold text-2xl tracking-tight">{brl(i.mensal ?? i.valor)}{i.mensal != null ? <span className="text-sm font-semibold text-[#FFD3B0]">/mês</span> : fin.ancoragemPorMes != null ? <span className="text-sm font-semibold text-[#FFD3B0]"> pontual</span> : null}</strong>
          </div>
        ))}
      </div>
    )
    slides.push(
      <Slide key="ancoragem">
        <h1 className="tit text-center">O que isso custaria <em className="not-italic text-[#FFB27A]">separadamente</em></h1>
        <p className="sub text-center mx-auto mb-5">Cada frente contratada de forma isolada, {L.projeto ? 'no período do projeto' : `ao longo dos ${fin.meses} meses`}.</p>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-start">
          <Coluna itens={fin.ancoragem.slice(0, meio)} />
          <div>
            <Coluna itens={fin.ancoragem.slice(meio)} />
            <div className="rounded-2xl p-6 text-center mt-4 bg-gradient-to-br from-white to-[#FFD3B0] text-[#1F130B]">
              <small className="block text-[13px] font-bold mb-1.5">Valor total separado</small>
              <strong className="font-extrabold text-4xl tracking-tighter text-[#C2410C]">{brl(fin.totalAncoragem)}</strong>
              {!!fin.ancoragemPorMes && (
                <small className="block text-[13px] font-semibold text-[#6B4A36] mt-1.5">{contaDaAncoragem(fin)}</small>
              )}
            </div>
          </div>
        </div>
      </Slide>
    )
  }

  // investimento — UM número em destaque (total ou parcela); PIX e boleto,
  // quando ligados, entram menores, como condições alternativas
  const preco = opcoesDePreco(d)
  const parcelado = preco.destaque === 'parcelado'
  const boleto = preco.boleto && !L.projeto
  const alternativas = [
    preco.pix && fin.pixVale && { t: 'À vista no PIX', v: brl(fin.avista), s: `${fin.descontoPix}% de desconto sobre ${fin.desconto > 0 ? 'a tabela' : 'o total'}` },
    boleto && { t: 'Parcelado no boleto', v: `${fin.meses}x de ${brl(fin.precoMes)}`, s: `total de ${brl(fin.tcv)}` },
  ].filter(Boolean) as { t: string; v: string; s: string }[]
  slides.push(
    <Slide key="investimento" centro>
      <h1 className="tit text-center">Investimento — <em className="not-italic text-[#FFB27A]">{L.nome}</em></h1>
      <div className="w-full max-w-xl mx-auto mt-4 rounded-3xl px-8 py-9 text-center bg-gradient-to-br from-white to-[#FFD3B0] text-[#1F130B] shadow-[0_20px_60px_-20px_rgba(245,134,52,.55)]">
        <h4 className="text-[11px] tracking-[.18em] uppercase mb-3 text-[#6B4A36] font-bold">
          {parcelado ? 'No cartão, sem juros' : 'Investimento total'}
        </h4>
        {!!fin.precoSeparado && fin.precoSeparado > fin.tabela && (
          <p className="text-[14px] text-[#6B4A36] mb-2">{planos.length >= 2 ? planos.map((p) => p.nome).join(' + ') : 'Os dois planos'} separados: <s>{brl(fin.precoSeparado)}</s></p>
        )}
        {fin.desconto > 0 && (
          <p className="text-[14px] text-[#6B4A36] mb-2">
            De <s>{brl(fin.tabela)}</s> · <b className="text-[#C2410C]">{fin.precoCombinado ? 'condição especial' : `${fin.descontoPct.toLocaleString('pt-BR')}% de desconto`}</b>
          </p>
        )}
        <div className="font-extrabold text-5xl md:text-6xl tracking-tighter text-[#C2410C] leading-none">
          {parcelado ? `${fin.parcelas}x de ${brl(fin.valorParcela)}` : brl(fin.tcv)}
        </div>
        <div className="text-[14px] text-[#6B4A36] mt-4 font-semibold">
          {parcelado ? `total de ${brl(fin.tcv)}` : `em até ${fin.parcelas}x sem juros no cartão`}
        </div>
      </div>
      {!!alternativas.length && (
        <div className={`grid gap-3 w-full max-w-xl mx-auto mt-3 ${alternativas.length > 1 ? 'sm:grid-cols-2' : ''}`}>
          {alternativas.map((a) => (
            <div key={a.t} className="rounded-2xl px-5 py-3.5 text-center bg-white/[.035] border border-[#FFB27A]/20">
              <h4 className="text-[10px] tracking-[.16em] uppercase mb-1 text-[#FFD3B0] font-bold">{a.t}</h4>
              <div className="font-bold text-lg tracking-tight">{a.v}</div>
              <div className="text-[11.5px] text-[#9A98AE] mt-0.5">{a.s}</div>
            </div>
          ))}
        </div>
      )}
      {!!fin.resumoServicos.length && (
        <p className="text-center text-[15px] text-[#FFD3B0] max-w-2xl mx-auto mt-7">
          <b className="block text-white text-[17px] mb-1.5">
            {L.projeto ? `${L.duracaoTexto?.toLowerCase()} de projeto` : `${fin.meses} meses de projeto`}
          </b>
          {[...new Set(fin.resumoServicos)].join(' · ')} em uma operação completa.
        </p>
      )}
    </Slide>
  )

  // condições e observações — o que vem com o contrato e não entra no
  // investimento fica aqui, para não poluir o slide do preço
  slides.push(
    <Slide key="condicoes">
      <Eyebrow>Antes de fechar</Eyebrow>
      <h1 className="tit">Condições e <em className="not-italic text-[#FFB27A]">observações</em></h1>
      <ul className="mt-4 space-y-3">
        {condicoesDaProposta(L, fin, d.on).map((c) => (
          <li key={c} className="relative pl-7 text-[15px] leading-normal text-[#E8E6F5] before:content-['✓'] before:absolute before:left-0 before:top-0 before:text-[#FFB27A] before:font-bold">
            {c}
          </li>
        ))}
      </ul>
      {d.observacoes?.trim() && (
        <div className="mt-7">
          <h3 className="font-bold text-[15px] text-white mb-2.5">Combinado nesta reunião{d.restaurante ? ` com ${d.restaurante}` : ''}</h3>
          <div className="bg-white/[.035] border-l-[3px] border-[#F58634] rounded-r-xl px-6 py-5 text-[15px] leading-relaxed text-[#E8E6F5] whitespace-pre-wrap">
            {d.observacoes}
          </div>
        </div>
      )}
    </Slide>
  )

  return slides
}

function Slide({ children, centro }: { children: React.ReactNode; centro?: boolean }) {
  return (
    <section className={`deck-slide relative rounded-2xl border border-[#FFB27A]/20 px-8 py-10 md:px-12 md:py-12 min-h-[480px] flex flex-col ${centro ? 'justify-center' : ''}`}
      style={{
        background: 'radial-gradient(120% 90% at 88% -20%, rgba(245,134,52,.24), transparent 62%), radial-gradient(90% 80% at -10% 110%, rgba(194,65,12,.18), transparent 60%), #0E0E1A',
      }}>
      {children}
      {/* assinatura da marca no rodapé de cada slide */}
      <img src={ICONE} alt="" aria-hidden className="absolute left-8 md:left-12 bottom-4 h-4 w-auto opacity-40" />
    </section>
  )
}

function Eyebrow({ children }: { children: React.ReactNode }) {
  return (
    <span className="self-start inline-block text-[10px] tracking-[.18em] uppercase font-bold px-4 py-1.5 rounded-full mb-5 text-[#2A1608] bg-gradient-to-r from-[#FFD3B0] to-[#FFB27A]/40">
      {children}
    </span>
  )
}

function FaixaTempo({ children }: { children: React.ReactNode }) {
  return (
    <div className="rounded-xl text-center font-extrabold text-sm tracking-[.16em] py-3 my-2 mb-6 bg-gradient-to-r from-[#FFE7D4] to-[#F58634] text-[#2A1608]">
      {children}
    </div>
  )
}

/** Wrapper de tema: fundo escuro + tipografia do deck. */
export function DeckProposta({ dados, slideAtual }: { dados: DadosDeck; slideAtual?: number }) {
  const slides = useMemo(() => slidesDaProposta(dados), [dados])
  const visiveis = slideAtual == null ? slides : [slides[Math.min(slideAtual, slides.length - 1)]]
  return (
    <div className="deck tema-claro bg-[#07070C] text-white rounded-[1.5rem] p-4 md:p-6 space-y-5">
      <style>{`
        .deck .tit{font-weight:800;font-size:clamp(26px,3.4vw,42px);line-height:1.08;letter-spacing:-.03em;margin:0 0 12px}
        .deck .sub{font-size:15px;line-height:1.6;color:#FFD3B0;max-width:800px;margin:0 0 20px}
        .deck .sub b{color:#fff;font-weight:700}
      `}</style>
      {visiveis}
    </div>
  )
}

export function totalSlides(dados: DadosDeck): number {
  return slidesDaProposta(dados).length
}

export { LOGO_CLARO, LOGO_ESCURO, ICONE }

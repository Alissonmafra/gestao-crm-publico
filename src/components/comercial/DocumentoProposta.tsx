import {
  bonusDaLinha,
  brl,
  financeiro,
  pilaresProposta,
  planosDaOferta,
  SERVICOS_SEED,
} from "@/lib/comercial/comercial"
import { condicoesDaProposta, contaDaAncoragem, opcoesDePreco, type DadosDeck } from "@/components/comercial/DeckProposta"

/**
 * A proposta como DOCUMENTO — a versão que vira PDF.
 *
 * Os slides existem para projetar numa reunião: fundo escuro, altura fixa,
 * um assunto por tela. Impressos em A4 eles cortavam no meio e gastavam
 * tinta à toa. Aqui o mesmo conteúdo vira texto corrido em fundo branco,
 * que pagina sozinho e continua legível impresso ou lido no celular.
 *
 * Mesma fonte de dados do deck (a proposta), então os números nunca divergem.
 */
export function DocumentoProposta({ dados, condicaoContratada }: {
  dados: DadosDeck
  /**
   * Modo ASSINATURA: a proposta vira contrato, então as alternativas de
   * pagamento dão lugar à UMA condição contratada — assinar um documento com
   * duas formas de pagamento deixaria o valor sem definição.
   */
  condicaoContratada?: string[]
}) {
  const catalogo = dados.catalogo?.length ? dados.catalogo : SERVICOS_SEED
  const fin = financeiro(dados.linha, dados.on, dados.meses, catalogo)
  const pilares = pilaresProposta(dados.linha, dados.on, catalogo)
  const planos = planosDaOferta(dados.linha, dados.on, catalogo)
  const separado = planos.reduce((s, p) => s + p.preco, 0)
  const L = dados.linha
  const html = (s: string) => <span dangerouslySetInnerHTML={{ __html: s }} />
  const preco = opcoesDePreco(dados)
  const parcelado = preco.destaque === 'parcelado'
  const duracao = L.projeto ? (L.duracaoTexto?.toLowerCase() || 'projeto') : `${fin.meses} meses`

  return (
    <article className="documento tema-claro bg-white text-slate-900 mx-auto" style={{ maxWidth: '210mm' }}>
      <style>{`
        .documento { font-size: 11pt; line-height: 1.55; }
        .documento h1 { font-size: 21pt; letter-spacing: -.02em; }
        .documento h2 { font-size: 13pt; letter-spacing: -.01em; }
        .documento .bloco { break-inside: avoid; page-break-inside: avoid; }
        .documento .quebra { break-before: page; page-break-before: always; }
        @media print {
          @page { size: A4 portrait; margin: 16mm 14mm; }
          .documento { max-width: none; font-size: 10.5pt; }
          .documento a { color: inherit; text-decoration: none; }
        }
      `}</style>

      {/* ---------- cabeçalho ---------- */}
      <header className="flex items-start justify-between gap-6 pb-5 border-b-2 border-slate-900">
        <img src="/comercial/logo-agencia.png" alt="Sua Agência" className="h-9 w-auto" />
        <p className="text-[9pt] text-slate-500 text-right leading-snug">
          Proposta comercial<br />
          {new Date().toLocaleDateString('pt-BR', { day: '2-digit', month: 'long', year: 'numeric' })}
        </p>
      </header>

      <section className="mt-7 bloco">
        <p className="text-[9pt] uppercase tracking-[.18em] font-bold text-[#F58634] mb-1.5">
          Linha {L.nome} · {L.nivelAlvo}
        </p>
        <h1 className="font-extrabold leading-tight mb-3">
          {dados.restaurante || 'Proposta de parceria'}
        </h1>
        <p className="text-slate-600 max-w-[150mm]">{L.promessa}</p>

        <dl className="mt-5 grid grid-cols-2 sm:grid-cols-4 gap-x-6 gap-y-3 text-[10pt]">
          {dados.decisor && <Dado rotulo="Responsável" valor={dados.decisor} />}
          {dados.nivel && <Dado rotulo="Diagnóstico" valor={dados.nivel} />}
          <Dado rotulo="Duração" valor={duracao} />
          {L.verbaMinima > 0 && <Dado rotulo="Verba de mídia" valor={`a partir de ${brl(L.verbaMinima)}/mês`} />}
        </dl>
      </section>

      {/* ---------- o que está incluído ---------- */}
      <section className="mt-8">
        <TituloSecao numero="1">O que está incluído</TituloSecao>
        <div className="space-y-5 mt-4">
          {pilares.map((p) => (
            <div key={p.titulo} className="bloco">
              <h2 className="font-bold text-slate-900 mb-2">{p.titulo}</h2>
              <ul className="space-y-1.5">
                {p.itens.map((x, i) => (
                  <li key={i} className="pl-5 relative text-slate-700 before:content-['—'] before:absolute before:left-0 before:text-[#F58634]">
                    {html(x)}
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </section>

      {/* ---------- consultoria ---------- */}
      <section className="mt-8 bloco">
        <TituloSecao numero="2">Consultoria mensal</TituloSecao>
        <p className="text-slate-600 mt-3 mb-3">
          O acompanhamento que transforma execução em decisão de negócio.
        </p>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          {[
            { t: 'Gestão', d: 'Acompanhamento dos entregáveis do time e revisão de faturamento, ocupação do salão e margem do delivery, com projeção dos próximos movimentos.' },
            { t: 'Estratégia', d: 'Planos de ação por salão e delivery, com calendário de ofertas sazonais, metas e boas práticas do seu segmento — sempre orientados a dados reais.' },
            { t: 'Funil de vendas', d: 'Análise e otimização dos funis de aquisição e recorrência, buscando elevar a conversão e proteger a margem.' },
          ].map((c) => (
            <div key={c.t} className="rounded-lg bg-slate-50 p-4">
              <h2 className="font-bold text-[11pt] mb-1.5">{c.t}</h2>
              <p className="text-[9.5pt] text-slate-600 leading-snug">{c.d}</p>
            </div>
          ))}
        </div>
      </section>

      {/* ---------- cronograma ---------- */}
      <section className="mt-8 bloco">
        <TituloSecao numero="3">Como caminha o projeto</TituloSecao>
        <ol className="mt-3 space-y-2.5">
          {(L.projeto
            ? [
              ['Mise en place', 'Arrumar a casa: dados, acessos e base pronta para operar.'],
              ['Prova de sabor', 'Primeiras entregas no ar e validação do que funciona.'],
              ['Temperar & apurar', 'Otimizações sobre o que os números mostraram.'],
              ['Atração & fidelização', 'Do primeiro contato à recompra — o ciclo completo.'],
            ]
            : [
              ['Mise en place', 'Arrumar a casa: dados, acessos e base pronta para operar.'],
              ['Prova de sabor', 'Primeiras entregas no ar e validação do que funciona.'],
              ['Temperar & apurar', 'Otimizações sobre o que os números mostraram.'],
              ['Casa cheia', 'Escala do que provou resultado.'],
              ['Atração & fidelização', 'Do primeiro contato à recompra — o ciclo completo.'],
            ]
          ).map(([t, d], i) => (
            <li key={t} className="flex gap-3">
              <span className="shrink-0 w-6 h-6 rounded-full bg-[#F58634] text-white text-[9pt] font-bold flex items-center justify-center">
                {i + 1}
              </span>
              <span className="text-slate-700"><b className="text-slate-900">{t}</b> — {d}</span>
            </li>
          ))}
        </ol>
      </section>

      {/* ---------- bônus ---------- */}
      <section className="mt-8 bloco">
        <TituloSecao numero="4">Bônus inclusos</TituloSecao>
        <p className="text-slate-600 mt-3 mb-3">
          Tudo o que vem junto com a linha {L.nome} e não entra na conta do investimento.
        </p>
        <ul className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-2">
          {bonusDaLinha(L).map((b) => (
            <li key={b.t} className="pl-5 relative text-slate-700 before:content-['—'] before:absolute before:left-0 before:text-[#F58634]">
              <b className="text-slate-900">{b.t}</b> — {b.d}
            </li>
          ))}
        </ul>
      </section>

      {/* ---------- investimento (começa em página nova) ---------- */}
      <section className="mt-8 quebra">
        <TituloSecao numero="5">Investimento</TituloSecao>

        {planos.length >= 2 && (
          <div className="mt-4 bloco">
            <p className="text-slate-600 mb-3">Cada plano contratado sozinho, e os {planos.length} juntos:</p>
            <table className="w-full text-[10pt] border-collapse">
              <tbody>
                {planos.map((p) => (
                  <tr key={p.id} className="border-b border-slate-100 align-top">
                    <td className="py-2 pr-4 text-slate-700">
                      <b className="text-slate-900">{p.nome}</b>
                      <span className="block text-[9pt] text-slate-500">{p.servicos.map((x) => x.rotulo).join(' · ')}</span>
                    </td>
                    <td className="py-2 text-right font-bold whitespace-nowrap">{brl(p.preco)}</td>
                  </tr>
                ))}
                <tr className="border-t-2 border-slate-900">
                  <td className="py-2.5 pr-4 font-bold">{L.nome} (os {planos.length} juntos)</td>
                  <td className="py-2.5 text-right font-extrabold text-[13pt] whitespace-nowrap">
                    {separado > fin.tcv && <s className="text-slate-400 font-normal text-[10pt] mr-2">{brl(separado)}</s>}
                    {brl(fin.tcv)}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        )}

        {fin.ancoragem.length > 0 && (
          <div className="mt-4 bloco">
            <p className="text-slate-600 mb-3">
              Contratando cada frente separadamente, {L.projeto ? 'no período do projeto' : `ao longo dos ${fin.meses} meses`},
              o custo seria:
            </p>
            <table className="w-full text-[10pt] border-collapse">
              <tbody>
                {fin.ancoragem.map((a, i) => (
                  <tr key={`${a.rotulo}-${i}`} className="border-b border-slate-100">
                    <td className="py-2 pr-4 text-slate-700">
                      {a.rotulo}{a.prefixo ? <span className="text-slate-400"> ({a.prefixo.toLowerCase()})</span> : null}
                    </td>
                    <td className="py-2 text-right font-bold whitespace-nowrap">{brl(a.mensal ?? a.valor)}{a.mensal != null ? '/mês' : fin.ancoragemPorMes != null ? ' pontual' : ''}</td>
                  </tr>
                ))}
                <tr className="border-t-2 border-slate-900">
                  <td className="py-2.5 pr-4 font-bold">Total separado{!!fin.ancoragemPorMes && <span className="block text-[9pt] font-normal text-slate-500">{contaDaAncoragem(fin)}</span>}</td>
                  <td className="py-2.5 text-right font-extrabold text-[13pt] whitespace-nowrap">
                    {brl(fin.totalAncoragem)}
                  </td>
                </tr>
              </tbody>
            </table>
            {/* No contrato, o preço de tabela ao lado do preço fechado viraria
                dois valores para o mesmo serviço: sai, vale a condição contratada. */}
            {!condicaoContratada && (
              <p className="text-[9.5pt] text-slate-500 mt-2">
                Na linha {L.nome}, tudo isso sai por {brl(fin.tcv)} — uma vantagem de{' '}
                <b className="text-slate-900">{brl(fin.totalAncoragem - fin.tcv)}</b>.
              </p>
            )}
          </div>
        )}

        {condicaoContratada ? (
          <div className="mt-6 bloco">
            <h2 className="font-bold mb-3">Condição contratada</h2>
            <div className="rounded-xl border-2 border-[#F58634] p-5 space-y-1">
              {condicaoContratada.map((l, i) => (
                <p key={i} className={i === 0 ? "font-extrabold text-[14pt] text-[#C2410C]" : "text-[10pt] text-slate-700"}>{l}</p>
              ))}
            </div>
          </div>
        ) : (
        <div className="mt-6 bloco">
          <h2 className="font-bold mb-3">Formas de pagamento</h2>
          <div className="rounded-xl border-2 border-[#F58634] p-5">
            <p className="text-[9pt] uppercase tracking-[.14em] font-bold text-[#F58634] mb-1.5">
              {parcelado ? 'No cartão, sem juros' : 'Investimento total'}
            </p>
            {!!fin.precoSeparado && fin.precoSeparado > fin.tabela && (
              <p className="text-[9.5pt] text-slate-500 mb-1.5">{planos.length >= 2 ? planos.map((p) => p.nome).join(' + ') : 'Os dois planos'} separados: <s>{brl(fin.precoSeparado)}</s></p>
            )}
            {fin.desconto > 0 && (
              <p className="text-[9.5pt] text-slate-500 mb-1.5">
                De <s>{brl(fin.tabela)}</s> · <b className="text-[#C2410C]">{fin.precoCombinado ? 'condição especial' : `${fin.descontoPct.toLocaleString('pt-BR')}% de desconto`}</b>
              </p>
            )}
            <p className="font-extrabold text-[22pt] leading-none text-[#C2410C]">
              {parcelado ? <>{fin.parcelas}x <span className="text-[14pt] font-bold">de {brl(fin.valorParcela)}</span></> : brl(fin.tcv)}
            </p>
            <p className="text-[9.5pt] text-slate-500 mt-1.5">
              {parcelado ? `total de ${brl(fin.tcv)}` : `em até ${fin.parcelas}x de ${brl(fin.valorParcela)} sem juros no cartão`}
            </p>
          </div>
          {((preco.pix && fin.pixVale) || (preco.boleto && !L.projeto)) && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mt-4">
              {preco.pix && fin.pixVale && (
                <div className="rounded-xl border border-slate-200 p-5">
                  <p className="text-[9pt] uppercase tracking-[.14em] font-bold text-slate-400 mb-1.5">À vista no PIX</p>
                  <p className="font-extrabold text-[16pt] leading-none">{brl(fin.avista)}</p>
                  <p className="text-[9.5pt] text-slate-500 mt-1.5">{fin.descontoPix}% de desconto sobre {fin.desconto > 0 ? 'a tabela' : 'o total'}</p>
                </div>
              )}
              {preco.boleto && !L.projeto && (
                <div className="rounded-xl border border-slate-200 p-5">
                  <p className="text-[9pt] uppercase tracking-[.14em] font-bold text-slate-400 mb-1.5">Parcelado no boleto</p>
                  <p className="font-extrabold text-[16pt] leading-none">
                    {fin.meses}x <span className="text-[12pt] font-bold">de {brl(fin.precoMes)}</span>
                  </p>
                  <p className="text-[9.5pt] text-slate-500 mt-1.5">total de {brl(fin.tcv)}</p>
                </div>
              )}
            </div>
          )}
        </div>
        )}

        <ul className="mt-5 text-[9.5pt] text-slate-500 space-y-1 bloco">
          {condicoesDaProposta(L, fin, dados.on)
            // assinada, a proposta deixa de ter validade
            .filter((c) => !condicaoContratada || !c.startsWith('Proposta válida'))
            .map((c) => <li key={c}>· {c}</li>)}
        </ul>
      </section>

      {dados.observacoes?.trim() && (
        <section className="mt-8 bloco">
          <TituloSecao numero="6">Combinado nesta reunião</TituloSecao>
          <p className="mt-3 text-slate-700 whitespace-pre-wrap rounded-lg bg-slate-50 border-l-4 border-[#F58634] p-4">
            {dados.observacoes}
          </p>
        </section>
      )}

      <footer className="mt-10 pt-4 border-t border-slate-200 text-[9pt] text-slate-400 flex items-center justify-between gap-4">
        <span>Sua Agência · marketing para restaurantes</span>
        <span>{dados.restaurante || ''}</span>
      </footer>
    </article>
  )
}

function TituloSecao({ numero, children }: { numero: string; children: React.ReactNode }) {
  return (
    <h2 className="font-bold text-[13pt] flex items-center gap-2.5 pb-1.5 border-b border-slate-200">
      <span className="w-6 h-6 rounded-md tema-claro bg-slate-900 text-white text-[9pt] flex items-center justify-center">{numero}</span>
      {children}
    </h2>
  )
}

function Dado({ rotulo, valor }: { rotulo: string; valor: string }) {
  return (
    <div>
      <dt className="text-[8.5pt] uppercase tracking-[.12em] font-bold text-slate-400">{rotulo}</dt>
      <dd className="font-bold text-slate-900 mt-0.5">{valor}</dd>
    </div>
  )
}

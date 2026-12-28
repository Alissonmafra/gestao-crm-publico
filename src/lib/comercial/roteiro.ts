/**
 * ROTEIRO DO CLOSER — o que o vendedor consulta DURANTE a reunião: as etapas
 * (R1 diagnóstico e R2 proposta), os cartões de objeção, as regras de
 * concessão, falas soltas e notas de erros/aprendizados.
 *
 * Este é o conteúdo PADRÃO. Quando um gestor edita na tela, a versão salva
 * vai para a tabela `commercial_script` (linha 'geral') e passa a valer;
 * sem ela, vale este seed. `roteiroEfetivo` junta os dois.
 *
 * Atualizado em 17/12 com o material complementar (Cérebro comercial V3,
 * treinamento Hunters Black, catálogo de propostas de 16/12, gravações das
 * reuniões de 07/12 com Rodney e Marcelo, treinamento do João de 11/11).
 */

export interface EtapaRoteiro {
  id: string
  titulo: string
  /** Para que serve a etapa — uma linha. */
  objetivo: string
  /** A postura do closer → a que ele quer gerar no lead (playbook). */
  postura?: string
  /** O que perguntar ou fazer. Cada item vira uma caixinha no checklist. */
  itens: string[]
  /** Falas prontas do playbook, para ler/adaptar (ficam recolhidas). */
  falas?: string[]
  /** O portão: a condição para avançar — e o que fazer se não passar. */
  portao?: string
}

export interface FaseRoteiro {
  id: 'diagnostico' | 'proposta'
  titulo: string
  etapas: EtapaRoteiro[]
}

export interface CartaoObjecao {
  id: string
  titulo: string
  /** Como o lead fala — frases literais das reuniões, para reconhecer na hora. */
  frases: string[]
  /** O que costuma estar por trás. */
  porTras: string
  /** Como conduzir — passos curtos. */
  resposta: string[]
  /** A pergunta que devolve a conversa para o lead. */
  pergunta: string
}

export interface RegrasConcessao {
  /** O closer decide sozinho. */
  pode: string[]
  /** Só com aprovação. */
  aprovacao: string[]
  /** Nunca. */
  nunca: string[]
  /** Quem aprova (nome/contato) — aparece no título do bloco. */
  quemAprova: string
}

export interface RoteiroCloser {
  fases: FaseRoteiro[]
  objecoes: CartaoObjecao[]
  concessoes: RegrasConcessao
  /** Frases soltas de referência — gravações reais e falas do Cérebro/treinamentos. */
  frasesSoltas: string[]
  /** Erros comuns do closer e aprendizados recentes — não entram no checklist, são leitura. */
  notas: {
    errosComuns: string[]
    aprendizados: string[]
  }
}

export const ROTEIRO_SEED: RoteiroCloser = {
  fases: [
    {
      id: 'diagnostico',
      titulo: 'R1 · Diagnóstico + Pitch 01',
      etapas: [
        {
          id: 'pre-call', titulo: 'Pré-call', objetivo: 'Chegar sabendo quem é o lead, o que vende e por onde vende — para perguntar menos o óbvio e já ter achados concretos.',
          postura: 'Preparado e curioso → o lead sente que foi estudado, não que é mais um da fila.',
          itens: [
            'Câmera ligada, com enquadramento mostrando braços e gestos — nunca só o rosto.',
            'Fone de ouvido. Ambiente real (sem fundo borrado, se der).',
            'Roupa neutra, no nível do dono de restaurante.',
            'Ler a qualificação feita pela SDR (Vanessa) no DM Hub antes de entrar.',
            'Pesquisar o perfil do dono, os canais de venda e os dados operacionais.',
            'Abrir Instagram, Google Meu Negócio, cardápio e iFood/99 do lead e anotar 2 ou 3 achados concretos (ex.: bio sem a cidade, links soltos, poucas avaliações) para usar na Análise ao vivo.',
            'Duas telas prontas: notas do lead de um lado, apresentação do outro.',
            'Confirmar com a SDR se há sócio ou outro decisor e se ele estará na call.',
            'Mentalidade: não estou aqui para fazer amigo nem para ser bonzinho. Estou aqui para ajudar de verdade.',
          ],
          portao: 'Qualificação lida e pelo menos 2 achados anotados antes de entrar na call.',
        },
        {
          id: 'abertura', titulo: 'Bloco A · Abertura e acordo dos 3 passos', objetivo: 'Definir as regras: o lead fala, você avalia, ele também te avalia, e só então se fala de valores.',
          postura: 'Consultivo e seguro → o lead relaxa, entende que não é palestra de vendas e que existe uma avaliação nos dois sentidos.',
          itens: [
            'Deixar observar: entrar já fazendo algo natural (ex.: mandar um áudio rápido para o time).',
            'Quebra-gelo curto (2 a 3 minutos) puxando algo real do lead — zero a zero, sem puxar saco.',
            'Câmera dele desligada ou "na correria" é a primeira objeção: trabalhar com pergunta, nunca com ordem.',
            'Dizer quem é a Vanessa na história e por que a conversa está acontecendo.',
            'O acordo dos 3 passos — DEVAGAR: eu te avalio → você me avalia → só então valores.',
            'Explicar o formato: perguntas, análise ao vivo do que ele tem hoje e uma devolutiva no final.',
            'Pedir licença para anotar e compartilhar a tela.',
            'Passagem de bastão: ler em voz alta a qualificação do SDR e confirmar o cenário.',
            'Pergunta de abertura: o que te trouxe para essa conversa agora?',
            'Duração-alvo: 20 a 30 minutos para a R1 inteira — mais que isso, cortar enrolação (as calls de 07/12 duraram 46 e 56 minutos, bem acima do alvo).',
          ],
          falas: [
            '"Opa, [Nome]! Tô te ouvindo bem? Me dá só um segundinho, deixa eu mandar um áudio rápido pro time…" — "Fala, pessoal, tô entrando numa reunião com o [Nome], do [restaurante]. Vou ficar 100% presente aqui com ele, o que rolar no grupo eu respondo quando sair."',
            '"[Nome], vou te explicar rapidinho como a gente conduz isso aqui, pra ser objetivo e respeitar o teu tempo. Eu sou o [seu nome], vou conduzir tua reunião hoje, e meu objetivo é entender teu restaurante a fundo e ver, de verdade, se a gente consegue te ajudar. Beleza?"',
            '"Essa reunião segue três passos. Primeiro, eu vou te avaliar: um diagnóstico bem aprofundado do teu restaurante — e é aqui que eu decido se faz sentido avançar. Tô te dizendo que pode ser que eu te reprove? Tô. Não adianta eu te empurrar marketing se o teu gargalo for o atendimento ou a operação. Se fizer sentido, aí sim vai pro segundo passo: agora é você que me avalia — eu te mostro a solução e você me diz se é isso. E só se a gente passar por esses dois vai pro terceiro, a parte mais leve: plano de ação, investimento, como funciona. Pode ser que a gente nem chegue lá — e tá tudo certo. Pode durar 20 minutos ou uma hora e meia. Fechado?"',
            '"[Nome], pelo que meu time levantou contigo: tu tem o [restaurante], fatura em torno de [X], teu maior incômodo tem sido [dificuldade] e o que tu busca é [objetivo]. É esse o cenário?" → "Perfeito. Então me conta: o que vem acontecendo de fato, o que te trouxe pra essa conversa agora? Por que o marketing virou um assunto relevante nesse momento?"',
            'Gravação (Rodney, 07/12): "Hoje eu vim mais para bater um papo, entender um pouco mais sobre seus restaurantes, seus negócios. No final a gente gosta de fazer uma consultoria, é gratuita, não vou cobrar nada."',
            'Gravação (Marcelo, 07/12): "Você pode ir anotando, isso aqui é seu, a gente não está cobrando nada por isso."',
          ],
          portao: 'O lead disse que concorda com a ordem (você avalia, ele avalia, depois valores) e sabe que haverá conversa de valores. Atenção: nunca fazer o acordo dos 3 passos e depois dizer "não vim te vender nada" — isso enfraquece o acordo e a etapa de valores no fim.',
        },
        {
          id: 'diag-regras', titulo: 'Bloco B · Diagnóstico — regras', objetivo: 'Fazer o lead falar e enxergar, com as próprias palavras, a dor que custa dinheiro.',
          postura: 'Curiosidade e escuta, closer falando pouco → o lead se sente ouvido e se incomoda com o que ele mesmo diz.',
          itens: [
            'Regra 00: quem fala é o cliente. Nada de falar da Sua Agência aqui.',
            'Regra 01: corpo receptivo, olho no olho, sem trocar de aba. Quando ele contar a dor, abrace a dor — reaja ao peso.',
            'Regra 02: diagnóstico visual — compartilhar as notas na tela e marcar em vermelho o que está ruim.',
            'Regra 03: descer camadas. "Não sei" não é resposta: simule o número com ele.',
            'Usar GPCTBA/C&I quando a dor é de receita (alavancas) e SPIN quando é de economia ou risco.',
            'Conduzir de forma natural, sem tom de questionário.',
            'Procurar o que ele não sabe que não sabe — é ali que mora a venda.',
          ],
        },
        {
          id: 'situacao', titulo: 'Perguntas de situação', objetivo: 'O contexto do negócio — perguntas fáceis de responder.',
          itens: [
            'Marketing: como está estruturada a área? Quais os canais (iFood, delivery, presencial)? Qual a verba de tráfego?',
            'Salão e/ou delivery, dias e horários, capacidade, ticket médio, faturamento mensal, quanto vem do marketplace (ex. Rodney: salão para 200 pessoas, ticket de R$ 200 a 230, R$ 220 mil no mês anterior e menos de 2% no iFood/99).',
            'Tem sócio ou outro tomador de decisão?',
            'Operação e números: CMV controlado (referência de 33%), margem ideal entre 15% e 20%, sistema de gestão financeira que usa.',
            'Recorrência: como traz o cliente de volta, se capta nome e telefone, se tem base para disparo.',
            'Ticket médio, público-alvo, localização e concorrência.',
          ],
          falas: [
            'Gravação (Rodney, 07/12): "Vou começar perguntando pelo restaurante primeiro. Como funciona o seu salão? Quantas pessoas cabem? Qual o ticket médio?"',
            'Gravação (Rodney, 07/12): "E do marketplace, quantos por cento desse R$ 220 mil é do marketplace?"',
          ],
        },
        {
          id: 'problema', titulo: 'Perguntas de problema', objetivo: 'Trazer à tona a CAUSA do problema.',
          itens: [
            '"Por que você acredita que isso está acontecendo?"',
            '"Como você está lidando com isso hoje? Já tentou resolver alguma vez?" (ex. Marcelo: contratou uma agência por 3 meses, R$ 800/mês em anúncios no Facebook).',
            '"Há quanto tempo está com esse desafio? Como se sente em relação a isso?"',
            '"Já tem algum planejamento para resolver?"',
          ],
        },
        {
          id: 'implicacao', titulo: 'Perguntas de implicação', objetivo: 'Ele entender a real gravidade do problema.',
          itens: [
            '"Como isso tem afetado os resultados do negócio?"',
            '"Isso tem gerado prejuízo? Quanto, por mês?" — chegar num número em R$ e escrever em vermelho.',
            '"Quais os riscos para o negócio?" / "O que vai acontecer se você não resolver?"',
          ],
          falas: ['Sugestão (implicação): "Isso acontece com que frequência? Quanto você estima que isso custa por mês?"'],
        },
        {
          id: 'estado-desejado', titulo: 'Estado desejado', objetivo: 'Aonde ele quer chegar, de forma concreta.',
          itens: [
            '"O que você deseja alcançar nos próximos 6 a 12 meses?" (ex. Marcelo: "eu precisava que desse por fim de semana o que dá por mês").',
            '"Quanto gostaria de estar faturando?"',
            '"Como sua vida seria diferente depois de conquistar isso?"',
            'Fechar repetindo: "então você deseja alcançar X, Y e Z. Certo?"',
          ],
          portao: 'Critério de parada: pelo menos UMA dor de sobrevivência, vermelho na tela, ele disse algo como "isso eu nem sabia" e está incomodado (não confortado). Faltou algo? Desça mais uma camada. Sem dor de sobrevivência: encerre com elegância, deixe o diagnóstico de presente e NÃO marque segunda conversa.',
          falas: [
            '"Olha, [Nome], sendo sincero contigo: pelo que a gente mapeou aqui, eu não vejo hoje um problema que justifique você investir no que a gente faz. E eu não vou te empurrar nada. Já te deixo esse diagnóstico de presente. Se o cenário mudar, me chama."',
          ],
        },
        {
          id: 'analise-ao-vivo', titulo: 'Bloco C · Análise ao vivo (mini consultoria gratuita)', objetivo: 'Entregar valor real de graça, com o perfil do lead na tela, e provar competência antes de falar de solução paga.',
          postura: 'Especialista generoso → o lead pensa: se de graça já ajuda assim, imagina contratando.',
          itens: [
            'Instagram: cidade e especialidade na bio, tempo de operação como autoridade, links unificados em uma página (mini site), destaques com autoridade da marca e horários de funcionamento.',
            'Google Meu Negócio: descrição com palavras-chave, link direto para o WhatsApp, postagens mensais, QR code de avaliação no balcão de pagamento. Comparar com o concorrente local quando der.',
            'Marketplace e preço: conferir preço de salão versus preço com taxa, ficha técnica e CMV.',
            'Retenção: captura de dados por Wi-Fi com cadastro, cardápio digital, reservas e disparos de WhatsApp e e-mail.',
            'Entregar de 3 a 5 ações que o lead possa anotar e executar sozinho.',
            'Ligar cada achado a uma dor já marcada em vermelho; o que o lead não consegue fazer sozinho vira ponte para a R2.',
            'Cuidado: elogiar antes de criticar, mas não entregar tarefas demais — o que reduz a necessidade de contratar. Separar bem o que ele faz sozinho do que exige método e rotina (a Agência).',
          ],
          falas: [
            'Gravação (Marcelo, 07/12): "Eu nem te falei nada até olhar como está, mas os conteúdos estão muito legais." (elogio antes da crítica)',
            'Sugestão: "Isso você consegue ajustar hoje sozinho. Já isto aqui exige método e rotina, e é onde a gente entra."',
          ],
          portao: 'O lead anotou as ações e reagiu pelo menos uma vez com "não sabia" ou "nunca tinha olhado isso".',
        },
        {
          id: 'pitch01', titulo: 'Bloco D · Pitch 01', objetivo: 'O primeiro fechamento: devolver o laudo, medir dor, urgência e comprometimento — e jogar as objeções ao vento AGORA.',
          postura: 'Firme e direto, sem pressa de vender → o lead assume a dor como dele e se compromete a resolver.',
          itens: [
            '1. Devolver o laudo com as palavras do lead: "você me disse que..." para cada dor marcada em vermelho. Descer o porquê de cada dor e o custo mensal dela.',
            '2. Medir o quanto ele quer resolver: prioridade, urgência e comprometimento — por que não resolveu antes, por que agora, em quanto tempo.',
            '3. Antecipar as objeções (dinheiro, sócio, "preciso pensar") explicando o porquê da pergunta — sempre antes de qualquer solução.',
            'Confirmar quem decide e se essa pessoa bate o martelo na reunião.',
            'Dinheiro: NUNCA dar o preço. Perguntar quanto ele se programou para investir — e quanto vale sair desse cenário.',
            'Prova social segmentada por nicho: mais de 50 restaurantes atendidos, mais de R$ 3 milhões investidos em mídia, mais de R$ 20 milhões gerados (self-service, boteco, hamburgueria).',
            'Avisar que a R2 traz a solução e os valores e que todos os decisores precisam estar presentes.',
            '4. Laudo final: "eu vou avançar contigo porque você me disse que…" — usando as palavras dele.',
            'Anotar nas notas tudo que ele afirmou (recurso, decisor, prioridade): é o que você devolve no fechamento.',
          ],
          falas: [
            '"Fulano, pelo que eu entendi, você está em (cenário atual) buscando chegar em (estado desejado), e acredita que (problemas) estão te impedindo, e que se isso não for resolvido (consequências). É esse o cenário que você também enxerga?"',
            '"Te pergunto tudo isso porque eu não gosto de chegar lá no fim, te trazer todo um plano e uma projeção detalhada e a pessoa me dizer que não é a prioridade, que não é o momento, que precisa ver com o sócio, que precisa pensar, que não tem o recurso. Então eu prefiro alinhar isso agora, na cara, pra existir uma expectativa correta."',
            'Dinheiro: "Quanto você se programou pra investir pra resolver isso? Quanto você acredita que vale sair desse cenário?" — se ele não faz ideia: "E se fosse R$ [valor alto], você teria como?" — "Não adianta eu te apresentar algo fora da tua capacidade."',
            'Sócio: "Essa decisão é tua ou você precisa sentar com sócio, esposa, alguém antes de bater o martelo?" — "Se fizermos um acordo, quem mais precisa participar dessa decisão?"',
            'Decisão: "Você é de bater o martelo na hora quando vê que faz sentido, ou é daqueles que precisa pensar uma semana?"',
            '"Então olha, [Nome]: eu vou avançar contigo. E vou avançar principalmente porque você me falou que tem o recurso pra investir, que a decisão é tua, que isso é prioridade e que você tá comprometido em resolver. Baseado nisso, eu vou te mostrar como a gente resolve. Se na hora você não gostar, é só me dizer não, e tá tudo certo. Fechado?"',
          ],
          portao: 'Dor, urgência e comprometido (nível alto)? SIM → marcar a R2 (Solução) com TODOS os decisores presentes. Dor fraca / urgência baixa, mas o lead está engajado? Mantém acompanhamento ativo — não descarta, continua o contato. SEM dor nenhuma? Encerra a reunião, sem follow-up. Nunca apresentar solução para quem não tem dor nem predisposição financeira.',
        },
        {
          id: 'encerramento-r1', titulo: 'Bloco E · Encerramento da R1 e agendamento da R2', objetivo: 'Sair da R1 com a R2 marcada, convite recebido e todos os decisores confirmados.',
          postura: 'Organizado e objetivo → o lead enxerga um próximo passo concreto e se sente parte do processo.',
          itens: [
            'Marcar a R2 ainda na call, com data e hora, e conferir se o convite chegou.',
            'Confirmar quem estará na R2 (sócio, cônjuge) e combinar o que o lead traz (ex.: link do iFood, números).',
            'Explicar por que a proposta é apresentada ao vivo e não enviada por mensagem.',
            'Registrar no DM Hub: notas com dores e frases exatas do lead; mover o card só depois que a reunião aconteceu; agendar a R2 pelo Calendly.',
            'Pedir ao lead que execute algo pequeno até a R2 (ex.: mandar o link do iFood) para manter o vínculo.',
          ],
          falas: [
            'Gravação (Rodney, 07/12): "Eu não gosto de mandar proposta, eu gosto de apresentar e te explicar certinho."',
            'Gravação (Marcelo, 07/12): "Eu geralmente faço duas reuniões: uma para entender o seu negócio, porque o nosso projeto é muito personalizado para cada cliente, e outra para apresentar a metodologia."',
          ],
          portao: 'R2 com data, hora, convite recebido e decisores confirmados. Sem R2 marcada, o card não avança.',
        },
      ],
    },
    {
      id: 'proposta',
      titulo: 'R2 · RePitch + Solução e Fechamento',
      etapas: [
        {
          id: 'repitch', titulo: 'Bloco F · RePitch', objetivo: 'Reabrir a conversa com o laudo da R1 e reconfirmar que a dor e o comprometimento continuam de pé.',
          postura: 'Retomada firme → o lead volta ao estado de dor e lembra por que marcou esta reunião.',
          itens: [
            'Ler as notas do DM Hub antes da call.',
            'Devolver o laudo em 2 ou 3 minutos usando as palavras do lead.',
            'Perguntar se algo mudou desde a R1.',
            'Reconfirmar o comprometimento e que quem decide está na reunião.',
            'Se entrou alguém que não viu o diagnóstico, refazer o laudo curto com essa pessoa.',
          ],
          falas: ['Sugestão: "Na nossa conversa você me disse que [dor] custa uns [valor] por mês. Isso continua verdadeiro? Mudou alguma coisa desde então?"'],
          portao: 'O lead reconfirma as dores e o comprometimento, e os decisores estão presentes. Se não, a R2 não segue para a Solução.',
        },
        {
          id: 'solucao', titulo: 'Bloco G · Solução', objetivo: 'Mostrar cada entrega amarrada a uma dor, vendendo o benefício e não a lista de tarefas.',
          postura: '100% confiante + consultor que desenha sob medida → o lead se vê dentro do projeto e entende por que cada item existe.',
          itens: [
            'Regra 01: o diagnóstico debaixo do braço — para cada bloco: dor → entregável → benefício.',
            'Regra 02: vender benefício, nunca característica ("parar de depender do iFood e ter cliente que é teu", não "gestão de tráfego").',
            'Usar os sistemas próprios como prova: painel de precificação e CMV, cardápio digital, captação de dados por Wi-Fi e avaliações, link na bio, GBP check, reservas.',
            'Escolher a linha pelo nível de faturamento do lead (Acelerador de Vendas, Conteúdo, Full ou recorrente Social, Performance, Growth, Scale; Marketplace à parte). Strategy não vender — ainda em construção.',
            'Explicar o que fica fora dos valores: verba de anúncios, tokens, comissões e taxas.',
            'Mostrar a metodologia em fases: essência operacional, atração magnética, lucratividade e expansão.',
            'Regra 03: não falar 90% do tempo — a cada bloco, parar e perguntar "o que você entendeu disso aqui?" e NUNCA "faz sentença?"/"faz sentido?" (reabre a dúvida).',
            'Laudo final: "ficou claro pra você o passo a passo de como a gente vai resolver X, Y, Z?"',
          ],
          falas: [
            '"[Nome], de acordo com tudo que a gente mapeou aqui, eu vou te mostrar agora como a gente resolve [dor X] e [dor Y] que você vem vivendo."',
            '"O que você entendeu disso aqui? Ficou claro como isso resolve aquela dor de [X] que a gente viu?"',
            'Gravação (Marcelo, 07/12): "A parte de mídia é consequência. O que realmente traz retorno é a estratégia: os anúncios e o sistema de recorrência."',
            'Sugestão (portão): "Você se vê sem isso no seu negócio?"',
          ],
          portao: '"Não se vê sem?" — ele explicou de volta o que entendeu → essa é a autorização para o preço. Não explicou → volte a trabalhar o entendimento ou encerre.',
        },
        {
          id: 'ancoragem', titulo: 'Bloco H · 1. Ancoragem', objetivo: 'Ancorar o valor na dor e no retorno do lead antes de dizer o preço de tabela.',
          postura: 'Convicção e calma → o lead compara o preço com o custo da dor, não com o preço de outra agência.',
          itens: [
            'Somar o valor dos serviços como se fossem contratados separados (ancoragem). Referência do catálogo: Acelerador de Vendas separado R$ 10.600, R$ 12.800 ou R$ 13.800 conforme combinação, e Full separado R$ 11.000.',
            'Fazer o cálculo de retorno com os números do próprio lead e perguntar: "vale ou não vale?".',
            'Comparar com o que ele já paga: ex. mensalidade de R$ 6.000 (R$ 72.000 por ano) contra até R$ 7.000 por mês em taxas de marketplace.',
            'Descobrir a capacidade: Pix × cartão × limite.',
            'Se ele resistir, confrontar com o que ele mesmo disse no diagnóstico e no Pitch 01.',
          ],
          falas: ['Cérebro V3: "Vale ou não vale?" depois do cálculo de retorno.'],
        },
        {
          id: 'preco', titulo: 'Bloco H · 2. Preço de tabela', objetivo: 'O preço cheio, com convicção.',
          postura: 'Transparente, calmo, incisivo',
          itens: [
            'Slide de investimento com o VALOR TOTAL em destaque e o PIX desligado.',
            'Falar o preço sem amaciar e sem pedir desculpa. Depois: SILÊNCIO.',
            'Nunca mostrar alvo ou piso internos.',
            'Deixar claro que verba de anúncios, comissões, taxas e promoções ficam fora dos valores.',
            'Comprou → sinal. Não comprou com objeção declarada → cartão de objeção. Nunca avançar para a condição única com objeção escondida.',
          ],
        },
        {
          id: 'condicao', titulo: 'Bloco I · 3. Condição única', objetivo: 'A última carta — não é desconto, é condição para quem decide na reunião.',
          itens: [
            'Ligar a condição só agora (ex.: PIX à vista: 15% no Acelerador de Vendas; 20% em Conteúdo, Full e recorrentes — não acumula com desconto negociado, vale o menor) — dentro das regras de concessão.',
            '"Essa condição só existe pra quem decide comigo aqui. Faz pra você?"',
            'Bônus padrão ao fechar: consultoria mensal, sprints de prioridade, grupo exclusivo no WhatsApp, ajustes estratégicos, acesso ao Método Umami, Método de Conteúdo, evolução na Jornada e sistema de precificação Sua Agência.',
            'Comprou → sinal. Não comprou e o lead tinha dor fraca mas segue engajado → mantém acompanhamento ativo, sem follow-up agressivo. Não comprou e não tinha dor/comprometimento nenhum → encerrar, sem follow-up.',
          ],
          falas: ['Cérebro V3: "Você me disse que a decisão era tua." (quando surge o sócio de última hora)'],
        },
        {
          id: 'sinal', titulo: 'Bloco I · 4. Sinal e 5. Comemoração', objetivo: 'Fechar na reunião com sinal na hora e comemoração como início da jornada.',
          postura: 'Decidido e acolhedor → o lead sente que a decisão é boa e que a parceria começa hoje.',
          itens: [
            'Sinal: entrada no Pix AGORA + restante no cartão. Nada de "te mando o link depois". Projetos: parcelamento em até 6x sem juros. Recorrentes: meses contratados + 2 parcelas.',
            'Registrar o fechamento (status Fechado) no Comercial e encaminhar o contrato.',
            'Comemorar como começo da jornada, não como venda ganha, e já apontar o próximo passo (Kick Off).',
          ],
          falas: [
            'Sugestão: "Para eu reservar a sua vaga na agenda, faço o link da entrada no Pix agora e o restante a gente organiza no cartão. Pode ser?"',
            '"Você deu o passo certo. Agora a responsabilidade é nossa, e eu tô do teu lado."',
          ],
          portao: 'Sinal pago e contrato encaminhado, ou encerramento claro.',
        },
      ],
    },
  ],

  objecoes: [
    {
      id: 'caixa',
      titulo: 'Está caro / caixa apertado',
      frases: [
        '"O negócio é legal, só é caro para mim hoje."',
        '"Não tenho esse dinheiro agora para investir."',
        '"Se eu fizer isso, não pago o funcionário amanhã."',
        '"Hoje a gente tá descapitalizado."',
        'Gravação (Marcelo, 07/12): "Vai depender do valor que isso vai custar."',
      ],
      porTras: 'A objeção mais comum nas reuniões. Valor não ancorado na dor; dificuldade de caixa; comparação com agência mais barata; falta de prioridade. Quase sempre é o desembolso de uma vez (fluxo de caixa), não o valor. Ela devia ter sido jogada ao vento no Pitch 01.',
      resposta: [
        'Prevenir no Pitch 01: perguntar quanto ele se programou e quanto vale sair do cenário — nunca dar o preço antes.',
        'No fechamento, devolver o que ele disse sobre a dor e o custo mensal dela.',
        'Separar valor total de forma de pagamento: o problema é o preço ou o fluxo? Descobrir Pix × cartão × limite.',
        'Voltar ao custo da dor em vermelho e à comparação com o que ele já paga (ex.: taxas de marketplace).',
        'Se for fluxo: Pix à vista (15% ou 20% conforme a linha) ou parcelamento do catálogo.',
        'Se for valor: reduzir a entrega, nunca o preço da mesma entrega. Prefira tirar uma alavanca a dar desconto seco.',
      ],
      pergunta: 'Caro comparado a quê: ao valor total ou ao jeito de pagar?',
    },
    {
      id: 'preco-cedo',
      titulo: 'Quanto custa? — pedido cedo, ainda na R1',
      frases: [
        'Gravação (Rodney, 07/12): "Quanto custa e o que você acha que vai ter de resultado?"',
        'Gravação (Rodney, 07/12): "Pensa em valores aí, que neste momento inicial isso é importante para mim."',
      ],
      porTras: 'Curiosidade legítima; caixa curto; precisa de um número para decidir se continua; quer comparar.',
      resposta: [
        'Manter a regra: não dar preço na R1.',
        'Reconhecer o pedido e combinar que o número vem na R2, junto com o que muda no negócio dele.',
        'Aproveitar para perguntar a faixa que ele tem em mente (quanto se programou).',
        'Marcar a R2 na hora e dizer que a proposta é apresentada ao vivo.',
        'Se ele pedir propostas separadas por frente, confirmar se são projetos independentes ou um plano em etapas antes de montar.',
      ],
      pergunta: 'Para eu montar na medida, quanto você imagina investir para resolver isso?',
    },
    {
      id: 'agencia-anterior',
      titulo: 'Já tive agência e não deu certo',
      frases: [
        '"A gente investiu tanto e a gente só perdeu."',
        '"Já pagou alguém para fazer tráfego e não converteu nenhuma venda."',
        '"Não quero: fechou três meses e tchau."',
        '"A impressão que eu tenho é que aquilo ali não foi real."',
        'Caso real (Marcelo, 07/12): contratou agência por 3 meses na Copa do Mundo; visualizações subiram de 300 para 5-7 mil, mas parou por conflito com a administração do complexo e falta de constância e planejamento.',
      ],
      porTras: 'Medo de errar de novo. Desconfiança; dinheiro já perdido; expectativa de resultado rápido. Ele não está comparando preço, está comparando risco — isso é dor.',
      resposta: [
        'Tratar como dor, não como objeção: perguntar o que a agência fez, o que ele esperava e por que acabou.',
        'Descer a camada: foi constância? planejamento? resultado em venda? comunicação?',
        'Marcar em vermelho na tela e devolver no Pitch 01.',
        'Na Solução, amarrar cada entrega ao que falhou antes (calendário, planejamento mensal, relatório de ROI, CRM medindo recompra).',
        'Nunca falar mal da agência anterior.',
      ],
      pergunta: 'O que exatamente faltou nessa experiência para você ter continuado?',
    },
    {
      id: 'equipe-interna',
      titulo: 'Meu sobrinho / minha equipe cuida das redes',
      frases: [
        '"Já tenho quem cuide." "Temos equipe de marketing."',
        'Caso real (Marcelo, 07/12): o complexo tem equipe interna de marketing com atuação orgânica e pontual.',
      ],
      porTras: 'Medo de pagar duas vezes; vínculo afetivo com quem cuida; não separa presença nas redes de sistema de aquisição e recompra.',
      resposta: [
        'Reconhecer o que já existe (elogiar os conteúdos que o lead já produz).',
        'Separar presença nas redes de sistema de aquisição e recompra: anúncios, Google Meu Negócio, CRM, CMV e precificação.',
        'Posicionar como complemento: a Agência entra com estratégia e sistemas e a equipe interna continua produzindo (existe o formato sem gestão de mídias sociais).',
        'Mostrar a lacuna medida no perfil dele (constância, links soltos, Google sem descrição).',
      ],
      pergunta: 'Quem hoje cuida de trazer o cliente de volta e de medir o que dá retorno?',
    },
    {
      id: 'decisor',
      titulo: 'Preciso falar com o sócio / esposa / família',
      frases: [
        '"Eu não decido sozinho."',
        '"Vou conversar com a minha galera e te dou uma resposta."',
        '"Preciso conversar com meu sócio." / "Vou ver com minha esposa."',
      ],
      porTras: 'O decisor não está na reunião; ou é uma saída educada para não decidir. Se aparece no fim, faltou trabalhar no Pitch 01.',
      resposta: [
        'Prevenção: confirmar no Pitch 01 quem decide e exigir todos os decisores na R2.',
        'Se há outro decisor: a R2 só acontece com ele presente — não deixe a proposta "para ele explicar".',
        'Se aparecer na R2 mesmo assim: devolver a resposta anotada na R1 ("você me disse que a decisão era tua"), com firmeza e educação.',
        'Se for real: perguntar qual será a primeira dúvida da outra pessoa e tentar chamá-la na hora, por telefone ou vídeo.',
        'A condição única só vale para quem decide na reunião.',
      ],
      pergunta: 'Se o seu sócio estivesse aqui, qual seria a primeira dúvida dele?',
    },
    {
      id: 'pensar',
      titulo: 'Vou pensar',
      frases: [
        '"Preciso pensar."',
        '"Me dá uns dias que eu te retorno."',
        '"Deixa eu pensar e te dou um retorno."',
      ],
      porTras: 'Dúvida não dita (preço, confiança ou sócio); falta de urgência — ou ele não se viu sem a solução.',
      resposta: [
        'Antecipar no Pitch 01: "você bate o martelo na hora quando vê que faz sentido, ou precisa pensar uma semana?"',
        'Se aparecer no fim: devolver o que ele respondeu.',
        'Perguntar o que exatamente falta para decidir hoje — resolver a dúvida real indo para o cartão de objeção correspondente.',
        'Se persistir e o lead tinha dor fraca mas segue engajado: mantém acompanhamento ativo, sem follow-up agressivo. Se não tinha dor/urgência nenhuma: a condição única acaba na reunião e a conversa se encerra.',
      ],
      pergunta: 'O que exatamente você precisa pensar? Se eu responder isso agora, você fecha hoje?',
    },
    {
      id: 'margem-apertada',
      titulo: 'Margem apertada / sem verba',
      frases: [
        'Gravação (Rodney, 07/12): "Está bem desafiador." (sobre o cenário do país e do negócio)',
        '"Não tenho verba agora."',
      ],
      porTras: 'Caixa curto; CMV sem controle; medo de investir em um momento difícil.',
      resposta: [
        'Reconhecer o momento sem concordar com a paralisia.',
        'Mostrar que margem é por onde a Agência começa: CMV, precificação e promoções do marketplace (caso: restaurante self-service que ganhou +R$ 20 mil por mês só corrigindo o CMV).',
        'Reduzir a entrega e começar por etapas, nunca baixar o preço da mesma entrega.',
        'Comparar a mensalidade com taxas de marketplace e desperdício de margem.',
      ],
      pergunta: 'Qual parte dessa dor você precisa resolver primeiro para o caixa respirar?',
    },
    {
      id: 'garantia',
      titulo: 'Quanto você me garante de retorno? / E se não der resultado?',
      frases: [
        '"Quanto tu me garante que eu vou recuperar?"',
        '"Só invisto com garantia de retorno."',
        '"Tem garantia?" "Dá para testar um mês primeiro?"',
      ],
      porTras: 'Insegurança com o investimento; medo de perder dinheiro de novo; falta de prova; querer reduzir o risco. Ele sabe que garantia não existe — quer esperança baseada em detalhe.',
      resposta: [
        'Ser honesto: ninguém sério garante faturamento. Prometemos método, execução e mensuração — não resultado garantido.',
        'Ancoragem com conta honesta: o cálculo de retorno com os números dele, na frente dele. "Vale ou não vale?"',
        'Mostrar a mensuração (relatórios de ROI) e provas por nicho.',
        'Explicar a estrutura: projetos têm começo, meio e fim; recorrentes têm meses contratados conforme a linha.',
        'Definir juntos o que precisa acontecer no primeiro mês para ele sentir que está no caminho certo.',
        'Pagamento condicionado a resultado não existe (ver Concessões).',
      ],
      pergunta: 'O que você precisaria ver no primeiro mês para sentir que está no caminho certo?',
    },
    {
      id: 'comparando',
      titulo: 'Estou vendo outras agências / tem mais barato',
      frases: [
        '"Outras agências cobram R$ 1.000 a R$ 2.200."',
        '"Já recebi propostas de outras agências."',
        '"Todas as agências foram preto no branco comigo."',
      ],
      porTras: 'Ele está comparando entregas diferentes como se fossem iguais — ou a solução não ficou "feita para ele".',
      resposta: [
        'Não falar mal de ninguém. Perguntar o que elas incluem.',
        'Voltar ao diagnóstico: qual das outras resolve [dor X] e [dor Y] que a gente viu?',
        'Ser preto no branco: a página de condições mostra exatamente o que entra e o que fica fora.',
      ],
      pergunta: 'Qual das outras propostas resolve a dor que a gente marcou em vermelho aqui?',
    },
    {
      id: 'tempo',
      titulo: 'Não tenho tempo / não quero aparecer',
      frases: [
        '"Pouco tempo e barreira para produzir vídeos."',
        '"Não quero ser o foco do conteúdo."',
        '"Parece complicado para mim, não entendo da gestão disso tudo."',
      ],
      porTras: 'Medo de virar mais um trabalho na rotina dele.',
      resposta: [
        'Explicar o que é com a Sua Agência e o que é com ele: o dele é pouco — aprovar os conteúdos e receber a captação.',
        'Conteúdo não precisa ser com o dono: produto, equipe, ambiente. Ele aprova tudo antes de publicar.',
      ],
      pergunta: 'O que você entendeu de como fica a tua rotina com a gente?',
    },
    {
      id: 'contrato',
      titulo: 'Prazo de contrato / multa / e se eu quiser sair?',
      frases: [
        '"Não quero assumir contrato de 2 meses."',
        '"Qual a multa de cancelamento no contrato de 6 meses?"',
      ],
      porTras: 'Medo de ficar preso — ou o oposto: medo de a parceria acabar rápido.',
      resposta: [
        'Responder com a regra, sem improvisar:',
        'Projeto pago antecipado (à vista, cartão, boleto): não tem reembolso; as parcelas a vencer continuam devidas.',
        'Mensalidade: aviso de 30 dias e multa de 20% sobre as mensalidades que faltam. Renova sozinho por igual período, salvo aviso com 30 dias.',
        'Se ele quer continuidade: o projeto é a implantação, e depois existe a continuação mensal.',
      ],
      pergunta: 'Com essas regras claras, o prazo deixa de ser um problema para você?',
    },
    {
      id: 'camera',
      titulo: 'Câmera desligada / "estou na correria"',
      frases: [
        '"Tô aqui no meio do salão."',
        '"Pode falar, tô ouvindo."',
      ],
      porTras: 'É a primeira objeção da reunião (Bloco A): ele não está comprometido com a conversa.',
      resposta: [
        'Trabalhar com pergunta, nunca com ordem.',
        'Mostrar o custo: o diagnóstico precisa de atenção para valer a pena para ele.',
        'Se não der para ele parar: remarcar com hora, em vez de fazer uma reunião pela metade.',
      ],
      pergunta: 'Pra eu conseguir te entregar um diagnóstico que valha a pena, você consegue ficar uns 40 minutos só com a gente agora, ou prefere marcar um horário em que consiga?',
    },
    {
      id: 'ifood-traz-pedido',
      titulo: '[A CONFIRMAR] "O iFood já me traz pedido"',
      frases: ['"Já vendo bem no iFood." "Não preciso de mais."'],
      porTras: 'Dependência que ele não enxerga; não separa taxa, desconto e margem real; não pensa em canal próprio e recompra. Cartão ainda não validado por você — baseado no playbook de iFood, revisar antes de usar com confiança.',
      resposta: [
        'Perguntar quanto do faturamento vem do marketplace e quanto sobra depois de taxa, desconto e CMV.',
        'Mostrar a campanha inteligente e como os descontos são parcialmente subsidiados pela plataforma.',
        'Apresentar recorrência e canal próprio como proteção contra mudança de regra da plataforma.',
      ],
      pergunta: 'Se o iFood mudar a regra amanhã, quanto do seu faturamento fica de pé?',
    },
  ],

  concessoes: {
    quemAprova: 'Alisson',
    pode: [
      'Escolher a linha pelo nível de faturamento do lead.',
      'Apresentar o preço de tabela (valor total em destaque, PIX desligado).',
      'Aplicar o Pix à vista do catálogo: 15% no Acelerador de Vendas e 20% em Conteúdo, Full e recorrentes, sem acumular com outro desconto (vale o menor).',
      'Parcelar projetos em até 6x sem juros e recorrentes em meses contratados + 2 parcelas.',
      'Reduzir a ENTREGA para caber no orçamento (tirar uma alavanca ou linha menor) em vez de dar desconto. O preço cai junto com a entrega.',
      'Oferecer os bônus padrão: consultoria mensal, sprints de prioridade, grupo exclusivo no WhatsApp, ajustes estratégicos, acesso ao Método Umami, Método de Conteúdo, evolução na Jornada e sistema de precificação Sua Agência.',
      'Encerrar a reunião quando o lead não passa num portão (sem dor, sem urgência, sem comprometimento).',
      'Manter acompanhamento ativo (sem follow-up agressivo) quando a dor é fraca mas o lead segue engajado — não descartar lead cedo demais.',
    ],
    aprovacao: [
      'Qualquer valor abaixo do preço de tabela além do Pix do catálogo (banda alvo/piso interno das linhas recorrentes — o cliente nunca vê essa faixa).',
      'Pagamento ou contrato fora do padrão: entrada diferente de Pix + cartão, data de início adiada.',
      'Bônus fora da lista padrão ou serviço extra sem custo.',
      'Proposta personalizada fora do catálogo (ex.: automação B2B com IA, caso Rodney).',
      'Remarcar a R2 mais de uma vez por pedido do lead.',
      'Estender os 3 meses grátis do Zesto ou definir a mensalidade depois deles.',
      'Lead fora do perfil ideal ou com faturamento abaixo de R$ 50 mil por mês — a linha para esse nível ainda não está definida no catálogo.',
      'Qualquer condição única diferente da padrão (quem define e qual é a condição vigente é sempre o Alisson).',
      'Exclusividade de segmento na cidade.',
    ],
    nunca: [
      'Dar o preço na R1 ou antes do portão da solução ("não se vê sem?").',
      'Mostrar ao cliente o alvo ou o piso de negociação interno.',
      'Prometer resultado garantido ou pagamento condicionado a resultado: prometemos método, execução e mensuração.',
      'Baixar o preço mantendo a mesma entrega — só se reduz preço reduzindo entrega.',
      'Incluir verba de anúncios, comissões, taxas ou promoções nos valores (influenciador pago em publi: o valor já está dentro da proposta, não é à parte).',
      'Vender a linha Strategy (em construção) ou planos antigos (Plano de Implementação R$ 4.500, Central SCALE e PREMIUM) até a vigência deles ser confirmada.',
      'Dar a condição única a quem não decide na reunião.',
      'Citar nomes de clientes como prova social sem autorização explícita (ex.: Boteco do Belém, Sardina) — usar só "mais de 50 restaurantes atendidos", nunca "mais de 100 marcas".',
      'Comentar a estrutura societária da empresa (informação confidencial).',
      'Fazer o acordo dos 3 passos e depois dizer "não vim te vender nada".',
      'Perguntar "faz sentido?" na apresentação da solução — usar "o que você entendeu?".',
      'Inventar regra de contrato ou multa — usar o cartão "Prazo de contrato".',
    ],
  },

  frasesSoltas: [
    '"Hoje eu vim mais para bater um papo, entender um pouco mais sobre seus restaurantes e seus negócios." (Rodney, 07/12)',
    '"No final a gente gosta de fazer uma consultoria, é gratuita, não vou cobrar nada." (Rodney, 07/12)',
    '"Isso aqui é seu, a gente não está cobrando nada por isso." (Marcelo, 07/12)',
    '"Eu não gosto de mandar proposta, eu gosto de apresentar e te explicar certinho." (Rodney, 07/12)',
    '"O nosso projeto é muito personalizado para cada cliente. Eu desenho um projeto para cada tipo de cliente." (Marcelo, 07/12)',
    '"A parte de mídia é consequência. O que traz retorno é a estratégia e o sistema de recorrência." (Marcelo, 07/12)',
    '"Restaurante vive de recorrência, não só de cliente novo." (resumo do treinamento de 11/11)',
    'Prova social: mais de 50 restaurantes, mais de R$ 3 milhões investidos em mídia, mais de R$ 20 milhões gerados.',
    'Caso do CMV: restaurante self-service que ganhou R$ 20 mil por mês só corrigindo o CMV, sem nova estratégia de marketing.',
    'Caso do sushi de Belo Horizonte: de R$ 19 mil para R$ 31 mil, com projeção de R$ 60 mil, começando pelo marketplace e migrando a base para o canal próprio (atualizar os números antes de usar).',
    '"O que você entendeu?" no lugar de "faz sentido?".',
    '"Você se vê sem isso?" como pergunta de portão da Solução.',
    '"Você me disse que a decisão era tua."',
    '"Vale ou não vale?" depois do cálculo de retorno.',
    '"Você bate o martelo na hora?"',
    'Argumento de investimento: R$ 6.000 por mês são R$ 72.000 por ano, para um restaurante que já paga até R$ 7.000 por mês só de taxa de marketplace.',
    '[A CONFIRMAR a redação exata] Convite para a R2: "Agora que entendemos o seu cenário, vamos avançar?" — evitar "faz sentido avançarmos?".',
  ],

  notas: {
    errosComuns: [
      'Aplicar a metodologia errada: SPIN para dor de receita e GPCTBA para dor de economia (é o contrário).',
      'Pular para a solução antes de o lead sentir a dor.',
      'Não fazer as perguntas de Implicação e de custo e impacto.',
      'Apresentar proposta para quem não decide.',
      'Falar de orçamento na abertura (em vez de no Pitch 01).',
      'Monólogo: fazer o lead assistir uma apresentação em vez de falar.',
      'Não registrar as frases exatas do lead (elas voltam na devolutiva e na quebra de objeção).',
      'Confundir interesse com urgência.',
      'Sair da call sem próximo passo marcado.',
      'Usar o framework de forma robótica, como questionário.',
      'Dar tarefas gratuitas demais na Análise ao vivo — valor percebido sobe, mas a necessidade de contratar cai.',
    ],
    aprendizados: [
      'Prova social deve ser segmentada por nicho (self-service, boteco, hamburgueria).',
      'Duas telas ajudam a ver as anotações do cliente e a apresentação ao mesmo tempo.',
      'Movimentar o card no DM Hub só depois de a reunião ter acontecido, anotando as dores com as palavras do lead.',
      'A abertura "não vim te vender nada" enfraquece o acordo dos 3 passos e a etapa de valores no fim — evitar essa frase.',
      'Quando o lead pede propostas separadas por frente (ex.: iFood, Google, automação), confirmar se são projetos independentes ou um plano em etapas antes de montar.',
      'Em nenhuma das calls de referência (07/12) apareceu medição formal de urgência/comprometimento — reforçar essa pergunta no Pitch 01.',
    ],
  },
}

/** O roteiro salvo, com o seed cobrindo o que faltar. */
export function roteiroEfetivo(salvo?: Partial<RoteiroCloser> | null): RoteiroCloser {
  return {
    fases: salvo?.fases?.length ? salvo.fases : ROTEIRO_SEED.fases,
    objecoes: salvo?.objecoes?.length ? salvo.objecoes : ROTEIRO_SEED.objecoes,
    concessoes: salvo?.concessoes ? { ...ROTEIRO_SEED.concessoes, ...salvo.concessoes } : ROTEIRO_SEED.concessoes,
    frasesSoltas: salvo?.frasesSoltas?.length ? salvo.frasesSoltas : ROTEIRO_SEED.frasesSoltas,
    notas: salvo?.notas ? { ...ROTEIRO_SEED.notas, ...salvo.notas } : ROTEIRO_SEED.notas,
  }
}

const norm = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()

/** Busca nos cartões por título, frase, explicação ou resposta. */
export function filtrarObjecoes(cartoes: CartaoObjecao[], termo: string): CartaoObjecao[] {
  const t = norm(termo.trim())
  if (!t) return cartoes
  return cartoes.filter((c) => norm([c.titulo, ...c.frases, c.porTras, ...c.resposta, c.pergunta].join(' ')).includes(t))
}

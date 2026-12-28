/**
 * Módulo Comercial — catálogo, linhas e a engine de preços das propostas.
 *
 * Fontes da verdade: a "tabela de serviços da Sua Agência" (planilha,
 * abas Serviços e Linhas) e o gerador de propostas que rodava via artifact.
 * Os seeds são o padrão de fábrica; o que a equipe editar vive em
 * `commercial_docs` (coleções `servicos` / `linhas`, ver ./docs.ts) e SOBREPÕE o seed por
 * id (item com `arquivado: true` some das listas sem apagar o seed).
 *
 * ARQUITETURA (v2, 2026-08-10): a linha é COMPOSTA DE SERVIÇOS. Cada item da
 * linha aponta para um serviço do catálogo (`servicoId`) ou é um ajuste de
 * escopo livre (ex.: "4 posts/semana"). Disso sai tudo: o preço, os módulos
 * ativos, os bullets do deck e a ancoragem. Não há mais nada hardcoded por
 * id de linha — criar uma linha nova é só compor serviços.
 *
 * Regras de preço herdadas do gerador:
 *  - preço/mês = base ± itens alterados em relação ao padrão da linha;
 *  - TCV = preço × meses (projeto tem preço fechado);
 *  - à vista (PIX) = 15% sobre a TABELA, opcional por proposta (as anteriores a dez/2026 guardam 20%)
 *    (não acumula com concessão de banda);
 *  - cartão sem juros = meses + 2 parcelas; projeto = 6;
 *  - ancoragem = soma dos serviços ativos no período.
 */

// ---------------------------------------------------------------------------
// Serviços (catálogo)
// ---------------------------------------------------------------------------

export type CategoriaServico = 'base' | 'primario' | 'secundario'

/** Como o valor isolado se multiplica na ancoragem. */
export type Cobranca = 'mensal' | 'unico' | 'producao'

export interface Servico {
  id: string
  ordem: number
  categoria: CategoriaServico
  sigla?: string
  /** Nome simples, para a equipe. */
  nome: string
  /** Nome que o cliente lê na ancoragem. Vazio = usa `nome`. */
  nomeApresentacao?: string
  entregaveis: string
  variacoes?: string
  /** Valor isolado da Sua Agência (âncora padrão em todas as propostas), em R$. null = a precificar. */
  valorIdeal: number | null
  valorMinimo: number | null
  cobranca?: Cobranca
  custoDireto?: string
  margem?: string
  equipe?: string
  observacoes?: string
  /** Fora das listas e do gerador, sem apagar o padrão de fábrica. */
  arquivado?: boolean
  /** Pilar do deck em que os bullets entram (2 = execução, 3 = mensuração). */
  pilar?: 2 | 3
  /** Bullets de venda no deck (aceita <b>). */
  bullets?: string[]
  /** Bullets que este serviço acrescenta ao pilar 1 (onboarding). */
  bulletsOnboarding?: string[]
  /** Rótulo curto no resumo da oferta ("Conteúdo", "Tráfego"…). */
  resumo?: string
  [key: string]: any
}

export const SERVICOS_SEED: Servico[] = [
  {
    id: 'estrategia', ordem: 0, categoria: 'base', sigla: 'E',
    nome: 'Estratégia',
    nomeApresentacao: 'Metodologia, estratégia de crescimento para restaurantes e acompanhamento',
    entregaveis: 'Diagnóstico pelo Método (nível + lacunas), estratégia de crescimento, priorização, consultoria mensal.',
    variacoes: 'Embutida em todas as linhas (não é linha de serviço); isolada vira a linha Strategy.',
    valorIdeal: 3000, valorMinimo: null, cobranca: 'mensal',
    custoDireto: 'Rateio estrategista + direção (Alisson)',
    equipe: 'Estrategista (tático) + direção Alisson',
    observacoes: 'Valor isolado definido pelo Alisson em dez/2026.',
    pilar: 3, bullets: [], resumo: 'Estratégia e consultoria',
  },
  {
    id: 'cmv', ordem: 0.5, categoria: 'base',
    nome: 'Consultoria de CMV',
    nomeApresentacao: 'Consultoria de CMV: levantamento de custos, cálculo do CMV e precificação',
    entregaveis: 'Levantamento de custos e fornecedores; cálculo do CMV; DNA da empresa (custos fixos e variáveis sobre o faturamento); preço de venda calculado com a margem de lucro desejada.',
    variacoes: 'Projeto de entrada (Método Umami).',
    valorIdeal: 1500, valorMinimo: null, cobranca: 'unico',
    equipe: 'Estrategista (tático) + direção Alisson',
    observacoes: 'Criado para o Acelerador de Vendas (Método Umami), dez/2026.',
    bulletsOnboarding: ['<b>Consultoria de CMV</b>: levantamento de custos e fornecedores, cálculo do CMV, DNA da empresa e preço de venda com a margem desejada'],
    resumo: 'CMV',
  },
  {
    id: 'sm', ordem: 1, categoria: 'primario', sigla: 'SM',
    nome: 'Social Media',
    nomeApresentacao: 'Estratégia e gestão de conteúdo humanizado',
    entregaveis: 'Estratégia e linha editorial; funil de conteúdo; 4 posts/semana (90% vídeo humanizado); stories 5x/semana; roteiro e postagem.',
    variacoes: 'Escopo enxuto (3 posts/sem) reduz preço. Edição e design são um serviço à parte.',
    valorIdeal: 3500, valorMinimo: 3000, cobranca: 'mensal',
    custoDireto: '~R$ 550–650/cliente/mês', margem: '~86–88%',
    equipe: 'Social media (1:6–12 na largada; meta ≥10)',
    observacoes: 'NOVO — piloto 90 dias; ratio e custo real em validação.',
    pilar: 2,
    bullets: [
      '<b>Stories</b> 5x por semana em sequências padronizadas',
      'Roteiro e postagem — gestão completa',
    ],
    bulletsOnboarding: ['<b>Linha editorial</b> e cronograma de conteúdo inicial'],
    resumo: 'Conteúdo',
  },
  {
    id: 'tp', ordem: 2, categoria: 'primario', sigla: 'TM',
    nome: 'Tráfego Meta',
    nomeApresentacao: 'Funil de atração de clientes através do Tráfego Pago no Meta',
    entregaveis: 'Estratégia e funil de captação; gestão de Meta Ads; criação e otimização de campanhas.',
    variacoes: 'Google e criativos são serviços à parte.',
    valorIdeal: 2500, valorMinimo: 2000, cobranca: 'mensal',
    custoDireto: '~R$ 450–550/cliente/mês', margem: '~84–87%',
    equipe: 'Gestores de tráfego (1:15–20) + head de tráfego',
    observacoes: '',
    pilar: 2,
    bullets: [
      '<b>Funil de aquisição</b> de clientes no Meta Ads',
      'Otimização contínua orientada à conversão',
    ],
    resumo: 'Tráfego Meta',
  },
  {
    id: 'crm', ordem: 3, categoria: 'primario', sigla: 'CRM',
    nome: 'CRM — Retenção',
    nomeApresentacao: 'Estratégias para retenção de clientes e comunicação via WhatsApp',
    entregaveis: 'Automações (pós-visita, reativação, aniversários, dias ociosos); até 3 campanhas de WhatsApp/mês.',
    variacoes: 'Disparos: R$ 0,30/envio.',
    valorIdeal: 500, valorMinimo: 500, cobranca: 'mensal',
    custoDireto: '~R$ 220–280/cliente/mês', margem: '~72–78%',
    equipe: 'Analista de CRM (1:15–20+)',
    observacoes: '',
    pilar: 3,
    bullets: [
      '<b>Automações</b> de pós-visita, reativação, aniversários e dias ociosos',
      'Campanhas de disparo no WhatsApp — até 3 por mês',
      'Sistema completo de fidelização do consumidor',
    ],
    resumo: 'Retenção',
  },
  {
    id: 'cp', ordem: 4, categoria: 'primario', sigla: 'CP',
    nome: 'Captação',
    nomeApresentacao: 'Produção de fotos e vídeos profissionais no local',
    entregaveis: 'Produção de fotos e vídeos no local; todos os takes ficam com o cliente.',
    variacoes: 'Executor: influenciador parceiro (preferencial) ou videomaker homologado.',
    valorIdeal: 1500, valorMinimo: 1500, cobranca: 'mensal',
    custoDireto: 'R$ 800 (influenciador) a R$ 1.500 (videomaker)', margem: '~40–68%',
    equipe: 'Rede de parceiros homologados',
    observacoes: 'NOVO — entra após validação do SM (T2).',
    pilar: 2,
    bullets: ['<b>Captação profissional no local</b> — todos os takes ficam com você'],
    resumo: 'Captação',
  },
  {
    id: 'gmn', ordem: 5, categoria: 'secundario',
    nome: 'Google Meu Negócio',
    nomeApresentacao: 'Otimização do posicionamento em pesquisas orgânicas de IA e Google',
    entregaveis: 'Auditoria e otimização completa do perfil; gestão contínua como canal de presença.',
    variacoes: 'Otimização única (padrão) · gestão contínua nas linhas.',
    valorIdeal: 800, valorMinimo: 597, cobranca: 'mensal',
    custoDireto: '~R$ 100–150', margem: '~81–87%',
    equipe: 'CS interno com ferramenta própria',
    observacoes: 'Ratificado 09/ago.',
    pilar: 2,
    bullets: ['<b>Google Meu Negócio</b> otimizado e gerido como canal de presença'],
    resumo: 'Google Meu Negócio',
  },
  {
    id: 'ifood', ordem: 6, categoria: 'secundario',
    nome: 'iFood / 99',
    nomeApresentacao: 'Análise e otimização completa do iFood feita por especialista',
    entregaveis: 'Análise completa da loja por especialista terceirizado; plano de otimização.',
    variacoes: 'O 99 entra junto, com o mesmo valor de ancoragem.',
    valorIdeal: 1500, valorMinimo: 1500, cobranca: 'unico',
    custoDireto: 'R$ 700 (iFood) · R$ 1.000 (99)', margem: '53% · 50% · combo ≥40%',
    equipe: 'Parceiro especialista terceirizado (Edu)',
    observacoes: 'Sem banda: o custo é terceirizado. Ratificado 09/ago.',
    pilar: 2,
    bullets: ['<b>Otimização do iFood</b> com especialista dedicado'],
    resumo: 'Delivery',
  },
  {
    id: 'agente-ia', ordem: 7, categoria: 'secundario',
    nome: 'Agente de IA (WhatsApp/Instagram)',
    entregaveis: 'Criação e configuração do agente no CRM; fluxos de atendimento.',
    variacoes: 'Implantação única + manutenção recorrente.',
    valorIdeal: 1000, valorMinimo: null, cobranca: 'unico',
    custoDireto: '~R$ 200–300 (setup) + ~R$ 50/mês', margem: '~75%',
    equipe: 'Analista de CRM',
    observacoes: 'R$ 1.000 implantação + R$ 200/mês manutenção; implantação isentável como bônus.',
    pilar: 3,
    bullets: ['<b>Agente de IA</b> respondendo no WhatsApp e no Instagram'],
    resumo: 'Agente IA',
  },
  {
    id: 'edicao', ordem: 8, categoria: 'secundario', sigla: 'ED',
    nome: 'Edição de vídeos e design',
    nomeApresentacao: 'Edição de vídeos e design de posts em formatos validados para restaurantes',
    entregaveis: 'Edição de vídeos, design de posts e criativos para anúncios.',
    variacoes: 'Unitária R$ 150/vídeo (mín. R$ 100) · pacote mensal de 8: R$ 997.',
    valorIdeal: 1000, valorMinimo: null, cobranca: 'mensal',
    custoDireto: '~R$ 40–60/vídeo', margem: '~55–70%',
    equipe: 'Editor interno · overflow com parceiros',
    observacoes: 'Inclui os criativos de anúncio (dez/2026).',
    pilar: 2,
    bullets: ['<b>Edição de vídeos e design</b> em formatos validados para restaurantes'],
    resumo: 'Edição',
  },
  {
    id: 'tp-google', ordem: 2.5, categoria: 'primario', sigla: 'TG',
    nome: 'Tráfego Google',
    nomeApresentacao: 'Captação intencional de clientes através de anúncios no Google',
    entregaveis: 'Gestão de Google Ads; criação e otimização de campanhas.',
    valorIdeal: 1500, valorMinimo: null, cobranca: 'mensal',
    equipe: 'Gestores de tráfego',
    pilar: 2, bullets: ['<b>Captação intencional</b> de clientes no Google Ads'], resumo: 'Tráfego Google',
  },
  {
    id: 'crm-impl', ordem: 2.8, categoria: 'primario', sigla: 'CRM',
    nome: 'Implementação CRM',
    nomeApresentacao: 'Implementação de ferramentas para coleta de dados e links digitais',
    entregaveis: 'Implantação da plataforma; links digitais; captação integrada de dados.',
    valorIdeal: 1000, valorMinimo: null, cobranca: 'mensal',
    equipe: 'Analista de CRM',
    pilar: 3,
    bullets: [
      '<b>CRM completo</b> para gestão da base de clientes',
      'Coleta integrada de dados (salão, reservas, delivery e redes)',
    ],
    resumo: 'CRM',
  },
  {
    id: 'zesto', ordem: 9, categoria: 'secundario',
    nome: 'Zesto',
    nomeApresentacao: 'Implementação e acesso à plataforma de vendas Zesto',
    entregaveis: 'Implementação e acesso à plataforma de vendas Zesto.',
    valorIdeal: 1000, valorMinimo: null, cobranca: 'unico',
    pilar: 2, bullets: ['<b>Plataforma de vendas Zesto</b> implementada'], resumo: 'Zesto',
  },
  {
    id: 'publi', ordem: 10, categoria: 'secundario',
    nome: 'Publi Porto Dicas',
    nomeApresentacao: 'Publi no perfil Porto Dicas, maior influenciador gastronômico do RS',
    entregaveis: 'Vídeo postado no perfil do Porto Dicas; material bruto para o cliente; uso de imagem para anúncio.',
    valorIdeal: 4000, valorMinimo: null, cobranca: 'unico',
    pilar: 2, bullets: ['<b>Vídeo no perfil do Porto Dicas</b>, com material bruto e uso de imagem para anúncio'], resumo: 'Publi',
  },
  {
    id: 'mkt1', ordem: 11, categoria: 'secundario',
    nome: 'Gestão de Marketplace',
    nomeApresentacao: 'Gestão de marketplace: engenharia de cardápio, administração e acompanhamento de promoções e campanhas',
    entregaveis: 'Engenharia de cardápio aplicada ao marketplace; administração contínua da loja; acompanhamento de promoções e campanhas do canal.',
    variacoes: '1º canal (iFood, 99Food ou Keeta). Cada canal adicional entra como item à parte.',
    valorIdeal: 1000, valorMinimo: null, cobranca: 'mensal',
    equipe: 'Time de marketplace',
    observacoes: 'Diferente da otimização única feita pelo parceiro terceirizado (serviço "ifood"): aqui é gestão recorrente, mês a mês, pela própria Sua Agência.',
    pilar: 2,
    bullets: ['<b>Gestão de marketplace</b>: engenharia de cardápio, administração e acompanhamento de promoções e campanhas'],
    resumo: 'Marketplace',
  },
  {
    id: 'mkt2', ordem: 11.1, categoria: 'secundario',
    nome: '2º marketplace',
    nomeApresentacao: 'Gestão do 2º canal de marketplace',
    entregaveis: 'Mesma gestão de marketplace, estendida a um segundo canal.',
    valorIdeal: 800, valorMinimo: null, cobranca: 'mensal',
    equipe: 'Time de marketplace',
    pilar: 2,
    bullets: ['<b>2º canal de marketplace</b> gerido junto com o primeiro'],
    resumo: '2º marketplace',
  },
  {
    id: 'mkt3', ordem: 11.2, categoria: 'secundario',
    nome: '3º marketplace',
    nomeApresentacao: 'Gestão do 3º canal de marketplace',
    entregaveis: 'Mesma gestão de marketplace, estendida a um terceiro canal.',
    valorIdeal: 600, valorMinimo: null, cobranca: 'mensal',
    equipe: 'Time de marketplace',
    pilar: 2,
    bullets: ['<b>3º canal de marketplace</b> gerido junto com os outros dois'],
    resumo: '3º marketplace',
  },
]

// ---------------------------------------------------------------------------
// Linhas de serviço (planos) — compostas a partir dos serviços
// ---------------------------------------------------------------------------

/** Um item da composição da linha. */
export interface ItemLinha {
  /** Chave do estado ligado/desligado da proposta. */
  id: string
  /** Serviço do catálogo que este item liga (vazio = ajuste de escopo puro). */
  servicoId?: string
  /** Como aparece no chip de negociação. */
  rotulo: string
  /** fixo = sempre entra · padrao = entra e pode sair · opcional = pode entrar. */
  tipo: 'fixo' | 'padrao' | 'opcional'
  /** Variação no preço quando sai (padrão) ou entra (opcional). */
  delta: number
  /** Sobrepõe o valor de ancoragem do serviço quando este item está ligado. */
  ancora?: number
  /** Sobrepõe o rótulo do serviço na tabela de investimento (ex.: escopo mais amplo nesta linha). */
  rotuloServico?: string
  /** Condição extra na página de condições, só quando este item está ligado. */
  condicaoExtra?: string
  /** Bullets no deck quando ligado (some quando desligado). */
  bulletsOn?: string[]
  /** Bullets no deck quando desligado (o escopo reduzido). */
  bulletsOff?: string[]
  /** Troca os bullets do catálogo nesta linha (ex.: implementação em vez de gestão). */
  bulletsServico?: string[]
  /** Quanto o item soma no `precoSeparado` da linha quando ligado. */
  deltaSeparado?: number
  /** Liga e desliga junto com outro item (id) e não vira chip de negociação. */
  acompanha?: string
}

export interface LinhaServico {
  id: string
  ordem: number
  nome: string
  nivelAlvo: string
  promessa: string
  /** Preço de tabela por mês (ou fechado, se projeto). */
  base: number
  /** Bandas de negociação — NUNCA vão para o deck; só orientam a equipe. */
  alvo: number | null
  piso: number | null
  /** Linha de Entrada ou Linha Principal (sem o campo = principal). */
  grupo?: 'entrada' | 'principal'
  /** Oferta conjunta: quanto custariam os planos contratados um a um ("de"). */
  precoSeparado?: number
  /** Bônus da proposta, carimbados em `linhasParaProposta` (sem o campo = o padrão do código). */
  bonus?: Bonus[]
  /** Oferta conjunta: ids das linhas que ela junta (o deck mostra cada uma e compara). */
  componentes?: string[]
  /** Oferta conjunta: as linhas de `componentes`, carimbadas em `linhasParaProposta` (vão no snapshot). */
  planosDaOferta?: LinhaServico[]
  /**
   * Desconto DESTA proposta (não é da linha): carimbado pelo gerador na linha
   * da proposta para seguir no snapshot. `precoFinal` vence `descontoPct`.
   */
  ajuste?: AjustePreco
  /** Desconto do à vista no PIX, em %. Carimbado em `linhasParaProposta`; sem o campo = 20, o das propostas antigas. */
  descontoPix?: number
  /** Ancoragem com o valor mensal de cada serviço × meses. Carimbado junto com o desconto. */
  ancoragemMensal?: boolean
  projeto?: boolean
  duracaoTexto?: string
  /** Projeto: quantos meses dos serviços mensais entram na ancoragem (sem o campo = 1). */
  mesesAncoragem?: number
  meses: number[]
  verbaMinima: number
  /** A composição: serviços e ajustes de escopo. */
  itens: ItemLinha[]
  /** Bullets fixos do pilar 1 e 4 (editáveis por linha). */
  bulletsOnboarding?: string[]
  bulletsAcompanhamento?: string[]
  bulletsMensuracao?: string[]
  observacoes?: string
  arquivado?: boolean
  /** Legado: composição em texto livre, antes de virar itens. */
  composicao?: string
  [key: string]: any
}

/** Desconto da proposta: um % sobre a tabela ou o valor total combinado. */
export interface AjustePreco {
  descontoPct?: number
  /** Investimento total combinado (o projeto inteiro, ou o contrato inteiro na mensal). */
  precoFinal?: number
}

export const BULLETS_ONBOARDING_PADRAO = [
  '<b>Diagnóstico 360º</b> do negócio (onboarding, briefing e entrega)',
  '<b>Estratégia de crescimento</b> e definição de prioridades',
  'Posicionamento e diferenciação',
  'Cardápio, ofertas e margem',
  'Ocupação inteligente e experiência',
]

/** Onboarding padrão do Método Umami, com a sequência IRRA. Usado nas linhas Acelerador, Performance, Growth e Scale. */
export const BULLETS_ONBOARDING_UMAMI = [
  '<b>Diagnóstico 360º</b> do negócio (onboarding, briefing e devolutiva)',
  '<b>Estratégia de crescimento</b> e definição de prioridades',
  'Posicionamento e diferenciação',
  '<b>Cardápio, ofertas e margem</b>, com a sequência IRRA (isca, estrelas e âncora)',
  'Ocupação inteligente do salão e experiência do cliente',
]

export const BULLETS_MENSURACAO_PADRAO = [
  '<b>Dashboards</b> em tempo real de marketing e vendas',
  'Análise de ROI e impacto direto no faturamento',
  'Otimização contínua baseada em dados',
]

export const BULLETS_ACOMPANHAMENTO_PADRAO = [
  '<b>Consultoria mensal</b> com foco em decisão e crescimento',
  'Sprints de prioridade nas maiores alavancas do negócio',
  '<b>Grupo exclusivo no WhatsApp</b> com contato direto com toda a equipe',
  'Ajustes estratégicos contínuos',
  '<b>Evolução</b> dentro da Jornada Sua Agência (Método Umami)',
]

/** Bônus padrão do Método Umami. Usado nas linhas Acelerador de Vendas e Acelerador Full. */
export const BONUS_UMAMI: Bonus[] = [
  { t: 'Consultoria mensal', d: 'Focada em decisão e crescimento.' },
  { t: 'Sprints de prioridade', d: 'Nas maiores alavancas do negócio.' },
  { t: 'Grupo exclusivo no WhatsApp', d: 'Contato direto com a equipe.' },
  { t: 'Ajustes estratégicos', d: 'Contínuos, conforme o projeto evolui.' },
  { t: 'Acesso ao Método Umami', d: 'Diagnóstico e implantação inicial do método.' },
  { t: 'Método de Conteúdo Sua Agência', d: 'O sistema de conteúdo da Sua Agência.' },
  { t: 'Evolução', d: 'Dentro da Jornada Sua Agência (Método Umami).' },
  { t: 'Sistema de precificação Sua Agência', d: 'Estruturação das fichas técnicas dos pratos e atualização do custo a cada mudança de insumo.' },
]

/** Some ao "O que está incluído" só enquanto a Gestão de Marketplace (item mkt1) está ativa. */
const BULLETS_MKT1_ON = [
  '<b>Gestão de Cardápio Próprio</b> inclusa, sem custo adicional',
]

/**
 * O que a Direção Estratégica entrega — o conteúdo da faixa global da
 * projeção, que é apresentada ao cliente.
 *
 * Existe para a proposta não parecer uma lista de execução: antes das
 * ferramentas, o que se vende é a capacidade de decidir o que fazer. Fala a
 * mesma língua dos BULLETS_* acima de propósito (Diagnóstico 360º, sprints,
 * Jornada Sua Agência) — é a voz que o deck e o documento já usam.
 */
export const DIRECAO_ESTRATEGICA: { titulo: string; itens: string[] }[] = [
  {
    titulo: 'Diagnóstico e mercado',
    itens: [
      'Diagnóstico 360º do negócio — nível e lacunas',
      'Análise de mercado e concorrência local',
      'Estudo de sazonalidade do segmento',
      'Posicionamento e diferenciação',
    ],
  },
  {
    titulo: 'Planejamento e projeção',
    itens: [
      'Projeção de crescimento por alavanca',
      'Planejamento de marketing e prioridades',
      'Cardápio, ofertas e margem',
      'Ocupação inteligente e experiência',
    ],
  },
  {
    titulo: 'Consultoria e evolução',
    itens: [
      'Consultoria mensal com foco em decisão',
      'Sprints de prioridade nas maiores alavancas',
      'Direcionamento de atendimento, salão e delivery',
      'Evolução na Jornada Sua Agência (Método Umami)',
    ],
  },
]

/**
 * A credencial que sustenta a direção — o "por que a nossa leitura vale".
 * CONFIRA os números antes de apresentar: é afirmação sobre a agência, não
 * dado do sistema.
 */
export const CREDENCIAL_ESTRATEGICA = [
  'Especialistas em restaurantes e comércio local',
  'Método Umami validado',
  'Estrategistas e direção da Sua Agência',
]

// Nos projetos de entrada o serviço é implementação, não gestão contínua: estes
// textos entram no lugar dos bullets do catálogo.
const BULLETS_DISPARO_INICIAL = ['<b>Disparo inicial</b> no WhatsApp para gerar retenção']
const BULLETS_GMN_PROJETO = ['<b>Google Meu Negócio</b> otimizado']
const BULLETS_SOCIAL_PROJETO = [
  '<b>Organização do perfil</b> nas redes sociais',
  '<b>12 posts prontos</b> para você publicar: 6 vídeos editados e 6 fotos',
]

export const LINHAS_SEED: LinhaServico[] = [
  // ---- Linha de Entrada: projetos de 45 a 60 dias, faturamento até 80 mil ----
  {
    id: 'acelerador', ordem: 1, grupo: 'entrada', nome: 'Acelerador de Vendas', nivelAlvo: 'Faturamento de R$ 50 a R$ 100 mil/mês',
    promessa: 'Arrumar a casa, atrair pedidos e construir a recompra: a base do Método Umami aplicada ao seu restaurante em 45 a 60 dias.',
    base: 5000, alvo: null, piso: null,
    descontoPix: 15,
    projeto: true, duracaoTexto: '45 A 60 DIAS', mesesAncoragem: 2, meses: [2], verbaMinima: 0,
    bulletsOnboarding: BULLETS_ONBOARDING_UMAMI,
    itens: [
      { id: 'estrategia', servicoId: 'estrategia', rotulo: 'Direção estratégica', tipo: 'fixo', delta: 0 },
      { id: 'cmv', servicoId: 'cmv', rotulo: 'Consultoria de CMV', tipo: 'fixo', delta: 0 },
      { id: 'crm-impl', servicoId: 'crm-impl', rotulo: 'CRM (implementação)', tipo: 'fixo', delta: 0 },
      { id: 'crm', servicoId: 'crm', rotulo: 'CRM (disparo inicial)', tipo: 'fixo', delta: 0, bulletsServico: BULLETS_DISPARO_INICIAL },
      {
        id: 'gmn', servicoId: 'gmn', rotulo: 'Google Meu Negócio', tipo: 'fixo', delta: 0,
        bulletsServico: [
          '<b>Google Meu Negócio</b> otimizado',
          'Posicionamento em buscas orgânicas do Google e de IA',
          'Link digital único e ferramentas de coleta de dados',
        ],
      },
      {
        id: 'ifood', servicoId: 'ifood', rotulo: 'Otimização iFood / 99 / Keeta', tipo: 'opcional', delta: 1500,
        ancora: 2200, rotuloServico: 'Otimização completa de iFood, 99Food e Keeta feita por especialista',
        condicaoExtra: 'Comissões das plataformas, taxas de entrega e investimento em promoções ficam fora do valor.',
        bulletsOn: [
          '<b>Análise completa da loja</b> em cada plataforma: nome, descrição, categoria, capa, pedido mínimo, horários, tempo de preparo e indicadores (nota, cancelamento, chamados)',
          'Reposicionamento de busca: nome e descrição da loja e dos produtos alinhados ao que o cliente pesquisa',
          '<b>Engenharia de cardápio</b> no padrão Umami: nomes e descrições padronizados, fotos, categorias com poucos itens, lista "Bom e Barato" e produtos isca, estrela e âncora (IRRA)',
          'Segunda tela (complementos) desenhada para elevar o ticket sem pesar na primeira tela',
          'Estratégia de promoções com conta feita: campanha inteligente, entrega grátis com teto, cupons e Hits, sempre com a margem calculada junto com você',
          'Leitura do financeiro: repasses, pedidos negativos e diferença entre vendas e valor recebido',
          'Mesmo cardápio e preços alinhados entre as plataformas e o cardápio digital próprio',
          'Rotina de acompanhamento: avaliações, ranking e ajustes mensais',
        ],
      },
      {
        id: 'zesto', servicoId: 'zesto', rotulo: 'Zesto (3 meses)', tipo: 'opcional', delta: 600,
        condicaoExtra: 'Após os 3 meses grátis, o Zesto segue na mensalidade padrão da plataforma (valor a confirmar).',
        bulletsOn: [
          '<b>Implementação do Zesto</b>: cardápio digital próprio, com a engenharia de cardápio Umami aplicada',
          '3 meses de acesso grátis à plataforma',
          'Link único para bio do Instagram, Google Meu Negócio e WhatsApp, apontando para o canal próprio',
          'Preços do cardápio próprio alinhados aos dos marketplaces para não perder a confiança do cliente',
          'Pedidos do canal próprio alimentando o CRM e os disparos de WhatsApp de retenção',
        ],
      },
    ],
    bonus: BONUS_UMAMI,
    observacoes: 'Plano de Implementação do Método Umami. iFood/99/Keeta e Zesto entram como opcionais pra formar os 3 níveis (5.000 / 6.500 / 7.100). Keeta e 99Food: só prometer onde a equipe consegue entregar. Mensalidade do Zesto após os 3 meses grátis: confirmar com o Alisson (hoje mostra "valor a confirmar" na condição).',
  },
  {
    id: 'acelerador-local', ordem: 1.1, grupo: 'entrada', nome: 'Acelerador de Conteúdo', nivelAlvo: 'Faturamento até R$ 80 mil/mês',
    promessa: 'Estruturar a presença do restaurante nas redes: estratégia, perfil organizado e o primeiro mês de conteúdo pronto.',
    base: 6000, alvo: null, piso: null,
    projeto: true, duracaoTexto: '45 A 60 DIAS', mesesAncoragem: 2, meses: [2], verbaMinima: 0,
    bonus: BONUS_UMAMI,
    itens: [
      { id: 'estrategia', servicoId: 'estrategia', rotulo: 'Direção estratégica', tipo: 'fixo', delta: 0 },
      { id: 'sm', servicoId: 'sm', rotulo: 'Social media (implementação)', tipo: 'fixo', delta: 0, bulletsServico: BULLETS_SOCIAL_PROJETO },
      { id: 'edicao', servicoId: 'edicao', rotulo: 'Edição e design', tipo: 'fixo', delta: 0 },
      { id: 'cp', servicoId: 'cp', rotulo: 'Captação', tipo: 'fixo', delta: 0 },
      { id: 'publi', servicoId: 'publi', rotulo: 'Publi Porto Dicas', tipo: 'opcional', delta: 2000 },
    ],
    observacoes: 'Social media é implementação, não gestão: 12 posts entregues prontos (6 vídeos + 6 fotos) e quem posta é o cliente.',
  },
  {
    id: 'acelerador-conjunto', ordem: 1.2, grupo: 'entrada', nome: 'Acelerador Full', nivelAlvo: 'Faturamento até R$ 80 mil/mês',
    promessa: 'A estruturação completa: dados, presença e conteúdo construídos juntos, em um só projeto.',
    base: 8500, alvo: null, piso: null, precoSeparado: 11000, componentes: ['acelerador', 'acelerador-local'],
    projeto: true, duracaoTexto: '45 A 60 DIAS', mesesAncoragem: 2, meses: [2], verbaMinima: 0,
    bulletsOnboarding: BULLETS_ONBOARDING_UMAMI,
    bonus: BONUS_UMAMI,
    itens: [
      { id: 'estrategia', servicoId: 'estrategia', rotulo: 'Direção estratégica', tipo: 'fixo', delta: 0 },
      { id: 'crm-impl', servicoId: 'crm-impl', rotulo: 'CRM (implementação)', tipo: 'fixo', delta: 0 },
      { id: 'crm', servicoId: 'crm', rotulo: 'CRM (disparo inicial)', tipo: 'fixo', delta: 0, bulletsServico: BULLETS_DISPARO_INICIAL },
      { id: 'gmn', servicoId: 'gmn', rotulo: 'Google Meu Negócio', tipo: 'fixo', delta: 0, bulletsServico: BULLETS_GMN_PROJETO },
      { id: 'sm', servicoId: 'sm', rotulo: 'Social media (implementação)', tipo: 'fixo', delta: 0, bulletsServico: BULLETS_SOCIAL_PROJETO },
      { id: 'edicao', servicoId: 'edicao', rotulo: 'Edição e design', tipo: 'fixo', delta: 0 },
      { id: 'cp', servicoId: 'cp', rotulo: 'Captação', tipo: 'fixo', delta: 0 },
      { id: 'adicionais', rotulo: 'Com adicionais (iFood, Zesto e Publi)', tipo: 'opcional', delta: 2500, deltaSeparado: 3600 },
      { id: 'ifood', servicoId: 'ifood', rotulo: 'Otimização iFood / 99', tipo: 'opcional', delta: 0, acompanha: 'adicionais' },
      { id: 'zesto', servicoId: 'zesto', rotulo: 'Zesto (3 meses)', tipo: 'opcional', delta: 0, acompanha: 'adicionais' },
      { id: 'publi', servicoId: 'publi', rotulo: 'Publi Porto Dicas', tipo: 'opcional', delta: 0, acompanha: 'adicionais' },
    ],
    observacoes: 'Oferta conjunta: só base ou completa, sem adicional avulso. Negociação é por desconto.',
  },
  {
    id: 'social', ordem: 2, nome: 'Social', nivelAlvo: 'Níveis 2 a 4',
    promessa: 'Conteúdo que faz o cliente querer ir antes mesmo de decidir onde comer.',
    base: 4970, alvo: 4500, piso: 3500,
    meses: [4, 6, 12], verbaMinima: 0,
    bonus: BONUS_UMAMI,
    itens: [
      { id: 'estrategia', servicoId: 'estrategia', rotulo: 'Direção estratégica', tipo: 'fixo', delta: 0 },
      { id: 'sm', servicoId: 'sm', rotulo: 'Social media', tipo: 'fixo', delta: 0 },
      { id: 'edicao', servicoId: 'edicao', rotulo: 'Edição e design', tipo: 'fixo', delta: 0 },
      { id: 'gmn', servicoId: 'gmn', rotulo: 'Google Meu Negócio gerido', tipo: 'padrao', delta: -300 },
      { id: 'cp', servicoId: 'cp', rotulo: 'Captação bimestral no local', tipo: 'opcional', delta: 1500 },
      {
        id: 'posts4', rotulo: '4 posts/semana', tipo: 'padrao', delta: -600,
        bulletsOn: ['<b>4 posts por semana</b> com foco em vídeo humanizado'],
        bulletsOff: ['<b>3 posts por semana</b> com foco em vídeo humanizado'],
      },
      { id: 'mkt1', servicoId: 'mkt1', rotulo: 'Gestão de marketplace (1º canal)', tipo: 'opcional', delta: 1000, bulletsOn: BULLETS_MKT1_ON },
      { id: 'mkt2', servicoId: 'mkt2', rotulo: '2º marketplace', tipo: 'opcional', delta: 800 },
      { id: 'mkt3', servicoId: 'mkt3', rotulo: '3º marketplace', tipo: 'opcional', delta: 600 },
    ],
    observacoes: 'Base da jornada — 2ª posição de proposta.',
  },
  {
    id: 'marketplace', ordem: 2.5, nome: 'Marketplace', nivelAlvo: 'Restaurantes com canais de delivery ativos',
    promessa: 'Cardápio nos marketplaces otimizado, gerido e acompanhado de perto, sem abrir mão de margem — com o cardápio digital próprio incluso.',
    base: 1000, alvo: null, piso: null,
    meses: [4, 6, 12], verbaMinima: 0,
    bulletsOnboarding: BULLETS_ONBOARDING_UMAMI,
    bonus: BONUS_UMAMI,
    itens: [
      { id: 'estrategia', servicoId: 'estrategia', rotulo: 'Direção estratégica', tipo: 'fixo', delta: 0 },
      { id: 'mkt1', servicoId: 'mkt1', rotulo: 'Gestão de marketplace (1º canal)', tipo: 'fixo', delta: 0, bulletsOn: BULLETS_MKT1_ON },
      { id: 'mkt2', servicoId: 'mkt2', rotulo: '2º marketplace', tipo: 'opcional', delta: 800 },
      { id: 'mkt3', servicoId: 'mkt3', rotulo: '3º marketplace', tipo: 'opcional', delta: 600 },
    ],
    observacoes: 'Linha enxuta para quem quer só marketplace e cardápio próprio, sem tráfego/social. Cardápio próprio entra como bônus (sem cobrança à parte).',
  },
  {
    id: 'performance', ordem: 3, nome: 'Performance', nivelAlvo: 'Níveis 2 e 3',
    promessa: 'Demanda previsível nos canais onde o cliente decide onde comer — e uma base própria para não depender de anúncio para sempre.',
    base: 4470, alvo: 3970, piso: 2497,
    meses: [4, 6, 12], verbaMinima: 2000,
    bulletsOnboarding: BULLETS_ONBOARDING_UMAMI,
    bonus: BONUS_UMAMI,
    itens: [
      { id: 'estrategia', servicoId: 'estrategia', rotulo: 'Direção estratégica', tipo: 'fixo', delta: 0 },
      { id: 'tp', servicoId: 'tp', rotulo: 'Tráfego pago', tipo: 'fixo', delta: 0 },
      { id: 'crm', servicoId: 'crm', rotulo: 'CRM completo', tipo: 'padrao', delta: -970 },
      { id: 'crm-impl', servicoId: 'crm-impl', rotulo: 'Implementação do CRM', tipo: 'padrao', delta: 0, acompanha: 'crm' },
      { id: 'plat2', servicoId: 'tp-google', rotulo: 'Tráfego Google', tipo: 'padrao', delta: -500 },
      {
        id: 'criativos', servicoId: 'edicao', rotulo: 'Até 15 criativos/mês', tipo: 'padrao', delta: -500,
        bulletsOn: ['<b>Design de até 15 criativos</b> por mês'],
      },
      { id: 'mkt1', servicoId: 'mkt1', rotulo: 'Gestão de marketplace (1º canal)', tipo: 'opcional', delta: 1000, bulletsOn: BULLETS_MKT1_ON },
      { id: 'mkt2', servicoId: 'mkt2', rotulo: '2º marketplace', tipo: 'opcional', delta: 800 },
      { id: 'mkt3', servicoId: 'mkt3', rotulo: '3º marketplace', tipo: 'opcional', delta: 600 },
    ],
    observacoes: 'Para quem já tem conteúdo resolvido.',
  },
  {
    id: 'growth', ordem: 4, nome: 'Growth', nivelAlvo: 'Níveis 3 a 5',
    promessa: 'Conteúdo e tráfego trabalhando juntos, com base própria de clientes: a operação completa de crescimento.',
    base: 6970, alvo: 6470, piso: 5470,
    meses: [6, 12], verbaMinima: 2500,
    bulletsOnboarding: BULLETS_ONBOARDING_UMAMI,
    bonus: BONUS_UMAMI,
    itens: [
      { id: 'estrategia', servicoId: 'estrategia', rotulo: 'Direção estratégica', tipo: 'fixo', delta: 0 },
      { id: 'sm', servicoId: 'sm', rotulo: 'Social media', tipo: 'fixo', delta: 0 },
      { id: 'edicao', servicoId: 'edicao', rotulo: 'Edição e design', tipo: 'fixo', delta: 0 },
      { id: 'tp', servicoId: 'tp', rotulo: 'Tráfego pago', tipo: 'fixo', delta: 0 },
      { id: 'crm', servicoId: 'crm', rotulo: 'CRM completo', tipo: 'padrao', delta: -500 },
      { id: 'crm-impl', servicoId: 'crm-impl', rotulo: 'Implementação do CRM', tipo: 'padrao', delta: 0, acompanha: 'crm' },
      { id: 'gmn', servicoId: 'gmn', rotulo: 'Google Meu Negócio gerido', tipo: 'padrao', delta: -300 },
      {
        id: 'posts4', rotulo: '4 posts/semana', tipo: 'padrao', delta: -600,
        bulletsOn: ['<b>4 posts por semana</b> com foco em vídeo humanizado'],
        bulletsOff: ['<b>3 posts por semana</b> com foco em vídeo humanizado'],
      },
      { id: 'plat2', servicoId: 'tp-google', rotulo: 'Tráfego Google', tipo: 'padrao', delta: -500 },
      {
        id: 'criativos', servicoId: 'edicao', rotulo: 'Até 15 criativos/mês', tipo: 'padrao', delta: -500,
        bulletsOn: ['<b>Design de até 15 criativos</b> por mês'],
      },
      { id: 'mkt1', servicoId: 'mkt1', rotulo: 'Gestão de marketplace (1º canal)', tipo: 'opcional', delta: 1000, bulletsOn: BULLETS_MKT1_ON },
      { id: 'mkt2', servicoId: 'mkt2', rotulo: '2º marketplace', tipo: 'opcional', delta: 800 },
      { id: 'mkt3', servicoId: 'mkt3', rotulo: '3º marketplace', tipo: 'opcional', delta: 600 },
    ],
    observacoes: 'Linha-destino do upsell da base.',
  },
  {
    id: 'scale', ordem: 5, nome: 'Scale', nivelAlvo: 'Níveis 4 a 7',
    promessa: 'Tudo em conjunto, com produção profissional de conteúdo no seu restaurante. O sistema completo de crescimento.',
    base: 8470, alvo: 7500, piso: 6970,
    meses: [6, 12], verbaMinima: 3000,
    bulletsOnboarding: BULLETS_ONBOARDING_UMAMI,
    bonus: BONUS_UMAMI,
    itens: [
      { id: 'estrategia', servicoId: 'estrategia', rotulo: 'Direção estratégica', tipo: 'fixo', delta: 0 },
      { id: 'sm', servicoId: 'sm', rotulo: 'Social media', tipo: 'fixo', delta: 0 },
      { id: 'edicao', servicoId: 'edicao', rotulo: 'Edição e design', tipo: 'fixo', delta: 0 },
      { id: 'tp', servicoId: 'tp', rotulo: 'Tráfego pago', tipo: 'fixo', delta: 0 },
      { id: 'cp', servicoId: 'cp', rotulo: 'Captação de conteúdo', tipo: 'fixo', delta: 0 },
      { id: 'crm', servicoId: 'crm', rotulo: 'CRM completo', tipo: 'padrao', delta: -500 },
      { id: 'crm-impl', servicoId: 'crm-impl', rotulo: 'Implementação do CRM', tipo: 'padrao', delta: 0, acompanha: 'crm' },
      { id: 'gmn', servicoId: 'gmn', rotulo: 'Google Meu Negócio gerido', tipo: 'padrao', delta: -300 },
      {
        id: 'cptri', rotulo: 'Captação bimestral', tipo: 'padrao', delta: -500,
        bulletsOn: ['Produção <b>a cada dois meses</b>'],
        bulletsOff: ['Produção <b>a cada trimestre</b>'],
      },
      {
        id: 'posts4', rotulo: '4 posts/semana', tipo: 'padrao', delta: -600,
        bulletsOn: ['<b>4 posts por semana</b> com foco em vídeo humanizado'],
        bulletsOff: ['<b>3 posts por semana</b> com foco em vídeo humanizado'],
      },
      { id: 'plat2', servicoId: 'tp-google', rotulo: 'Tráfego Google', tipo: 'padrao', delta: -500 },
      { id: 'mkt1', servicoId: 'mkt1', rotulo: 'Gestão de marketplace (1º canal)', tipo: 'opcional', delta: 1000, bulletsOn: BULLETS_MKT1_ON },
      { id: 'mkt2', servicoId: 'mkt2', rotulo: '2º marketplace', tipo: 'opcional', delta: 800 },
      { id: 'mkt3', servicoId: 'mkt3', rotulo: '3º marketplace', tipo: 'opcional', delta: 600 },
    ],
    observacoes: 'Topo da jornada.',
  },
  {
    id: 'strategy', ordem: 6, nome: 'Strategy', nivelAlvo: 'Nível 7+ e equipes internas fortes',
    promessa: 'Consultoria estratégica pura de marketing e negócio, para quem já tem equipe própria de execução.',
    base: 0, alvo: null, piso: null,
    meses: [6, 12], verbaMinima: 0,
    itens: [
      { id: 'estrategia', servicoId: 'estrategia', rotulo: 'Direção estratégica', tipo: 'fixo', delta: 0 },
    ],
    observacoes: 'A DEFINIR — formato (mensal × trimestral × projeto) e preço em construção. Não usar em proposta ainda.',
  },
]

export const NIVEIS_DIAGNOSTICO = [
  'Nível 1 · Potencial Inicial',
  'Nível 2 · Estruturando Crescimento',
  'Nível 3 · Estável e Escalando',
  'Nível 4 · Alta Ocupação',
  'Nível 5 · Restaurante Desejado',
  'Nível 6 · Referência da Cidade',
  'Nível 7 · Rede Gastronômica',
]

/** Um bônus da proposta: título e uma linha de descrição. */
export interface Bonus { t: string; d: string }

/** Os bônus padrão — valem enquanto ninguém editar a lista na aba Bônus. */
export const BONUS_COMERCIAL: Bonus[] = [
  { t: 'Acesso ao Método Umami', d: 'Diagnóstico e implantação inicial do método' },
  { t: 'Método de Conteúdo Sua Agência', d: 'O sistema de conteúdo da Sua Agência' },
]

// ---------------------------------------------------------------------------
// Propostas
// ---------------------------------------------------------------------------

export type StatusProposta = 'rascunho' | 'apresentada' | 'fechada' | 'perdida'

export interface Proposta {
  id: string
  decisor?: string
  restaurante?: string
  nivel?: string
  /** Ausente numa proposta-anexo (PDF pronto subido direto, sem passar pelo gerador). */
  linhaId?: string
  meses?: number
  /** Estado dos itens: id → ligado? */
  alavancas: Record<string, boolean>
  exibirBoleto?: boolean
  /** Proposta-anexo: PDF pronto subido direto na aba Propostas, sem dados estruturados. */
  anexoPath?: string
  anexoNome?: string
  anexoMime?: string
  anexoTamanho?: number
  /** Herói do slide de investimento: valor total ou parcela no cartão. */
  destaquePreco?: 'total' | 'parcelado'
  /** Mostra o à vista no PIX. Sem o campo (propostas antigas) = mostra. */
  exibirPix?: boolean
  observacoes?: string
  status: StatusProposta
  /** Snapshots: editar catálogo/linha depois não muda proposta já feita. */
  linhaSnapshot?: LinhaServico
  servicosSnapshot?: Servico[]
  precoMes?: number
  tcv?: number
  /** Só em proposta-anexo: marcado à mão em "Valor fechado" na lista (sem gerador, sem TCV calculado). */
  valorImplantacao?: number | null
  criadoPor?: string
  criadoEm?: unknown
  atualizadoEm?: unknown
  [key: string]: any
}

// ---------------------------------------------------------------------------
// Engine
// ---------------------------------------------------------------------------

/** Itens da linha, tolerando o formato legado (`alavancas`). */
export function itensDaLinha(linha: LinhaServico): ItemLinha[] {
  if (Array.isArray(linha.itens) && linha.itens.length) return linha.itens
  const legado = (linha as any).alavancas as { id: string; rotulo: string; padrao: boolean; delta: number }[] | undefined
  if (Array.isArray(legado)) {
    return legado.map((a) => ({
      id: a.id, rotulo: a.rotulo, delta: a.delta,
      tipo: a.padrao ? 'padrao' : 'opcional',
      servicoId: undefined,
    }))
  }
  return []
}

export function estadoPadraoAlavancas(linha: LinhaServico): Record<string, boolean> {
  const on: Record<string, boolean> = {}
  itensDaLinha(linha).forEach((i) => { on[i.id] = i.tipo !== 'opcional' })
  return on
}

/**
 * Completa o estado com o padrão da linha para itens ausentes. TODO consumidor
 * passa por aqui: proposta salva antes de um item existir tinha o preço
 * contando o padrão enquanto o deck o tratava como desligado.
 */
export function alavancasEfetivas(linha: LinhaServico, on: Record<string, boolean>): Record<string, boolean> {
  const efetivo: Record<string, boolean> = { ...on }
  itensDaLinha(linha).forEach((i) => {
    if (i.tipo === 'fixo') { efetivo[i.id] = true; return }
    if (typeof efetivo[i.id] !== 'boolean') efetivo[i.id] = i.tipo === 'padrao'
  })
  itensDaLinha(linha).forEach((i) => { if (i.acompanha) efetivo[i.id] = !!efetivo[i.acompanha] })
  return efetivo
}

/** Preço/mês: base ± itens alterados em relação ao padrão. */
export function precoMensal(linha: LinhaServico, on: Record<string, boolean>): number {
  const efetivo = alavancasEfetivas(linha, on)
  let p = linha.base
  itensDaLinha(linha).forEach((i) => {
    if (i.tipo === 'fixo') return
    const ligado = efetivo[i.id]
    if (i.tipo === 'padrao' && !ligado) p += i.delta      // saiu do padrão (delta negativo)
    if (i.tipo === 'opcional' && ligado) p += i.delta     // entrou como extra (delta positivo)
  })
  return p
}

/** Serviços ativos na proposta + o valor de ancoragem de cada um. */
export function servicosAtivos(
  linha: LinhaServico,
  on: Record<string, boolean>,
): { servicoId: string; ancora?: number; rotulo?: string }[] {
  const efetivo = alavancasEfetivas(linha, on)
  const mapa = new Map<string, { ancora?: number; rotulo?: string }>()
  itensDaLinha(linha).forEach((i) => {
    if (!i.servicoId || !efetivo[i.id]) return
    const atual = mapa.get(i.servicoId)
    // dois itens do mesmo serviço (ex.: iFood e o upgrade combo): vence a
    // âncora maior, que é o escopo mais completo (o rótulo acompanha)
    const candidata = i.ancora
    if (!atual) mapa.set(i.servicoId, { ancora: candidata, rotulo: i.rotuloServico })
    else if (candidata != null && (atual.ancora == null || candidata > atual.ancora)) {
      mapa.set(i.servicoId, { ancora: candidata, rotulo: i.rotuloServico })
    }
  })
  return [...mapa.entries()].map(([servicoId, v]) => ({ servicoId, ...v }))
}

export interface Financeiro {
  /** Por mês (ou o projeto), já com o desconto da proposta. */
  precoMes: number
  meses: number
  /** Investimento total, já com o desconto da proposta. */
  tcv: number
  /** Investimento total de tabela, antes do desconto da proposta. */
  tabela: number
  /** Quanto o desconto da proposta tira da tabela (0 = sem desconto). */
  desconto: number
  /** O desconto em %, arredondado (para o texto do deck). */
  descontoPct: number
  /** O desconto veio de um valor combinado, não de um %. */
  precoCombinado: boolean
  avista: number
  /** O PIX não acumula com o desconto: se o desconto já passa o do PIX, o à vista some. */
  pixVale: boolean
  parcelas: number
  valorParcela: number
  descontoPix: number
  /** `mensal` = valor por mês, quando a proposta mostra mensal × meses. */
  ancoragem: { rotulo: string; valor: number; prefixo?: string; mensal?: number }[]
  totalAncoragem: number
  /** Soma dos serviços mensais por mês (só com `ancoragemMensal`, fora de projeto). */
  ancoragemPorMes?: number
  /** Soma dos serviços pontuais, que entram uma vez. */
  ancoragemPontual?: number
  /** Oferta conjunta: preço dos planos contratados um a um. */
  precoSeparado?: number
  /** Rótulos curtos dos serviços ativos, para o resumo da oferta. */
  resumoServicos: string[]
}

export function financeiro(
  linha: LinhaServico,
  on: Record<string, boolean>,
  mesesEscolhidos: number,
  catalogo: Servico[] = SERVICOS_SEED,
): Financeiro {
  const efetivo = alavancasEfetivas(linha, on)
  const precoMesTabela = precoMensal(linha, efetivo)
  const meses = linha.projeto ? 1 : mesesEscolhidos
  const tabela = linha.projeto ? precoMesTabela : precoMesTabela * meses
  const aj = aplicarAjuste(tabela, linha.ajuste)
  const tcv = aj.tcv
  const precoMes = linha.projeto ? tcv : Math.round((tcv / meses) * 100) / 100
  const descontoPix = linha.descontoPix ?? 20
  // o à vista incide sobre a TABELA e não acumula com o desconto da proposta
  const avistaTabela = Math.round(tabela * (100 - descontoPix) / 100)
  const pixVale = avistaTabela < tcv
  const avista = pixVale ? avistaTabela : tcv
  const porMes = !!linha.ancoragemMensal && !linha.projeto
  const mesesAncora = linha.projeto ? (linha.mesesAncoragem || 1) : meses
  const parcelas = linha.projeto ? 6 : mesesEscolhidos + 2

  const porId = new Map(catalogo.map((s) => [s.id, s]))
  const ativos = servicosAtivos(linha, efetivo)
  const anc: Financeiro['ancoragem'] = []
  const resumoServicos: string[] = []

  for (const { servicoId, ancora, rotulo } of ativos) {
    const s = porId.get(servicoId)
    if (!s) continue
    if (s.resumo) resumoServicos.push(s.resumo)
    const base = ancora ?? s.valorIdeal
    if (base == null) continue
    const mult = s.cobranca === 'mensal' ? mesesAncora
      : s.cobranca === 'producao' ? Math.max(1, Math.round(meses / 2))
      : 1
    anc.push({
      rotulo: rotulo || s.nomeApresentacao || s.nome,
      valor: base * mult,
      ...(porMes && s.cobranca === 'mensal' ? { mensal: base } : {}),
      // só o catálogo antigo (consultoria em valor único) dizia "a partir de"
      prefixo: s.id === 'estrategia' && s.cobranca !== 'mensal' ? 'A partir de' : undefined,
    })
  }

  return {
    precoMes, meses, tcv, tabela, desconto: tabela - tcv, descontoPct: aj.pct, precoCombinado: aj.combinado,
    avista, pixVale, descontoPix, parcelas,
    valorParcela: tcv / parcelas,
    ancoragem: anc,
    totalAncoragem: anc.reduce((s, i) => s + i.valor, 0),
    ...(porMes ? {
      ancoragemPorMes: anc.reduce((s, i) => s + (i.mensal ?? 0), 0),
      ancoragemPontual: anc.reduce((s, i) => s + (i.mensal == null ? i.valor : 0), 0),
    } : {}),
    ...(linha.precoSeparado ? {
      precoSeparado: linha.precoSeparado + itensDaLinha(linha)
        .reduce((s, i) => s + (efetivo[i.id] ? i.deltaSeparado || 0 : 0), 0),
    } : {}),
    resumoServicos,
  }
}

/** Aplica o desconto da proposta sobre o total de tabela. Valor inválido = sem desconto. */
export function aplicarAjuste(tabela: number, ajuste?: AjustePreco): { tcv: number; pct: number; combinado: boolean } {
  const final = Number(ajuste?.precoFinal)
  if (Number.isFinite(final) && final > 0 && final < tabela) {
    return { tcv: Math.round(final * 100) / 100, pct: Math.round((1 - final / tabela) * 1000) / 10, combinado: true }
  }
  const pct = Number(ajuste?.descontoPct)
  if (Number.isFinite(pct) && pct > 0 && pct < 100) {
    return { tcv: Math.round(tabela * (100 - pct) / 100), pct: Math.round(pct * 10) / 10, combinado: false }
  }
  return { tcv: tabela, pct: 0, combinado: false }
}

/** Um plano da oferta conjunta, como o cliente o compraria sozinho. */
export interface PlanoDaOferta {
  id: string
  nome: string
  promessa: string
  preco: number
  /** Serviços do plano (rótulo de apresentação), na ordem do catálogo. */
  servicos: { servicoId: string; rotulo: string }[]
  /** O que se recebe, concreto: os bullets de execução do plano. */
  entregas: string[]
}

/**
 * Oferta conjunta, desmontada: cada plano que ela junta, com o que entra e o
 * preço de cada um sozinho (com os adicionais ligados na proposta), para o
 * deck mostrar um, depois o outro, e só então comparar com o conjunto.
 * Sem `planosDaOferta` (linha comum ou proposta antiga) = lista vazia.
 */
export function planosDaOferta(
  linha: LinhaServico,
  on: Record<string, boolean>,
  catalogo: Servico[] = SERVICOS_SEED,
): PlanoDaOferta[] {
  const planos = linha.planosDaOferta || []
  if (!planos.length) return []
  const efetivo = alavancasEfetivas(linha, on)
  const porId = new Map(catalogo.map((s) => [s.id, s]))
  return planos.map((p) => {
    // o item opcional do plano entra se o mesmo item estiver ligado na oferta
    const onPlano = estadoPadraoAlavancas(p)
    itensDaLinha(p).forEach((i) => { if (i.tipo === 'opcional') onPlano[i.id] = !!efetivo[i.id] })
    const itens = itensDaLinha(p)
    const servicos: PlanoDaOferta['servicos'] = []
    const entregas: string[] = []
    for (const { servicoId } of servicosAtivos(p, onPlano)) {
      const s = porId.get(servicoId)
      if (!s) continue
      // o rótulo curto da composição ("CRM (implementação)"), não a descrição longa do catálogo
      const item = itens.find((i) => i.servicoId === servicoId && onPlano[i.id])
      servicos.push({ servicoId, rotulo: item?.rotulo || s.nome })
      entregas.push(...(item?.bulletsServico?.length ? item.bulletsServico : s.bullets || []))
    }
    itens.forEach((i) => { const b = onPlano[i.id] ? i.bulletsOn : i.bulletsOff; if (b?.length) entregas.push(...b) })
    return {
      id: p.id,
      nome: p.nome,
      promessa: p.promessa,
      preco: precoMensal(p, onPlano),
      servicos,
      entregas,
    }
  })
}

/** Os 4 pilares do deck, montados a partir dos serviços ativos. */
export function pilaresProposta(
  linha: LinhaServico,
  on: Record<string, boolean>,
  catalogo: Servico[] = SERVICOS_SEED,
) {
  const efetivo = alavancasEfetivas(linha, on)
  const porId = new Map(catalogo.map((s) => [s.id, s]))
  const itens = itensDaLinha(linha)
  const ativos = servicosAtivos(linha, efetivo)

  const p1 = [...(linha.bulletsOnboarding || BULLETS_ONBOARDING_PADRAO)]
  const p2: string[] = []
  const p3: string[] = []

  // bullets dos serviços ativos, na ordem do catálogo
  for (const { servicoId } of ativos) {
    const s = porId.get(servicoId)
    if (!s) continue
    p1.push(...(s.bulletsOnboarding || []))
    const destino = s.pilar === 3 ? p3 : p2
    const proprios = itens.find((i) => i.servicoId === servicoId && efetivo[i.id] && i.bulletsServico?.length)
    destino.push(...(proprios?.bulletsServico || s.bullets || []))
  }

  // bullets dos ajustes de escopo (ligados e desligados)
  for (const i of itens) {
    const ligado = efetivo[i.id]
    const extras = ligado ? i.bulletsOn : i.bulletsOff
    if (extras?.length) p2.push(...extras)
  }

  if (!p2.length) p2.push('Estruturação dos canais digitais onde o cliente decide onde comer')
  p3.push(...(linha.bulletsMensuracao || BULLETS_MENSURACAO_PADRAO))

  return [
    { titulo: 'Onboarding & Direção Estratégica', itens: p1 },
    { titulo: 'Implementação & Execução Especializada', itens: p2 },
    { titulo: 'Mensuração e Retenção', itens: p3 },
    { titulo: 'Acompanhamento e Evolução', itens: [...(linha.bulletsAcompanhamento || BULLETS_ACOMPANHAMENTO_PADRAO)] },
  ]
}

export function brl(n: number): string {
  const temCentavos = Math.round(n * 100) % 100 !== 0
  return 'R$ ' + n.toLocaleString('pt-BR', {
    minimumFractionDigits: temCentavos ? 2 : 0,
    maximumFractionDigits: 2,
  })
}

/** Mescla seed + docs salvos (commercial_docs; doc vence por id), sem arquivados. */
export function mesclarComSeed<T extends { id: string; ordem: number; arquivado?: boolean }>(
  seed: T[], docs: T[] | null, incluirArquivados = false,
): T[] {
  const mapa = new Map(seed.map((s) => [s.id, s]))
  for (const d of (docs || [])) mapa.set(d.id, { ...mapa.get(d.id), ...d })
  return [...mapa.values()]
    .filter((x) => incluirArquivados || !x.arquivado)
    .sort((a, b) => (a.ordem ?? 999) - (b.ordem ?? 999))
}

/** Desconto do à vista no PIX nas propostas novas, em %. */
export const DESCONTO_PIX = 15

/**
 * As linhas como as propostas NOVAS as usam: com as regras de hoje carimbadas.
 * Vão para o `linhaSnapshot`, então mudar a regra depois não mexe no que já foi
 * apresentado.
 */
export function linhasParaProposta(linhas: LinhaServico[], bonus?: Bonus[] | null): LinhaServico[] {
  const lista = limparBonus(bonus)
  // a linha que já define o próprio bônus (ex.: Acelerador de Vendas, com o bônus do
  // Método Umami) mantém o dela — o bônus global só carimba quem não tem um próprio.
  const carimbar = (l: LinhaServico): LinhaServico => ({
    ...l, descontoPix: DESCONTO_PIX, ancoragemMensal: true,
    ...(l.bonus?.length ? {} : (lista.length ? { bonus: lista } : {})),
  })
  const porId = new Map(linhas.map((l) => [l.id, l]))
  return linhas.map((l) => {
    const planos = (l.componentes || []).map((id) => porId.get(id)).filter(Boolean) as LinhaServico[]
    if (!planos.length) return carimbar(l)
    // o plano vai só com o que o deck usa: bandas e observações internas ficam de fora
    const plano = ({ alvo, piso, observacoes, planosDaOferta, componentes, ...resto }: LinhaServico): LinhaServico =>
      ({ ...carimbar(resto as LinhaServico), alvo: null, piso: null })
    return { ...carimbar(l), planosDaOferta: planos.map(plano) }
  })
}

/** Bônus válidos (com título), sem espaços sobrando. */
export function limparBonus(bonus?: Bonus[] | null): Bonus[] {
  return (bonus || [])
    .map((b) => ({ t: String(b?.t || '').trim(), d: String(b?.d || '').trim() }))
    .filter((b) => b.t)
}

/** Os bônus que a proposta mostra: os carimbados nela ou, sem eles, o padrão. */
export function bonusDaLinha(linha: Pick<LinhaServico, 'bonus'>): Bonus[] {
  const lista = limparBonus(linha.bonus)
  return lista.length ? lista : BONUS_COMERCIAL
}

/** Id novo para serviço/linha criados na tela. */
export function novoId(nome: string): string {
  const slug = String(nome || 'item').toLowerCase().normalize('NFD')
    .replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '').slice(0, 28) || 'item'
  return `${slug}-${Math.random().toString(36).slice(2, 6)}`
}

import type { HelpArticle } from '../types'

export const articles: HelpArticle[] = [
  {
    slug: 'contas-clientes',
    route: '/admin',
    title: 'Clientes (contas de acesso)',
    module: 'Clientes da Agência',
    summary: 'Cadastro técnico de cada cliente: cria a conta (login) e dá acesso ao CRM dela.',
    whenToUse: [
      'Quando fecha um cliente novo e precisa criar o acesso dele ao CRM.',
      'Pra entrar direto no CRM de um cliente específico sem passar por Selecionar Cliente.',
      'Pra editar a senha inicial, excluir ou desativar uma conta.',
    ],
    steps: [
      { title: 'Clique em "Novo Cliente"', text: 'Abre o formulário de criação: nome da empresa, e-mail do responsável e senha inicial.', mark: { role: 'button', name: 'Novo Cliente' } },
      { title: 'Pesquise ou filtre', text: 'A busca filtra por nome; "Mostrar inativos" revela contas desativadas.', mark: { placeholder: 'Pesquisar cliente...' } },
      { title: 'Abra o CRM do cliente', text: 'Entra diretamente no painel daquele cliente, sem passar pela tela de seleção.', mark: { role: 'button', name: 'Abrir CRM' } },
      { title: 'Edite ou exclua', text: 'Os ícones de lápis e lixeira em cada card editam dados técnicos (ex.: URL do Reportei) ou removem a conta.' },
    ],
    glossary: [
      { term: 'Slug', meaning: 'Identificador da conta usado em URLs internas, gerado a partir do nome.' },
      { term: 'Criar tarefas de onboarding automaticamente', meaning: 'Ao marcar essa opção na criação, o sistema já cria os cartões de tarefa do processo de boas-vindas em Gestão de Tarefas.' },
    ],
    tips: [
      'Esta tela cria o LOGIN técnico do cliente. Os dados comerciais (contrato, valores, responsáveis) ficam em "Clientes Agência".',
    ],
    problems: [
      { question: 'Excluí uma conta sem querer.', answer: 'Não há desfazer. Seria preciso recriar a conta e refazer os acessos — avise um administrador antes de excluir.' },
    ],
    related: ['clientes-agencia', 'selecionar-cliente'],
    dataSource: 'Tabela accounts.',
    access: 'Equipe da agência',
    keywords: ['novo cliente', 'conta', 'senha', 'acesso ao crm'],
  },
  {
    slug: 'clientes-agencia',
    route: '/admin/clientes',
    title: 'Clientes da Agência',
    module: 'Clientes da Agência',
    summary: 'Dados comerciais de cada cliente: contrato, valores, responsáveis, serviços contratados e acessos de mídia.',
    whenToUse: [
      'Pra ver contrato, data de vencimento, valor mensal e LTV de cada cliente.',
      'Pra cadastrar um responsável de Social Media, Vídeo Maker ou Tráfego Pago.',
      'Pra cancelar um cliente ou renovar um contrato que está vencendo.',
    ],
    steps: [
      { title: 'Busque um cliente', text: 'O campo de busca filtra pelo nome.', mark: { placeholder: 'Buscar cliente...' } },
      { title: 'Veja vencidos e vencendo', text: 'Os dois cards no topo mostram quantos contratos estão vencidos ou vencendo nos próximos 30 dias, e quanto isso representa em valor mensal.' },
      { title: 'Escolha a aba', text: '"Contrato & Financeiro" traz datas e valores; "Operação" traz posts/vídeos contratados e responsáveis; "Mídia & Acessos" traz Instagram, Meta Business e investimento.', mark: { role: 'tab', name: 'Contrato & Financeiro' } },
      { title: 'Abra um cliente', text: 'Clique no lápis da linha pra editar qualquer dado.', mark: { role: 'button', name: 'Novo Cliente' } },
    ],
    glossary: [
      { term: 'Situação', meaning: '"Em dia" = contrato válido por mais de 30 dias. "Vencendo" = termina em até 30 dias. "Vencido" = já passou da data final.' },
      { term: 'LTV', meaning: 'Valor total já cobrado do cliente ao longo da vida do contrato.' },
      { term: 'Valor TP / Valor SM', meaning: 'Parte do valor mensal referente a Tráfego Pago e a Social Media, quando o contrato é dividido por serviço.' },
    ],
    tips: [
      'Cancelar um cliente aqui pede o motivo de saída, que alimenta automaticamente a tela de CS — Sucesso do Cliente.',
      'Ao cancelar, os cartões em aberto desse cliente na Gestão de Tarefas são concluídos automaticamente.',
    ],
    problems: [
      { question: 'Mudei o status pra "cancelado" e nada aconteceu.', answer: 'Uma janela abre pedindo o motivo de saída — é obrigatório preencher antes do cancelamento valer.' },
    ],
    related: ['movimentacao-clientes', 'cs-sucesso-cliente', 'contas-clientes'],
    dataSource: 'Tabela agency_clients + agency_client_contracts (histórico de renovações).',
    access: 'Equipe da agência',
    keywords: ['contrato', 'vencimento', 'valor mensal', 'ltv', 'responsável'],
  },
  {
    slug: 'movimentacao-clientes',
    route: '/admin/clientes/movimentacao',
    title: 'Movimentação de Clientes',
    module: 'Clientes da Agência',
    summary: 'Quantos clientes entraram e saíram mês a mês, com a base ativa em cada período.',
    whenToUse: [
      'Pra acompanhar o crescimento (ou encolhimento) da carteira de clientes mês a mês.',
    ],
    steps: [
      { title: 'Veja o resumo por mês', text: 'Cada linha mostra entradas, saídas, saldo e quantos clientes ficaram ativos no fim do mês.' },
    ],
    tips: [
      'Esses números vêm das mesmas datas de contrato cadastradas em Clientes da Agência — mantenha data inicial e final em dia pra esse relatório ficar correto.',
    ],
    related: ['clientes-agencia', 'cs-sucesso-cliente'],
    dataSource: 'Calculado a partir de agency_clients (data de entrada e de cancelamento de cada cliente).',
    access: 'Equipe da agência',
    keywords: ['entradas', 'saídas', 'churn', 'base ativa'],
  },
  {
    slug: 'cs-sucesso-cliente',
    route: '/admin/cs',
    title: 'CS — Sucesso do Cliente',
    module: 'Sucesso do Cliente (CS)',
    summary: 'Painel do time de Customer Success: motivos de saída, métricas mensais, priorização de atenção, ligações de acompanhamento e reuniões de resultado.',
    whenToUse: [
      'Pra entender por que os clientes estão cancelando e agir sobre isso.',
      'Pra decidir quais clientes merecem atenção prioritária esta semana.',
      'Pra registrar as ligações periódicas e as reuniões de apresentação de resultado de cada cliente.',
    ],
    steps: [
      { title: 'Painel', text: 'KPIs do período: saídas no mês, saídas no período, valor mensal perdido e permanência média, mais o ranking de motivos de saída.', mark: { role: 'tab', name: 'Painel' } },
      { title: 'Histórico de saídas', text: 'Lista todo cliente que já cancelou, com motivo, detalhe e valor perdido.', mark: { role: 'tab', name: 'Histórico de saídas' } },
      { title: 'Métricas mensais', text: 'Tabela mês a mês com ativos, renovações, calls realizadas e LTV médio. "Ativos", "Saídas" e "Entradas" calculam sozinhos; o resto é preenchido à mão.', mark: { role: 'tab', name: 'Métricas mensais' } },
      { title: 'Priorização', text: 'Classifica cada cliente ativo numa matriz Curva ABC × Sprint, pra saber quem precisa de atenção com mais urgência.', mark: { role: 'tab', name: 'Priorização' } },
      { title: 'Ligações', text: 'Define a cadência de ligação de acompanhamento (15 ou 30 dias) de cada cliente e registra se o contato foi feito.', mark: { role: 'tab', name: 'Ligações' } },
      { title: 'Reuniões de Resultados', text: 'Registra se a reunião de apresentação de resultado foi realizada e quem participou.', mark: { role: 'tab', name: 'Reuniões de Resultados' } },
    ],
    shots: [
      {
        id: 'historico',
        caption: 'Aba Histórico de saídas: motivo, detalhe e valor perdido de cada cliente que cancelou.',
        actions: [{ click: { role: 'tab', name: 'Histórico de saídas' } }, { wait: 400 }],
      },
      {
        id: 'metricas',
        caption: 'Aba Métricas mensais.',
        actions: [{ click: { role: 'tab', name: 'Métricas mensais' } }, { wait: 400 }],
      },
      {
        id: 'priorizacao',
        caption: 'Matriz de priorização (Curva ABC × Sprint) e tabela de clientes.',
        actions: [{ click: { role: 'tab', name: 'Priorização' } }, { wait: 400 }],
      },
      {
        id: 'ligacoes',
        caption: 'Aba Ligações: cadência, última e próxima ligação de cada cliente.',
        actions: [{ click: { role: 'tab', name: 'Ligações' } }, { wait: 400 }],
      },
      {
        id: 'reunioes',
        caption: 'Aba Reuniões de Resultados.',
        actions: [{ click: { role: 'tab', name: 'Reuniões de Resultados' } }, { wait: 400 }],
      },
    ],
    glossary: [
      { term: 'Curva ABC', meaning: 'A = estratégico e de maior impacto; B = estratégico mas ainda com pouco impacto; C = pouco impacto ainda.' },
      { term: 'Sprint', meaning: 'A = precisa de muita atenção; B = resultado mediano; C = satisfeito e validado.' },
      { term: 'Próxima ligação', meaning: 'Calculada automaticamente somando a cadência definida à data da última ligação registrada. Fica destacada em vermelho quando está atrasada.' },
    ],
    tips: [
      'A permissão pra ver valores (coluna "Valor perdido" e o financeiro de Clientes Agência) é só de quem tem papel de admin/owner na equipe.',
      'Os participantes sugeridos na Reunião de Resultados já vêm marcados com o Social Media e o Gestor de Tráfego cadastrados pra aquele cliente — o ideal é incluir também quem é o CS responsável.',
    ],
    problems: [
      { question: 'Mudei a cadência de ligação e não apareceu "próxima ligação".', answer: 'A próxima ligação só é calculada depois que existe pelo menos uma ligação registrada pra aquele cliente.' },
    ],
    related: ['clientes-agencia', 'movimentacao-clientes'],
    dataSource: 'Tabelas cs_churn_records, cs_monthly_metrics, cs_followup_calls, cs_results_meetings, mais agency_clients (curva_abc, sprint).',
    access: 'Equipe da agência',
    keywords: ['churn', 'cancelamento', 'cs', 'priorização', 'ligação', 'reunião de resultado'],
  },
]

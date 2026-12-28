import type { HelpArticle } from '../types'

export const articles: HelpArticle[] = [
  {
    slug: 'plano-de-acao',
    route: '/plano-de-acao',
    title: 'Plano de Ação',
    module: 'Gestão do Cliente',
    summary: 'Planejamento e acompanhamento das ações combinadas com o cliente, organizadas em seções com prazo e responsável.',
    whenToUse: [
      'Pra registrar e acompanhar as entregas combinadas com um cliente.',
      'Pra montar um plano novo rápido, a partir de um modelo ou gerado por IA.',
      'Pra compartilhar o andamento com o cliente por um link, sem ele precisar entrar no CRM.',
    ],
    steps: [
      { title: 'Crie um plano', text: 'Em branco, a partir de um Modelo pronto ou gerado por IA a partir do contexto do cliente.', mark: { role: 'button', name: 'Novo Plano' } },
      { title: 'Organize em seções', text: 'Cada seção agrupa ações relacionadas; arraste pra reordenar, adicione uma ação rápida digitando e apertando Enter.' },
      { title: 'Abra uma ação', text: 'Clique no título pra ver/editar detalhe, prazo, responsável, checklist, anexos e comentários.' },
      { title: 'Marque como concluída', text: 'O checkbox à esquerda conclui a ação; clicar de novo pede confirmação pra reabrir.' },
      { title: 'Compartilhe com o cliente', text: 'Gera um link público (/plano/:token) com o que o cliente pode ver, e se ele pode marcar ações como concluídas.', mark: { role: 'button', name: 'Compartilhar' } },
    ],
    glossary: [
      { term: 'Aguardando cliente', meaning: 'Status usado quando a ação depende de uma resposta ou material do próprio cliente.' },
      { term: 'Atrasada', meaning: 'Ação com prazo vencido que ainda não foi concluída.' },
    ],
    tips: [
      'O botão "Gerar com IA" cria um plano inteiro a partir do contexto já cadastrado do cliente (Escopo, ICP, Persona) — revise antes de compartilhar.',
      'Cancelar o cliente em Clientes da Agência fecha automaticamente os cartões de tarefa ligados a ações do Plano de Ação.',
    ],
    problems: [
      { question: 'O cliente não consegue ver o plano pelo link.', answer: 'Confira se o "Link ativo" está ligado na tela de Compartilhar, e se as permissões (Progresso, Tarefas, Prazos etc.) que ele precisa ver estão marcadas.' },
    ],
    related: ['plano-publico'],
    dataSource: 'Tabelas client_action_plans, client_action_plan_sections e client_action_plan_items.',
    access: 'Cliente',
    keywords: ['plano de ação', 'tarefas do cliente', 'compartilhar', 'modelo', 'ia'],
  },
  {
    slug: 'plano-publico',
    route: '/plano/:token',
    title: 'Plano de Ação (link público)',
    module: 'Gestão do Cliente',
    summary: 'Versão do Plano de Ação que o cliente vê por um link, sem precisar entrar no CRM.',
    whenToUse: [
      'É o link enviado ao cliente pela tela de Plano de Ação, pra ele acompanhar o andamento sozinho.',
    ],
    steps: [
      { title: 'Progresso geral', text: 'Mostra a porcentagem concluída e a data da última atualização, se essa permissão estiver ligada.' },
      { title: 'Ações por seção', text: 'Lista as ações de cada seção, com status, responsável e prazo — só o que foi liberado pra esse link mostrar.' },
      { title: 'Marcar como concluída', text: 'Se a permissão "Cliente pode marcar ações como concluídas" estiver ligada, o cliente mesmo conclui direto por aqui.' },
    ],
    tips: [
      'O que aparece aqui é controlado inteiramente pela equipe, na tela de Compartilhar dentro do Plano de Ação — o cliente não edita nada além de marcar conclusão, quando liberado.',
    ],
    problems: [
      { question: 'O link mostra "Este link não está disponível."', answer: 'O link foi desativado ou o token é inválido. Peça um link novo pra equipe da agência.' },
    ],
    related: ['plano-de-acao'],
    dataSource: 'Edge function action-plan-public, que lê os dados do plano pelo token sem exigir login.',
    access: 'Público (sem login)',
    keywords: ['link público', 'acompanhar plano', 'cliente'],
  },
  {
    slug: 'agendamentos',
    route: '/agendamentos',
    title: 'Agendamentos',
    module: 'Gestão do Cliente',
    summary: 'Agenda de reuniões e compromissos do cliente, em lista ou em calendário, com integração opcional ao Google Calendar.',
    whenToUse: [
      'Pra marcar uma reunião ou compromisso com um lead ou contato do cliente.',
      'Pra ver rapidamente o que tem hoje, o que vem a seguir e o que já passou.',
    ],
    steps: [
      { title: 'Conecte o Google Calendar (opcional)', text: 'Sincroniza os agendamentos com a agenda do Google.', mark: { role: 'button', name: 'Conectar Google Calendar' } },
      { title: 'Escolha a visão', text: '"Lista" separa em Hoje / Próximos / Passados; "Calendário" mostra o mês inteiro.', mark: { role: 'button', name: 'Calendário' } },
      { title: 'Crie um agendamento', text: 'Título, participante, data/hora e descrição.', mark: { role: 'button', name: 'Novo Agendamento' } },
      { title: 'Edite ou exclua', text: 'Clique num agendamento existente pra abrir, editar ou excluir.' },
    ],
    tips: [
      'A busca no topo filtra por título, nome, e-mail, telefone do participante ou descrição.',
    ],
    dataSource: 'Tabela appointments; sincronização com Google Calendar quando conectado.',
    access: 'Cliente',
    keywords: ['reunião', 'compromisso', 'agenda', 'google calendar'],
  },
  {
    slug: 'faturamento',
    route: '/faturamento',
    title: 'Faturamento',
    module: 'Gestão do Cliente',
    summary: 'Histórico e evolução do faturamento do cliente, comparado com a meta e com o investimento em anúncios.',
    whenToUse: [
      'Pra lançar o faturamento de um mês fechado.',
      'Pra mostrar pro cliente a evolução dele desde que começou com a agência.',
    ],
    steps: [
      { title: 'Escolha o período', text: 'Últimos 12 meses, ano atual ou todo o período — afeta os cartões-resumo e os gráficos.', mark: { role: 'combobox', nth: 0 } },
      { title: 'Lance um mês', text: 'Preencha faturamento, número de vendas, meta e investimento em anúncios do mês.', mark: { role: 'button', name: 'Lançar mês' } },
      { title: 'Veja antes x depois', text: 'Compara a média mensal antes e depois da data de início do contrato na agência (cadastrada em Clientes da Agência).' },
      { title: 'Edite ou exclua um lançamento', text: 'Na tabela de lançamentos, use o lápis ou a lixeira da linha.' },
    ],
    glossary: [
      { term: 'Retorno sobre anúncios', meaning: 'Faturamento do período dividido pelo investimento em anúncios no mesmo período.' },
      { term: '% da meta', meaning: 'Faturamento do mês dividido pela meta cadastrada pra aquele mês.' },
    ],
    tips: [
      'O comparativo "Antes x depois" só aparece se a data de início do contrato estiver preenchida em Clientes da Agência e houver meses lançados antes dela.',
    ],
    dataSource: 'Tabela client_revenue_months, mais a data de início do contrato em agency_clients.',
    access: 'Equipe da agência',
    keywords: ['faturamento', 'meta', 'roi', 'vendas'],
  },
  {
    slug: 'calendario-social',
    route: '/social-calendar',
    title: 'Calendário de Conteúdo',
    module: 'Conteúdo Social',
    summary: 'Calendário mensal de posts das redes sociais do cliente, com aprovação de conteúdo e acesso rápido a Escopo, ICP, Persona e Biblioteca.',
    whenToUse: [
      'Pra ver ou agendar os posts do mês.',
      'Pra aprovar ou pedir ajuste num post pendente.',
      'Pra ver todos os Reels ainda não publicados, de qualquer mês.',
    ],
    steps: [
      { title: 'Navegue pelo mês', text: 'Use as setas ou "Hoje" pra mudar de mês.', mark: { role: 'button', name: 'Hoje' } },
      { title: 'Filtre por canal ou status', text: 'Os filtros no topo do calendário restringem o que aparece nos cartões.' },
      { title: 'Abra um post', text: 'Clique no cartão do dia pra ver detalhe, aprovar, pedir ajuste ou editar.' },
      { title: 'Veja os Vídeos Programados', text: 'Lista, à parte, todos os Reels de qualquer mês que ainda não foram publicados.', mark: { role: 'button', name: 'Vídeos Programados' } },
      { title: 'Crie um conteúdo novo', text: 'Abre o formulário de novo post: canal, formato, tema, data e responsável.', mark: { role: 'button', name: 'Novo Conteúdo' } },
    ],
    glossary: [
      { term: '🚀 Publicado', meaning: 'Post já foi ao ar nas redes sociais.' },
      { term: 'Mais de um post no dia', meaning: 'Quando há mais de um cartão no mesmo dia, o calendário mostra só o primeiro e um número com o total — clique pra ver a lista completa.' },
    ],
    tips: [
      'Os atalhos Escopo / ICP / Persona / Estudos / Referências no topo levam direto pra essas telas do mesmo cliente.',
    ],
    related: ['conteudos', 'biblioteca'],
    dataSource: 'Tabela social_posts.',
    access: 'Cliente',
    keywords: ['calendário editorial', 'aprovar post', 'reels', 'vídeos programados'],
  },
  {
    slug: 'conteudos',
    route: '/social-posts',
    title: 'Conteúdos',
    module: 'Conteúdo Social',
    summary: 'Os mesmos posts do Calendário de Conteúdo, em formato de lista, com mais filtros (canal, status, aprovação, responsável).',
    whenToUse: [
      'Quando é mais fácil enxergar tudo numa lista do que navegando mês a mês no calendário.',
    ],
    steps: [
      { title: 'Filtre a lista', text: 'Por canal, status, aprovação do cliente ou responsável.' },
      { title: 'Abra um post', text: 'Clique na linha pra ver detalhe e editar.' },
      { title: 'Crie um conteúdo novo', text: 'Mesmo formulário usado no Calendário de Conteúdo.', mark: { role: 'button', name: 'Novo Conteúdo' } },
    ],
    related: ['calendario-social'],
    dataSource: 'Tabela social_posts (mesma do Calendário de Conteúdo).',
    access: 'Cliente',
    keywords: ['lista de posts', 'filtrar posts'],
  },
  {
    slug: 'arquivos',
    route: '/resources',
    title: 'Arquivos & Relatórios',
    module: 'Gestão do Cliente',
    summary: 'Dois atalhos: o relatório completo de resultados (Reportei) e a pasta do Google Drive com os arquivos do cliente.',
    whenToUse: [
      'Pra abrir o relatório de métricas ou pegar um arquivo/criativo salvo na pasta do cliente.',
    ],
    steps: [
      { title: 'Abrir Relatório', text: 'Leva direto pro painel de métricas no Reportei, numa aba nova.', mark: { role: 'button', name: 'Abrir Relatório' } },
      { title: 'Abrir Pasta', text: 'Leva direto pra pasta do Google Drive do cliente, numa aba nova.', mark: { role: 'button', name: 'Abrir Pasta' } },
    ],
    tips: [
      'Se aparecer "Link ainda não configurado", é preciso cadastrar a URL do Reportei ou da pasta do Drive no cadastro do cliente (Clientes Agência → Mídia & Acessos).',
    ],
    dataSource: 'Campos reportei_url e drive_folder_url da tabela accounts.',
    access: 'Cliente',
    keywords: ['reportei', 'drive', 'relatório', 'arquivos'],
  },
  {
    slug: 'biblioteca',
    route: '/biblioteca',
    title: 'Biblioteca',
    module: 'Gestão do Cliente',
    summary: 'Materiais de apoio do cliente, separados em Estudos (pesquisas, benchmarks) e Referências (inspirações, exemplos).',
    whenToUse: [
      'Pra guardar um material de pesquisa ou uma referência visual/criativa ligada ao cliente.',
    ],
    steps: [
      { title: 'Escolha a aba', text: '"Estudos" ou "Referências" — cada uma guarda um tipo de material.', mark: { role: 'tab', name: 'Estudos' } },
      { title: 'Adicione um item', text: 'Título, descrição, link, imagem e tags.', mark: { role: 'button', name: 'Novo Estudo' } },
      { title: 'Edite ou exclua', text: 'Nos cartões existentes, use os ícones de lápis e lixeira.' },
    ],
    tips: [
      'Também dá pra chegar aqui pelos atalhos "Estudos" e "Referências" no topo do Calendário de Conteúdo.',
    ],
    related: ['calendario-social'],
    dataSource: 'Tabela reference_library.',
    access: 'Cliente',
    keywords: ['estudos', 'referências', 'materiais de apoio'],
  },
]

import type { HelpArticle } from '../types'

export const articles: HelpArticle[] = [
  {
    slug: 'agente-tarefas-wa',
    route: '/admin/agente-tarefas-wa',
    title: 'Agente de Tarefas (WhatsApp)',
    module: 'Automação e IA',
    summary: 'Número único da agência que a equipe usa para criar tarefas, lançar atividades comerciais e receber lembretes por mensagem de WhatsApp.',
    whenToUse: [
      'Pra conectar ou trocar o número que a equipe usa pra falar com o agente de IA interno.',
      'Pra escolher o modelo de IA que interpreta as mensagens da equipe.',
    ],
    steps: [
      { title: 'Conecte ou escolha um número', text: 'Pode conectar um número novo (QR Code) ou promover um número já conectado em outra conta a agente da agência.', mark: { role: 'button', name: 'Conectar novo número' } },
      { title: 'Ative como agente', text: 'Só um número pode ser o agente ativo de toda a agência por vez.', mark: { role: 'button', name: 'Ativar agente' } },
      { title: 'Escolha o modelo de IA', text: 'Define a precisão/custo da interpretação das mensagens da equipe.', mark: { role: 'combobox' } },
    ],
    glossary: [
      { term: 'Agente ativo', meaning: 'O número que está, agora, recebendo os comandos da equipe pelo WhatsApp.' },
    ],
    tips: [
      '"Criar tarefa: fazer prospecção segunda 08h, prioridade alta" cria um cartão na Gestão de Tarefas direto pelo WhatsApp.',
      '"Quais tarefas eu tenho vencidas hoje?" faz o agente responder com a lista.',
      'Relatos de reunião/indicação mandados por mensagem ("Reunião agendada dia 30/06...") viram lançamento automático em Atividade Comercial.',
    ],
    problems: [
      { question: 'Ativei um número e o anterior continua respondendo.', answer: 'Ativar um novo agente desativa automaticamente o anterior — espere alguns segundos e teste de novo.' },
    ],
    related: ['atividade-comercial', 'gestao-tarefas'],
    dataSource: 'Tabela whatsapp_instances (is_agent_instance = true) + edge function whatsapp-evolution.',
    access: 'Equipe da agência',
    keywords: ['agente', 'tarefas por whatsapp', 'comando', 'ia'],
  },
  {
    slug: 'atividade-comercial',
    route: '/admin/atividade-comercial',
    title: 'Atividade Comercial',
    module: 'Automação e IA',
    summary: 'Acompanhamento semanal de indicações, reuniões, follow-ups, social selling e contratos fechados, por vendedor.',
    whenToUse: [
      'Pra ver a produtividade comercial da semana, comparada com a semana anterior.',
      'Pra lançar manualmente uma atividade (indicação recebida, reunião agendada/realizada, contrato fechado etc.).',
    ],
    steps: [
      { title: 'Navegue entre semanas', text: 'As setas trocam de semana; "Hoje" volta pra semana atual.', mark: { role: 'button', name: 'Hoje' } },
      { title: 'Filtre por vendedor', text: 'Veja só os lançamentos de um funcionário específico.', mark: { role: 'combobox' } },
      { title: 'Lance uma atividade', text: 'Registra manualmente uma indicação, reunião, follow-up etc.', mark: { role: 'button', name: 'Novo lançamento' } },
      { title: 'Avance a etapa', text: 'O ícone de seta num lançamento já existente pré-preenche o próximo passo natural dele (ex.: de "reunião agendada" pra "reunião realizada").' },
    ],
    glossary: [
      { term: 'Top indicadores', meaning: 'Ranking de quem mais indicou clientes no período.' },
    ],
    tips: [
      'A maioria dos lançamentos também pode ser feita por mensagem de WhatsApp direto pro Agente de Tarefas — veja o painel de instruções do agente nesta mesma tela.',
    ],
    related: ['agente-tarefas-wa'],
    dataSource: 'Tabela commercial_activities (hook useCommercialActivities).',
    access: 'Equipe da agência',
    keywords: ['indicação', 'reunião', 'prospecção', 'social selling', 'vendedor', 'comercial'],
  },
  {
    slug: 'relacionamento-cliente',
    route: '/admin/relacionamento-cliente',
    title: 'Relacionamento com Cliente',
    module: 'Automação e IA',
    summary: 'Configura de onde a IA lê o relacionamento com cada cliente (grupo de WhatsApp ou número direto) e mostra o histórico de resumos escritos automaticamente.',
    whenToUse: [
      'Pra ligar o grupo de WhatsApp (ou um número direto) de onde a IA deve ler as conversas com o cliente.',
      'Pra ler os resumos diários/semanais que a IA já escreveu sobre o relacionamento com um cliente.',
    ],
    steps: [
      { title: 'Escolha o cliente', text: 'O relacionamento é configurado conta a conta.', mark: { role: 'combobox', name: 'Selecione um cliente' } },
      { title: 'Escolha a instância de WhatsApp', text: 'De qual número conectado buscar os grupos — geralmente o que fica em todos os grupos dos clientes.', mark: { role: 'combobox', name: 'Selecione a instância' } },
      { title: 'Vincule o grupo do cliente', text: 'Busque pelo nome do grupo; o número conectado precisa já estar dentro dele.', mark: { placeholder: 'Buscar pelo nome do grupo...' } },
      { title: 'Ou cadastre um número direto', text: 'Alternativa quando não há grupo: um telefone direto com o cliente.', mark: { placeholder: 'Ex: 11999998888' } },
      { title: 'Veja o histórico', text: 'Lista os resumos de relacionamento já escritos pela IA pra esse cliente.' },
    ],
    tips: [
      'O número conectado no CRM precisa estar dentro do grupo do WhatsApp do cliente antes de conseguir buscá-lo aqui.',
    ],
    related: ['cs-sucesso-cliente'],
    dataSource: 'Tabela client_relationship_sources + histórico escrito pelos jobs client-relationship-summarizer-daily (diário) e client-relationship-doc-writer-weekly (semanal).',
    access: 'Equipe da agência',
    keywords: ['relacionamento', 'resumo', 'grupo whatsapp', 'ia'],
  },
]

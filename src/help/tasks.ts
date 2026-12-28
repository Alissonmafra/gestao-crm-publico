// Tarefas do dia a dia que passam por mais de uma tela. `article` diz qual imagem mostrar e
// `mark` qual passo numerado daquele guia destacar (começa em 0).
export interface HelpTaskStep { title: string; text: string; article?: string; shot?: string; mark?: number; noImage?: boolean }
export interface HelpTaskGuide { slug: string; title: string; summary: string; minutes: number; steps: HelpTaskStep[]; done?: string }

export const TASKS: HelpTaskGuide[] = [
  {
    slug: 'cadastrar-cliente-novo', title: 'Cadastrar um cliente novo', summary: 'Do fechamento do contrato até o cliente conseguir usar o CRM.', minutes: 10,
    steps: [
      { title: 'Crie a conta de acesso', text: 'Em Clientes, clique em "Novo Cliente" e preencha nome, e-mail e senha inicial.', article: 'contas-clientes', mark: 0 },
      { title: 'Preencha os dados comerciais', text: 'Em Clientes da Agência, cadastre contrato, valores, serviços contratados e responsáveis.', article: 'clientes-agencia' },
      { title: 'Conecte o WhatsApp', text: 'Entre no CRM do cliente ("Abrir CRM") e conecte o número de WhatsApp via QR Code.', article: 'whatsapp-conexao' },
      { title: 'Dê acesso à equipe do cliente', text: 'Se o cliente tiver mais pessoas usando o sistema, cadastre em Configurações → Time.', article: 'config-time' },
    ],
    done: 'O cliente consegue entrar no CRM, o WhatsApp está conectado e o contrato está com valores e datas certas.',
  },
  {
    slug: 'atender-lead-whatsapp', title: 'Atender um lead que chegou pelo WhatsApp', summary: 'Da mensagem recebida até mover o lead no funil.', minutes: 5,
    steps: [
      { title: 'Abra o Chat WhatsApp', text: 'Novas mensagens aparecem com indicador de não lida.', article: 'whatsapp-chat' },
      { title: 'Responda a conversa', text: 'Se o agente de IA estiver ativo, ele já pode ter respondido — confira o histórico antes de escrever.', article: 'whatsapp-crm-leads' },
      { title: 'Mova o lead no funil', text: 'Em Funis, arraste o card do lead para a etapa correspondente.', article: 'funis' },
    ],
    done: 'O lead está na etapa certa do funil e a conversa está em dia.',
  },
  {
    slug: 'aprovar-post-calendario', title: 'Aprovar um post do calendário', summary: 'Revisar e aprovar um conteúdo que a equipe programou.', minutes: 3,
    steps: [
      { title: 'Abra o Calendário', text: 'Posts pendentes de aprovação aparecem destacados no mês.', article: 'calendario-social' },
      { title: 'Abra o post e revise', text: 'Veja a legenda, a mídia e a data programada antes de decidir.' },
      { title: 'Aprove, peça ajuste ou reprove', text: 'A equipe é avisada automaticamente da sua decisão.' },
    ],
    done: 'O post ficou com status "Aprovado para publicar" ou voltou pra equipe com o pedido de ajuste.',
  },
  {
    slug: 'criar-compartilhar-plano-acao', title: 'Criar e compartilhar um Plano de Ação', summary: 'Montar o plano do cliente e gerar o link público pra ele acompanhar.', minutes: 8,
    steps: [
      { title: 'Abra o Plano de Ação', text: 'Use um modelo pronto ou comece do zero.', article: 'plano-de-acao' },
      { title: 'Organize as seções e tarefas', text: 'Arraste pra priorizar; a IA pode sugerir itens com base no cliente.' },
      { title: 'Compartilhe o link público', text: 'Gera um link sem login que o cliente pode acompanhar a qualquer momento.', article: 'plano-publico' },
    ],
    done: 'O plano está organizado e o cliente tem o link pra acompanhar sozinho.',
  },
  {
    slug: 'dar-acesso-funcionario-novo', title: 'Dar acesso a um funcionário novo', summary: 'Cadastrar o funcionário e liberar só o que ele precisa ver.', minutes: 6,
    steps: [
      { title: 'Cadastre o funcionário', text: 'Em Equipe da Agência, defina nome, e-mail, senha e papel (owner, admin ou colaborador).', article: 'equipe-agencia' },
      { title: 'Libere os clientes dele', text: 'Um colaborador só vê os clientes liberados explicitamente pra ele.' },
      { title: 'Ajuste as permissões de tarefas', text: 'Defina se ele pode criar, editar ou excluir cartões na Gestão de Tarefas.' },
    ],
    done: 'O funcionário consegue entrar e só vê os clientes e as ações que foram liberados pra ele.',
  },
  {
    slug: 'registrar-ligacao-cs', title: 'Registrar uma ligação de acompanhamento do CS', summary: 'Marcar que a ligação periódica com o cliente foi feita (ou não).', minutes: 2,
    steps: [
      { title: 'Abra CS — Sucesso do Cliente → Ligações', text: 'Veja a cadência definida e a data da próxima ligação de cada cliente.', article: 'cs-sucesso-cliente', shot: 'ligacoes' },
      { title: 'Registre a ligação', text: 'Marque a data, se conseguiu contato, e uma observação se precisar.' },
    ],
    done: 'A "última ligação" do cliente foi atualizada e a próxima já aparece calculada.',
  },
  {
    slug: 'cliente-cancelando', title: 'Cancelar um cliente', summary: 'Registrar a saída com o motivo certo, sem perder histórico.', minutes: 5,
    steps: [
      { title: 'Mude o status pra "cancelado"', text: 'Em Clientes da Agência, edite o cliente e troque o status.', article: 'clientes-agencia' },
      { title: 'Preencha o motivo de saída', text: 'Uma janela abre pedindo o motivo — é obrigatório antes do cancelamento valer.' },
      { title: 'Confira o Histórico de saídas', text: 'O registro aparece automaticamente em CS — Sucesso do Cliente.', article: 'cs-sucesso-cliente', shot: 'historico' },
    ],
    done: 'O cliente está com status cancelado, o motivo está registrado e os cartões de tarefa dele foram concluídos sozinhos.',
  },
  {
    slug: 'conectar-whatsapp-cliente', title: 'Conectar (ou reconectar) o WhatsApp de um cliente', summary: 'Ligar o número de WhatsApp do cliente ao CRM pra começar a receber leads.', minutes: 4,
    steps: [
      { title: 'Abra WhatsApp no painel do cliente', text: 'Mostra o status atual da conexão.', article: 'whatsapp-conexao' },
      { title: 'Escaneie o QR Code', text: 'Use o WhatsApp do número que vai atender esse cliente.' },
      { title: 'Confirme o webhook', text: 'Depois de conectado, o sistema configura sozinho o recebimento automático de mensagens.' },
    ],
    done: 'O status mostra "Conectado" e uma mensagem de teste chega como lead novo.',
  },
]

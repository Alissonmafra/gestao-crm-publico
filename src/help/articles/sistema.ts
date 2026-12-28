import type { HelpArticle } from '../types'

export const articles: HelpArticle[] = [
  {
    slug: 'login',
    route: '/auth',
    title: 'Login (cliente)',
    module: 'Sistema',
    summary: 'É a porta de entrada do CRM para quem trabalha numa conta de cliente.',
    whenToUse: [
      'Para entrar no sistema pela primeira vez ou depois que a sessão expirar.',
    ],
    steps: [
      { title: 'Digite o e-mail', text: 'Use o e-mail cadastrado pela equipe da agência.', mark: { role: 'textbox', name: 'Email' } },
      { title: 'Digite a senha', text: 'Pode clicar no olho para conferir o que digitou.', mark: { role: 'textbox', name: 'Senha' } },
      { title: 'Entre', text: 'Clique em "Entrar". Se o seu login tiver acesso a mais de um cliente, você vai para a tela de seleção.', mark: { role: 'button', name: 'Entrar' } },
      { title: 'Esqueceu a senha?', text: 'Clique em "Esqueceu a senha?" acima do campo de senha e siga as instruções enviadas por e-mail.' },
    ],
    glossary: [
      { term: 'É administrador? Acessar painel', meaning: 'Link para o login separado da equipe da agência (/admin-login), que não é este.' },
    ],
    tips: [
      'Se você é da equipe da agência e atende vários clientes, use o login de administrador — ele te leva direto pra tela de escolher qual cliente acessar.',
    ],
    problems: [
      { question: 'Apareceu erro de e-mail ou senha inválidos.', answer: 'Confira os dados digitados. Se continuar, peça pra equipe da agência conferir seu cadastro.' },
      { question: 'Entrei mas não aparece nenhum cliente.', answer: 'Sua conta ainda não tem nenhuma permissão liberada. Peça pra equipe da agência liberar o acesso.' },
    ],
    related: ['selecionar-cliente', 'login-admin'],
    dataSource: 'Autenticação do Supabase (e-mail e senha).',
    access: 'Público (sem login)',
    keywords: ['entrar', 'senha', 'acesso', 'login', 'sair'],
  },
  {
    slug: 'login-admin',
    route: '/admin-login',
    title: 'Login (equipe da agência)',
    module: 'Sistema',
    summary: 'Entrada separada para quem trabalha na agência (admin e staff), usada pra acessar o Painel Admin e trocar entre contas de clientes.',
    whenToUse: [
      'Quando você é da equipe interna da Sua Agência, não de um cliente.',
    ],
    steps: [
      { title: 'Digite o e-mail e a senha', text: 'Os mesmos cadastrados pelo administrador em Equipe da Agência.', mark: { role: 'textbox', name: 'Email' } },
      { title: 'Entre', text: 'Depois de entrar, você cai na tela de Selecionar Cliente, de onde acessa qualquer conta ou o Painel Admin.', mark: { role: 'button', name: 'Entrar' } },
    ],
    tips: [
      'Esta tela é só pra equipe interna. Um cliente final deve usar o login comum em /auth.',
    ],
    related: ['login', 'selecionar-cliente'],
    dataSource: 'Autenticação do Supabase + tabela agency_staff (papel de cada funcionário).',
    access: 'Equipe da agência',
    keywords: ['entrar', 'admin', 'equipe', 'staff'],
  },
  {
    slug: 'selecionar-cliente',
    route: '/selecionar-cliente',
    title: 'Selecionar Cliente',
    module: 'Sistema',
    summary: 'Tela onde a equipe da agência escolhe qual cliente vai acessar — permite trocar de conta sem precisar relogar.',
    whenToUse: [
      'Logo depois de entrar, se o seu login tiver acesso a mais de uma conta.',
      'A qualquer momento, clicando em "Trocar Cliente" no menu do painel do cliente.',
    ],
    steps: [
      { title: 'Escolha o cliente', text: 'A lista mostra só as contas que você tem permissão de acessar. Clique numa delas pra entrar no painel dela.', mark: { css: 'button:has(> div > div > p.font-medium)', nth: 0 } },
      { title: 'Ou vá direto pro Painel Admin', text: 'Se você for administrador, o botão "Painel Administrativo" pula direto pra gestão da agência.', mark: { role: 'button', name: 'Painel Administrativo' } },
      { title: 'Gestão de Tarefas / Playbooks', text: 'Atalhos pra quem acessa essas duas telas com frequência, sem precisar abrir um cliente antes.' },
    ],
    glossary: [
      { term: 'Sair da conta', meaning: 'Encerra sua sessão (logout completo), diferente de só trocar de cliente.' },
    ],
    tips: [
      'Um cliente final (que não é admin/staff) nunca vê esta tela com mais de uma opção — ele só tem a própria conta.',
    ],
    problems: [
      { question: 'Não aparece nenhum cliente na lista.', answer: 'Sua conta ainda não tem permissão liberada pra nenhum cliente. Peça pra um administrador liberar em Equipe da Agência.' },
    ],
    related: ['login-admin'],
    dataSource: 'Tabela accounts (todas, se admin/owner) ou staff_client_permissions + account_users (se staff comum).',
    access: 'Equipe da agência',
    keywords: ['trocar cliente', 'conta', 'escolher'],
  },
  {
    slug: 'redefinir-senha',
    route: '/redefinir-senha',
    title: 'Redefinir Senha',
    module: 'Sistema',
    summary: 'Tela que abre pelo link do e-mail de recuperação de senha, pra definir uma senha nova.',
    whenToUse: [
      'Depois de clicar em "Esqueceu a senha?" na tela de login e abrir o link recebido por e-mail.',
    ],
    steps: [
      { title: 'Digite a nova senha', text: 'Pelo menos 6 caracteres.', mark: { role: 'textbox', name: 'Nova senha' } },
      { title: 'Confirme a senha', text: 'Precisa ser idêntica à de cima.', mark: { role: 'textbox', name: 'Confirmar nova senha' } },
      { title: 'Salve', text: 'Depois de salvar, você já entra direto no sistema.' },
    ],
    tips: [
      'O link do e-mail só funciona uma vez e expira depois de um tempo — se der erro, peça um novo em "Esqueceu a senha?".',
    ],
    related: ['login'],
    dataSource: 'Autenticação do Supabase (evento PASSWORD_RECOVERY).',
    access: 'Público (sem login)',
    keywords: ['senha nova', 'recuperar senha', 'esqueci a senha'],
  },
]

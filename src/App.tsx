import { Suspense } from "react";
import { lazyWithRetry as lazy } from "./lib/lazyWithRetry";
import { ErrorBoundary } from "./components/ErrorBoundary";
import { useLocation } from "react-router-dom";
import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import { AuthProvider } from "./hooks/useAuth";
import { ProtectedRoute } from "./components/ProtectedRoute";
import { TaskAlertProvider } from "./components/agency-tasks/TaskAlertProvider";

// Cada página vira um chunk próprio, baixado só quando a rota é visitada —
// antes, todas as ~40 páginas eram importadas estaticamente e iam pro mesmo
// bundle gigante, então qualquer tela (até a de login) precisava baixar e
// executar o app inteiro antes de renderizar.
const Dashboard = lazy(() => import("./pages/Dashboard"));
const Leads = lazy(() => import("./pages/Leads"));
const Funis = lazy(() => import("./pages/Funis"));
const WhatsApp = lazy(() => import("./pages/WhatsApp"));
const WhatsAppChat = lazy(() => import("./pages/WhatsAppChat"));
const Campanhas = lazy(() => import("./pages/Campanhas"));
const Resources = lazy(() => import("./pages/Resources"));
const SocialCalendar = lazy(() => import("./pages/SocialCalendar"));
const SocialPosts = lazy(() => import("./pages/SocialPosts"));
const Auth = lazy(() => import("./pages/Auth"));
const AdminLogin = lazy(() => import("./pages/AdminLogin"));
const RedefinirSenha = lazy(() => import("./pages/RedefinirSenha"));
const PipelineSettings = lazy(() => import("./pages/PipelineSettings"));
const InterestSettings = lazy(() => import("./pages/InterestSettings"));
const NicheSettings = lazy(() => import("./pages/NicheSettings"));
const ContentSettings = lazy(() => import("./pages/ContentSettings"));
const Team = lazy(() => import("./pages/Team"));
const Users = lazy(() => import("./pages/Users"));
const Admin = lazy(() => import("./pages/Admin"));
// A ajuda é grande e pouco usada: carrega só quando alguém abre.
const HelpHome = lazy(() => import("./pages/help/HelpHome"));
const HelpScreen = lazy(() => import("./pages/help/HelpScreen"));
const HelpTask = lazy(() => import("./pages/help/HelpTask"));
const HelpAtlas = lazy(() => import("./pages/help/HelpAtlas"));
const HelpManual = lazy(() => import("./pages/help/HelpManual"));
const HelpGo = lazy(() => import("./pages/help/HelpGo"));
const AgencyTeam = lazy(() => import("./pages/AgencyTeam"));
const AdminChatEquipe = lazy(() => import("./pages/AdminChatEquipe"));
const AdminCalendarioConteudo = lazy(() => import("./pages/AdminCalendarioConteudo"));
const AdminClientes = lazy(() => import("./pages/AdminClientes"));
const AdminClientesMovimentacao = lazy(() => import("./pages/AdminClientesMovimentacao"));
const AdminCsSucessoCliente = lazy(() => import("./pages/AdminCsSucessoCliente"));
const ReunioesCliente = lazy(() => import("./pages/ReunioesCliente"));
const AdminTarefas = lazy(() => import("./pages/AdminTarefas"));
const AdminTarefasModelos = lazy(() => import("./pages/AdminTarefasModelos"));
const AdminPlaybooks = lazy(() => import("./pages/AdminPlaybooks"));
const AdminPlaybookFolder = lazy(() => import("./pages/AdminPlaybookFolder"));
const AdminAgenteTarefasWa = lazy(() => import("./pages/AdminAgenteTarefasWa"));
const AdminRelacionamentoCliente = lazy(() => import("./pages/AdminRelacionamentoCliente"));
const AdminAtividadeComercial = lazy(() => import("./pages/AdminAtividadeComercial"));
const AdminComercialRoteiro = lazy(() => import("./pages/AdminComercialRoteiro"));
const AdminComercial = lazy(() => import("./pages/AdminComercial"));
const ComercialApresentar = lazy(() => import("./pages/ComercialApresentar"));
const ComercialDiagnostico = lazy(() => import("./pages/ComercialDiagnostico"));
const ComercialReunioes = lazy(() => import("./pages/ComercialReunioes"));
const ComercialFunil = lazy(() => import("./pages/ComercialFunil"));
const PropostaPublica = lazy(() => import("./pages/PropostaPublica"));
const ComercialFechamentos = lazy(() => import("./pages/ComercialFechamentos"));
const CadastroPublico = lazy(() => import("./pages/CadastroPublico"));
const AdminAgendamentosVideoMaker = lazy(() => import("./pages/AdminAgendamentosVideoMaker"));
const SelecionarCliente = lazy(() => import("./pages/SelecionarCliente"));
const EscopoTrabalho = lazy(() => import("./pages/EscopoTrabalho"));
const ICPPage = lazy(() => import("./pages/ICPPage"));
const PersonaPage = lazy(() => import("./pages/PersonaPage"));
const BibliotecaPage = lazy(() => import("./pages/BibliotecaPage"));
const Agendamentos = lazy(() => import("./pages/Agendamentos"));
const PlanoDeAcao = lazy(() => import("./pages/PlanoDeAcao"));
const PlanoPublico = lazy(() => import("./pages/PlanoPublico"));
const FaturamentoCliente = lazy(() => import("./pages/FaturamentoCliente"));
const LinksRastreaveis = lazy(() => import("./pages/LinksRastreaveis"));
const WaRedirect = lazy(() => import("./pages/WaRedirect"));
const PoliticaPrivacidade = lazy(() => import("./pages/PoliticaPrivacidade"));
const TermosServico = lazy(() => import("./pages/TermosServico"));
const NotFound = lazy(() => import("./pages/NotFound"));

const queryClient = new QueryClient();

const PageLoadingFallback = () => (
  <div className="flex items-center justify-center min-h-screen">Carregando...</div>
);

const RouteBoundary = ({ children }: { children: React.ReactNode }) => {
  const { pathname } = useLocation();
  return <ErrorBoundary resetKey={pathname}>{children}</ErrorBoundary>;
};

const App = () => {
  return <QueryClientProvider client={queryClient}>
      <TooltipProvider>
        <Toaster />
        <Sonner />
        <BrowserRouter>
          <AuthProvider>
            <TaskAlertProvider>
            <RouteBoundary>
            <Suspense fallback={<PageLoadingFallback />}>
            <Routes>
              <Route path="/admin-login" element={<AdminLogin />} />
              <Route path="/admin" element={<Admin />} />
              <Route path="/admin/equipe" element={<AgencyTeam />} />
              <Route path="/admin/calendario" element={<AdminCalendarioConteudo />} />
              <Route path="/admin/chat" element={<AdminChatEquipe />} />
              <Route path="/admin/clientes" element={<AdminClientes />} />
              <Route path="/admin/clientes/movimentacao" element={<AdminClientesMovimentacao />} />
              <Route path="/admin/cs" element={<AdminCsSucessoCliente />} />
              <Route path="/admin/reunioes-cliente" element={<ReunioesCliente />} />
              <Route path="/admin/tarefas" element={<AdminTarefas />} />
              <Route path="/admin/tarefas/modelos" element={<AdminTarefasModelos />} />
              <Route path="/admin/playbooks" element={<AdminPlaybooks />} />
              <Route path="/admin/playbooks/:folderId" element={<AdminPlaybookFolder />} />
              <Route path="/admin/agente-tarefas-wa" element={<AdminAgenteTarefasWa />} />
              <Route path="/admin/relacionamento-cliente" element={<AdminRelacionamentoCliente />} />
              <Route path="/admin/atividade-comercial" element={<AdminAtividadeComercial />} />
              <Route path="/admin/comercial" element={<AdminComercial />} />
              <Route path="/admin/comercial/reunioes" element={<ComercialReunioes />} />
              <Route path="/admin/comercial/funil" element={<ComercialFunil />} />
              <Route path="/admin/comercial/fechamentos" element={<ComercialFechamentos />} />
              <Route path="/admin/comercial/roteiro" element={<AdminComercialRoteiro />} />
              <Route path="/admin/comercial/diagnostico/:id" element={<ComercialDiagnostico />} />
              <Route path="/admin/comercial/apresentar/:id" element={<ComercialApresentar />} />
              <Route path="/admin/agendamentos-video-maker" element={<AdminAgendamentosVideoMaker />} />
              <Route path="/selecionar-cliente" element={<SelecionarCliente />} />
              <Route path="/auth" element={<Auth />} />
              <Route path="/redefinir-senha" element={<RedefinirSenha />} />
              <Route path="/politica-privacidade" element={<PoliticaPrivacidade />} />
              <Route path="/termos-servico" element={<TermosServico />} />
              <Route path="/wa/:slug" element={<WaRedirect />} />
              <Route path="/plano/:token" element={<PlanoPublico />} />
              <Route path="/proposta/:token" element={<PropostaPublica />} />
              <Route path="/cadastro/:token" element={<CadastroPublico />} />

              {/* Central de Ajuda */}
              <Route path="/ajuda" element={<HelpHome />} />
              <Route path="/ajuda/ir" element={<HelpGo />} />
              <Route path="/ajuda/atlas" element={<HelpAtlas />} />
              <Route path="/ajuda/manual" element={<HelpManual />} />
              <Route path="/ajuda/tela/:slug" element={<HelpScreen />} />
              <Route path="/ajuda/tarefa/:slug" element={<HelpTask />} />

              {/* Rotas protegidas */}
              <Route path="/" element={<ProtectedRoute><Dashboard /></ProtectedRoute>} />
              <Route path="/leads" element={<ProtectedRoute><Leads /></ProtectedRoute>} />
              <Route path="/funis" element={<ProtectedRoute><Funis /></ProtectedRoute>} />
              <Route path="/kanban" element={<Navigate to="/funis" replace />} />
              <Route path="/whatsapp" element={<ProtectedRoute><WhatsApp /></ProtectedRoute>} />
              <Route path="/whatsapp-chat" element={<ProtectedRoute><WhatsAppChat /></ProtectedRoute>} />
              <Route path="/campanhas" element={<ProtectedRoute><Campanhas /></ProtectedRoute>} />
              <Route path="/plano-de-acao" element={<ProtectedRoute><PlanoDeAcao /></ProtectedRoute>} />
              <Route path="/agendamentos" element={<ProtectedRoute><Agendamentos /></ProtectedRoute>} />
              <Route path="/faturamento" element={<ProtectedRoute><FaturamentoCliente /></ProtectedRoute>} />
              <Route path="/links-rastreaveis" element={<ProtectedRoute><LinksRastreaveis /></ProtectedRoute>} />
              <Route path="/resources" element={<ProtectedRoute><Resources /></ProtectedRoute>} />
              <Route path="/social-calendar" element={<ProtectedRoute><SocialCalendar /></ProtectedRoute>} />
              <Route path="/social-posts" element={<ProtectedRoute><SocialPosts /></ProtectedRoute>} />
              <Route path="/settings/pipeline" element={<ProtectedRoute><PipelineSettings /></ProtectedRoute>} />
              <Route path="/settings/interests" element={<ProtectedRoute><InterestSettings /></ProtectedRoute>} />
              <Route path="/settings/niches" element={<ProtectedRoute><NicheSettings /></ProtectedRoute>} />
              <Route path="/settings/content" element={<ProtectedRoute><ContentSettings /></ProtectedRoute>} />
              <Route path="/settings/team" element={<ProtectedRoute><Team /></ProtectedRoute>} />
              <Route path="/settings/users" element={<ProtectedRoute><Users /></ProtectedRoute>} />
              <Route path="/escopo-trabalho" element={<ProtectedRoute><EscopoTrabalho /></ProtectedRoute>} />
              <Route path="/icp" element={<ProtectedRoute><ICPPage /></ProtectedRoute>} />
              <Route path="/persona" element={<ProtectedRoute><PersonaPage /></ProtectedRoute>} />
              <Route path="/biblioteca" element={<ProtectedRoute><BibliotecaPage /></ProtectedRoute>} />

              {/* ADD ALL CUSTOM ROUTES ABOVE THE CATCH-ALL "*" ROUTE */}
              <Route path="*" element={<NotFound />} />
            </Routes>
            </Suspense>
            </RouteBoundary>
            </TaskAlertProvider>
          </AuthProvider>
        </BrowserRouter>
      </TooltipProvider>
    </QueryClientProvider>;
};
export default App;

import { Building2, LogOut, UserCog, Calendar, Briefcase, ListTodo, FileText, BookOpen, TrendingUp, Bot, BarChart3, MessageSquareHeart, Video, MessagesSquare, HeartHandshake, BookOpenCheck, Handshake, Filter, FileSignature, Users2 } from 'lucide-react';
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  useSidebar,
} from '@/components/ui/sidebar';
import { NavLink } from '@/components/NavLink';
import { useAuth } from '@/hooks/useAuth';
import { useAccessProfile } from '@/hooks/useAccessProfile';

const allMenuItems = [
  { title: 'Clientes', url: '/admin', icon: Building2 },
  { title: 'Clientes Agência', url: '/admin/clientes', icon: Briefcase },
  { title: 'Movimentação Clientes', url: '/admin/clientes/movimentacao', icon: TrendingUp },
  { title: 'CS — Sucesso do Cliente', url: '/admin/cs', icon: HeartHandshake },
  { title: 'Reuniões', url: '/admin/reunioes-cliente', icon: Users2 },
  { title: 'Equipe da Agência', url: '/admin/equipe', icon: UserCog },
  { title: 'Chat da Equipe', url: '/admin/chat', icon: MessagesSquare },
  { title: 'Calendário Geral', url: '/admin/calendario', icon: Calendar },
  { title: 'Agendamentos Vídeo Maker', url: '/admin/agendamentos-video-maker', icon: Video },
  { title: 'Gestão de Tarefas', url: '/admin/tarefas', icon: ListTodo },
  { title: 'Modelos de Processo', url: '/admin/tarefas/modelos', icon: FileText },
  { title: 'Playbooks e Procedimentos', url: '/admin/playbooks', icon: BookOpen },
  { title: 'Agente de Tarefas (WA)', url: '/admin/agente-tarefas-wa', icon: Bot },
  { title: 'Relacionamento com Cliente', url: '/admin/relacionamento-cliente', icon: MessageSquareHeart },
  { title: 'Atividade Comercial', url: '/admin/atividade-comercial', icon: BarChart3 },
  { title: 'Comercial', url: '/admin/comercial', icon: Handshake },
  { title: 'Reuniões Comerciais', url: '/admin/comercial/reunioes', icon: Video },
  { title: 'Funil Comercial', url: '/admin/comercial/funil', icon: Filter },
  { title: 'Fechamentos', url: '/admin/comercial/fechamentos', icon: FileSignature },
  { title: 'Roteiro do Closer', url: '/admin/comercial/roteiro', icon: BookOpenCheck },
];

// Telas do Comercial: acesso estrito (canCommercial), inclusive para colaborador.
const commercialUrls = new Set(['/admin/comercial', '/admin/comercial/reunioes', '/admin/comercial/funil', '/admin/comercial/fechamentos', '/admin/comercial/roteiro']);

const collaboratorUrls = new Set(['/admin/clientes', '/admin/calendario', '/admin/agendamentos-video-maker', '/admin/tarefas', '/admin/playbooks', '/admin/relacionamento-cliente']);

export function AdminSidebar() {
  const { state } = useSidebar();
  const { signOut } = useAuth();
  const { isAdmin, staffRole, canChat, canCommercial } = useAccessProfile();
  const isCollapsed = state === 'collapsed';
  const isCollaborator = !isAdmin && !!staffRole && staffRole !== 'owner' && staffRole !== 'admin';

  const menuItems = (isCollaborator
    ? allMenuItems.filter((i) => collaboratorUrls.has(i.url) || i.url === '/admin/chat' || commercialUrls.has(i.url))
    : allMenuItems
  )
    .filter((i) => i.url !== '/admin/chat' || canChat)
    .filter((i) => !commercialUrls.has(i.url) || canCommercial);

  return (
    <Sidebar className={isCollapsed ? 'w-14' : 'w-60'} collapsible="icon">
      <SidebarHeader className="border-b p-4">
        <div className="flex items-center gap-2">
          <Building2 className="h-6 w-6 text-primary" />
          {!isCollapsed && <span className="font-bold text-xl">Painel Admin</span>}
        </div>
      </SidebarHeader>

      <SidebarContent>
        <SidebarGroup>
          <SidebarGroupLabel>Menu</SidebarGroupLabel>
          <SidebarGroupContent>
            <SidebarMenu>
              {menuItems.map((item) => (
                <SidebarMenuItem key={item.title}>
                  <SidebarMenuButton asChild>
                    <NavLink
                      to={item.url}
                      end
                      className="hover:bg-muted/50"
                      activeClassName="bg-muted text-primary font-medium"
                    >
                      <item.icon className="h-4 w-4" />
                      {!isCollapsed && <span>{item.title}</span>}
                    </NavLink>
                  </SidebarMenuButton>
                </SidebarMenuItem>
              ))}
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
      </SidebarContent>

      <SidebarFooter className="border-t p-2">
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton onClick={() => signOut()}>
              <LogOut className="h-4 w-4" />
              {!isCollapsed && <span>Sair</span>}
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarFooter>
    </Sidebar>
  );
}

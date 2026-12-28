import { LayoutDashboard, Users, Trello, GitBranch, MessageSquare, LogOut, Send, FolderOpen, Calendar, List, ArrowLeftRight, MessagesSquare, CalendarCheck, Link2, UsersRound, Sparkles, DollarSign, Target } from 'lucide-react';
import { useNavigate, useLocation } from 'react-router-dom';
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
import { useCurrentAccount } from '@/hooks/useCurrentAccount';
import { useStaffPermissions } from '@/hooks/useStaffPermissions';
import { useAccessProfile } from '@/hooks/useAccessProfile';
import { cn } from '@/lib/utils';

interface MenuItem {
  title: string;
  url: string;
  icon: any;
  permissionKey?: string;
  section: 'operacao' | 'conteudo' | 'config';
  agencyOnly?: boolean;
}

const menuItems: MenuItem[] = [
  { title: 'Dashboard',          url: '/',                  icon: LayoutDashboard, permissionKey: 'canDashboard', section: 'operacao' },
  { title: 'Leads',              url: '/leads',             icon: Users,           permissionKey: 'canLeads',     section: 'operacao' },
  { title: 'Funis',              url: '/funis',             icon: GitBranch,       permissionKey: 'canKanban',    section: 'operacao' },
  { title: 'Chat WhatsApp',      url: '/whatsapp-chat',     icon: MessagesSquare,  permissionKey: 'canWhatsapp',  section: 'operacao' },
  { title: 'WhatsApp',           url: '/whatsapp',          icon: MessageSquare,   permissionKey: 'canWhatsapp',  section: 'operacao' },
  { title: 'Campanhas',          url: '/campanhas',         icon: Send,            permissionKey: 'canCampaigns', section: 'operacao' },
  { title: 'Links Rastreáveis',  url: '/links-rastreaveis', icon: Link2,           permissionKey: 'canCampaigns', section: 'operacao' },
  { title: 'Plano de Ação',      url: '/plano-de-acao',     icon: Target,          section: 'operacao' },
  { title: 'Agendamentos',       url: '/agendamentos',      icon: CalendarCheck,   permissionKey: 'canCalendar',  section: 'operacao' },
  { title: 'Faturamento',        url: '/faturamento',       icon: DollarSign,      section: 'operacao', agencyOnly: true },

  { title: 'Calendário',         url: '/social-calendar',   icon: Calendar,        permissionKey: 'canCalendar',  section: 'conteudo' },
  { title: 'Conteúdos',          url: '/social-posts',      icon: List,            permissionKey: 'canCalendar',  section: 'conteudo' },
  { title: 'Arquivos',           url: '/resources',         icon: FolderOpen,      permissionKey: 'canFiles',     section: 'conteudo' },

  { title: 'Time',               url: '/settings/team',     icon: UsersRound,      permissionKey: 'canTeam',      section: 'config' },
];

const sectionLabels: Record<string, string> = {
  operacao: 'Operação',
  conteudo: 'Conteúdo',
  config: 'Configurações',
};

export function AppSidebar() {
  const { state } = useSidebar();
  const { signOut } = useAuth();
  const { currentAccountName, setCurrentAccount } = useCurrentAccount();
  const { isAdmin, isStaff } = useAccessProfile();
  const { permissions } = useStaffPermissions();
  const isCollapsed = state === 'collapsed';
  const navigate = useNavigate();
  const location = useLocation();

  const handleSwitchClient = () => {
    setCurrentAccount(null);
    navigate('/selecionar-cliente');
  };

  const showSwitchClient = isAdmin || permissions.isAgencyStaff || isStaff;

  const isAgencyUser = isAdmin || permissions.isAgencyStaff || isStaff;

  const visibleMenuItems = menuItems.filter(item => {
    // Telas internas da agência ficam escondidas para usuários do cliente
    if (item.agencyOnly) return isAgencyUser;
    if (isAdmin) return true;
    if (item.url === '/plano-de-acao') return true;
    if (permissions.isAgencyStaff && permissions.staffRole === 'colaborador') {
      return item.permissionKey ? permissions[item.permissionKey as keyof typeof permissions] === true : false;
    }
    if (item.url === '/social-posts') {
      return permissions.canCalendar && !permissions.isAgencyStaff;
    }
    return true;
  });

  const sections = ['operacao', 'conteudo', 'config'] as const;

  const accountInitial = currentAccountName?.[0]?.toUpperCase() || 'C';

  return (
    <Sidebar className={cn(isCollapsed ? 'w-14' : 'w-64')} collapsible="icon">
      <SidebarHeader className="border-b border-sidebar-border p-3">
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-gradient-to-br from-primary to-primary-dark text-primary-foreground shadow-sm">
            <Sparkles className="h-5 w-5" strokeWidth={2.25} />
          </div>
          {!isCollapsed && (
            <div className="flex min-w-0 flex-col">
              <span className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">CRM</span>
              <span className="truncate text-sm font-semibold text-foreground">
                {currentAccountName || 'Sua Agência'}
              </span>
            </div>
          )}
        </div>
      </SidebarHeader>

      <SidebarContent className="px-2 py-3">
        {sections.map(section => {
          const items = visibleMenuItems.filter(i => i.section === section);
          if (items.length === 0) return null;
          return (
            <SidebarGroup key={section} className="mb-1">
              {!isCollapsed && (
                <SidebarGroupLabel className="px-2 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground/70">
                  {sectionLabels[section]}
                </SidebarGroupLabel>
              )}
              <SidebarGroupContent>
                <SidebarMenu>
                  {items.map(item => {
                    const active = location.pathname === item.url;
                    return (
                      <SidebarMenuItem key={item.title}>
                        <SidebarMenuButton
                          asChild
                          tooltip={isCollapsed ? item.title : undefined}
                          className="group/item h-9 rounded-md px-2"
                        >
                          <NavLink
                            to={item.url}
                            end
                            className={cn(
                              'relative flex items-center gap-3 text-sm font-medium transition-colors',
                              active
                                ? 'bg-sidebar-accent text-sidebar-accent-foreground'
                                : 'text-sidebar-foreground/80 hover:bg-sidebar-accent/60 hover:text-sidebar-foreground'
                            )}
                          >
                            {active && (
                              <span className="absolute left-0 top-1/2 h-5 w-0.5 -translate-y-1/2 rounded-r-full bg-primary" />
                            )}
                            <item.icon className={cn('h-[18px] w-[18px] shrink-0', active && 'text-primary')} strokeWidth={active ? 2.25 : 1.75} />
                            {!isCollapsed && <span className="truncate">{item.title}</span>}
                          </NavLink>
                        </SidebarMenuButton>
                      </SidebarMenuItem>
                    );
                  })}
                </SidebarMenu>
              </SidebarGroupContent>
            </SidebarGroup>
          );
        })}
      </SidebarContent>

      <SidebarFooter className="border-t border-sidebar-border p-2">
        <SidebarMenu>
          {showSwitchClient && (
            <SidebarMenuItem>
              <SidebarMenuButton
                onClick={handleSwitchClient}
                tooltip={isCollapsed ? 'Trocar Cliente' : undefined}
                className="h-9 rounded-md px-2 text-sidebar-foreground/80 hover:text-sidebar-foreground"
              >
                <ArrowLeftRight className="h-[18px] w-[18px]" strokeWidth={1.75} />
                {!isCollapsed && <span className="text-sm">Trocar Cliente</span>}
              </SidebarMenuButton>
            </SidebarMenuItem>
          )}
          {!isCollapsed && currentAccountName && (
            <div className="flex items-center gap-2 rounded-md px-2 py-1.5">
              <div className="flex h-7 w-7 items-center justify-center rounded-full bg-primary/10 text-xs font-semibold text-primary">
                {accountInitial}
              </div>
              <span className="truncate text-xs text-muted-foreground">{currentAccountName}</span>
            </div>
          )}
          <SidebarMenuItem>
            <SidebarMenuButton
              onClick={() => signOut()}
              tooltip={isCollapsed ? 'Sair' : undefined}
              className="h-9 rounded-md px-2 text-destructive hover:bg-destructive/10 hover:text-destructive"
            >
              <LogOut className="h-[18px] w-[18px]" strokeWidth={1.75} />
              {!isCollapsed && <span className="text-sm">Sair</span>}
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarFooter>
    </Sidebar>
  );
}

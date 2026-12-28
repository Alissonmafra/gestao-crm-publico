import { useState } from 'react';
import { NavLink, useLocation, useNavigate } from 'react-router-dom';
import { LayoutDashboard, Users, Trello, GitBranch, MessagesSquare, MoreHorizontal, Send, FolderOpen, Calendar, List, ArrowLeftRight, MessageSquare, CalendarCheck, Link2, UsersRound, LogOut, Target } from 'lucide-react';
import { Sheet, SheetContent, SheetTrigger, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { useAuth } from '@/hooks/useAuth';
import { useCurrentAccount } from '@/hooks/useCurrentAccount';
import { useIsAdmin } from '@/hooks/useIsAdmin';
import { useStaffPermissions } from '@/hooks/useStaffPermissions';
import { useIsAgencyStaff } from '@/hooks/useIsAgencyStaff';
import { cn } from '@/lib/utils';

const primaryItems = [
  { title: 'Início',  url: '/',              icon: LayoutDashboard, key: 'canDashboard' },
  { title: 'Leads',   url: '/leads',         icon: Users,           key: 'canLeads' },
  { title: 'Funis',   url: '/funis',         icon: GitBranch,       key: 'canKanban' },
  { title: 'Chat',    url: '/whatsapp-chat', icon: MessagesSquare,  key: 'canWhatsapp' },
];

const moreItems = [
  { title: 'WhatsApp',           url: '/whatsapp',          icon: MessageSquare,   key: 'canWhatsapp' },
  { title: 'Campanhas',          url: '/campanhas',         icon: Send,            key: 'canCampaigns' },
  { title: 'Links Rastreáveis',  url: '/links-rastreaveis', icon: Link2,           key: 'canCampaigns' },
  { title: 'Plano de Ação',      url: '/plano-de-acao',     icon: Target,          key: 'always' },
  { title: 'Agendamentos',       url: '/agendamentos',      icon: CalendarCheck,   key: 'canCalendar' },
  { title: 'Calendário',         url: '/social-calendar',   icon: Calendar,        key: 'canCalendar' },
  { title: 'Conteúdos',          url: '/social-posts',      icon: List,            key: 'canCalendar' },
  { title: 'Arquivos',           url: '/resources',         icon: FolderOpen,      key: 'canFiles' },
  { title: 'Time',               url: '/settings/team',     icon: UsersRound,      key: 'canTeam' },
];

export function MobileBottomNav() {
  const { pathname } = useLocation();
  const [open, setOpen] = useState(false);
  const { signOut } = useAuth();
  const { setCurrentAccount, currentAccountName } = useCurrentAccount();
  const navigate = useNavigate();
  const { isAdmin } = useIsAdmin();
  const { permissions } = useStaffPermissions();
  const { isStaff } = useIsAgencyStaff();

  const canSee = (key?: string) => {
    if (isAdmin || key === 'always') return true;
    if (permissions.isAgencyStaff && permissions.staffRole === 'colaborador') {
      return key ? permissions[key as keyof typeof permissions] === true : false;
    }
    return true;
  };

  const visiblePrimary = primaryItems.filter(i => canSee(i.key));
  const visibleMore = moreItems.filter(i => canSee(i.key));
  const showSwitchClient = isAdmin || permissions.isAgencyStaff || isStaff;

  const handleSwitchClient = () => {
    setOpen(false);
    setCurrentAccount(null);
    navigate('/selecionar-cliente');
  };

  return (
    <>
      <nav className="fixed bottom-0 left-0 right-0 z-40 border-t border-border bg-background/95 backdrop-blur-md md:hidden pb-safe">
        <div className="flex items-center justify-around px-2 py-1.5">
          {visiblePrimary.map(item => {
            const active = pathname === item.url;
            return (
              <NavLink
                key={item.url}
                to={item.url}
                end
                className={cn(
                  'flex min-h-[48px] flex-1 flex-col items-center justify-center gap-0.5 rounded-md px-1 py-1 text-[11px] font-medium transition-colors',
                  active ? 'text-primary' : 'text-muted-foreground active:bg-muted'
                )}
              >
                <item.icon
                  className="h-[22px] w-[22px]"
                  strokeWidth={active ? 2.5 : 1.75}
                  fill={active ? 'currentColor' : 'none'}
                  fillOpacity={active ? 0.12 : 0}
                />
                <span>{item.title}</span>
              </NavLink>
            );
          })}
          <Sheet open={open} onOpenChange={setOpen}>
            <SheetTrigger asChild>
              <button
                className={cn(
                  'flex min-h-[48px] flex-1 flex-col items-center justify-center gap-0.5 rounded-md px-1 py-1 text-[11px] font-medium text-muted-foreground transition-colors active:bg-muted'
                )}
              >
                <MoreHorizontal className="h-[22px] w-[22px]" strokeWidth={1.75} />
                <span>Mais</span>
              </button>
            </SheetTrigger>
            <SheetContent side="bottom" className="h-[80vh] rounded-t-2xl p-0">
              <SheetHeader className="border-b p-4">
                <SheetTitle className="text-left">Menu</SheetTitle>
                {currentAccountName && (
                  <p className="text-left text-xs text-muted-foreground">{currentAccountName}</p>
                )}
              </SheetHeader>
              <div className="overflow-y-auto p-3">
                <div className="grid grid-cols-3 gap-2">
                  {visibleMore.map(item => (
                    <NavLink
                      key={item.url}
                      to={item.url}
                      onClick={() => setOpen(false)}
                      className={({ isActive }) =>
                        cn(
                          'flex flex-col items-center justify-center gap-2 rounded-xl border border-border bg-card p-4 text-xs font-medium text-foreground transition-colors active:bg-muted',
                          isActive && 'border-primary/50 bg-accent text-accent-foreground'
                        )
                      }
                    >
                      <item.icon className="h-6 w-6 text-primary" strokeWidth={1.75} />
                      <span className="text-center">{item.title}</span>
                    </NavLink>
                  ))}
                </div>

                <div className="mt-6 space-y-1">
                  {showSwitchClient && (
                    <button
                      onClick={handleSwitchClient}
                      className="flex w-full items-center gap-3 rounded-lg px-3 py-3 text-sm font-medium text-foreground transition-colors active:bg-muted"
                    >
                      <ArrowLeftRight className="h-5 w-5" />
                      Trocar Cliente
                    </button>
                  )}
                  <button
                    onClick={() => { setOpen(false); signOut(); }}
                    className="flex w-full items-center gap-3 rounded-lg px-3 py-3 text-sm font-medium text-destructive transition-colors active:bg-destructive/10"
                  >
                    <LogOut className="h-5 w-5" />
                    Sair
                  </button>
                </div>
              </div>
            </SheetContent>
          </Sheet>
        </div>
      </nav>
      {/* Spacer */}
      <div className="h-16 md:hidden" aria-hidden />
    </>
  );
}

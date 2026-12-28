import { useState } from 'react';
import { Search, Building2, ArrowLeftRight, X, TrendingUp, TrendingDown, Users, Volume2, VolumeX, CircleHelp } from 'lucide-react';
import { Input } from '@/components/ui/input';
import { SidebarTrigger } from '@/components/ui/sidebar';
import { useCurrentAccount } from '@/hooks/useCurrentAccount';
import { useStaffPermissions } from '@/hooks/useStaffPermissions';
import { useIsAgencyStaff } from '@/hooks/useIsAgencyStaff';
import { useIsAdmin } from '@/hooks/useIsAdmin';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { cn } from '@/lib/utils';
import { useSoundMuted } from '@/hooks/useSoundMuted';
import { toast } from 'sonner';


interface HeaderProps {
  searchTerm: string;
  onSearchChange: (value: string) => void;
  totalLeads: number;
  leadsGanhos: number;
  leadsPerdidos: number;
  showStats?: boolean;
}

export function Header({
  searchTerm,
  onSearchChange,
  totalLeads,
  leadsGanhos,
  leadsPerdidos,
  showStats = true,
}: HeaderProps) {
  const { currentAccountName, setCurrentAccount } = useCurrentAccount();
  const { permissions } = useStaffPermissions();
  const { isStaff } = useIsAgencyStaff();
  const { isAdmin } = useIsAdmin();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const [mobileSearchOpen, setMobileSearchOpen] = useState(false);
  const { muted, toggle: toggleMute } = useSoundMuted();


  const showSwitchClient = isAdmin || permissions.isAgencyStaff || isStaff;
  const accountInitial = currentAccountName?.[0]?.toUpperCase() || 'C';

  const handleSwitchClient = () => {
    setCurrentAccount(null);
    navigate('/selecionar-cliente');
  };

  return (
    <header className="sticky top-0 z-30 border-b border-border glass">
      <div className="mx-auto flex h-14 max-w-screen-2xl items-center gap-2 px-3 md:h-16 md:px-6">
        {/* Sidebar trigger - desktop only */}
        <div className="hidden md:flex">
          <SidebarTrigger />
        </div>

        {/* Account chip */}
        {currentAccountName && (
          <div className="flex min-w-0 items-center gap-2">
            <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-primary to-primary-dark text-xs font-semibold text-primary-foreground shadow-sm">
              {accountInitial}
            </div>
            <span className="hidden truncate text-sm font-medium text-foreground sm:inline">
              {currentAccountName}
            </span>
            {showSwitchClient && (
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="hidden h-7 w-7 sm:inline-flex"
                    onClick={handleSwitchClient}
                  >
                    <ArrowLeftRight className="h-3.5 w-3.5" />
                  </Button>
                </TooltipTrigger>
                <TooltipContent>Trocar Cliente</TooltipContent>
              </Tooltip>
            )}
          </div>
        )}

        {/* Desktop search */}
        <div className="hidden flex-1 justify-center md:flex">
          <div className="relative w-full max-w-md">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              placeholder="Buscar por nome, email, telefone, cidade..."
              value={searchTerm}
              onChange={(e) => onSearchChange(e.target.value)}
              className="h-9 rounded-lg border-border bg-muted/50 pl-9 text-sm focus-visible:bg-background"
            />
          </div>
        </div>

        {/* Spacer for mobile */}
        <div className="flex-1 md:hidden" />

        {/* Mobile search button */}
        <Button
          variant="ghost"
          size="icon"
          className="h-9 w-9 md:hidden"
          onClick={() => setMobileSearchOpen(true)}
        >
          <Search className="h-5 w-5" />
        </Button>

        {/* Mute notifications */}
        <Tooltip>
          <TooltipTrigger asChild>
            <Button
              variant="ghost"
              size="icon"
              className="h-9 w-9"
              onClick={() => {
                const next = toggleMute();
                toast.success(next ? 'Notificações sonoras silenciadas' : 'Notificações sonoras ativadas');
              }}
            >
              {muted ? <VolumeX className="h-5 w-5 text-muted-foreground" /> : <Volume2 className="h-5 w-5" />}
            </Button>
          </TooltipTrigger>
          <TooltipContent>{muted ? 'Ativar sons de notificação' : 'Silenciar sons de notificação'}</TooltipContent>
        </Tooltip>

        <Tooltip>
          <TooltipTrigger asChild>
            <Link
              to={`/ajuda/ir?rota=${encodeURIComponent(pathname)}`}
              className="inline-flex h-9 w-9 items-center justify-center rounded-md hover:bg-muted"
              aria-label="Como usar esta tela"
            >
              <CircleHelp className="h-5 w-5" />
            </Link>
          </TooltipTrigger>
          <TooltipContent>Como usar esta tela</TooltipContent>
        </Tooltip>

        {/* Desktop stats - compact pills */}
        {showStats && (
          <div className="hidden items-center gap-2 lg:flex">
            <StatPill icon={Users} label="Total" value={totalLeads} tone="primary" />
            <StatPill icon={TrendingUp} label="Ganhos" value={leadsGanhos} tone="success" />
            <StatPill icon={TrendingDown} label="Perdidos" value={leadsPerdidos} tone="destructive" />
          </div>
        )}
      </div>

      {/* Mobile stats - horizontal scroll chips */}
      {showStats && (totalLeads > 0 || leadsGanhos > 0 || leadsPerdidos > 0) && (
        <div className="flex gap-2 overflow-x-auto px-3 pb-2 scrollbar-none lg:hidden">
          <StatChip label="Total" value={totalLeads} tone="primary" />
          <StatChip label="Ganhos" value={leadsGanhos} tone="success" />
          <StatChip label="Perdidos" value={leadsPerdidos} tone="destructive" />
        </div>
      )}

      {/* Mobile fullscreen search */}
      {mobileSearchOpen && (
        <div className="fixed inset-0 z-50 flex flex-col bg-background animate-fade-in md:hidden">
          <div className="flex items-center gap-2 border-b border-border p-3">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                autoFocus
                placeholder="Buscar..."
                value={searchTerm}
                onChange={(e) => onSearchChange(e.target.value)}
                className="h-11 pl-9 text-base"
              />
            </div>
            <Button
              variant="ghost"
              size="icon"
              className="h-11 w-11"
              onClick={() => setMobileSearchOpen(false)}
            >
              <X className="h-5 w-5" />
            </Button>
          </div>
          <div className="flex-1 p-4 text-sm text-muted-foreground">
            Digite para filtrar.
          </div>
        </div>
      )}
    </header>
  );
}

interface StatPillProps {
  icon: React.ElementType;
  label: string;
  value: number;
  tone: 'primary' | 'success' | 'destructive';
}

const toneClasses: Record<StatPillProps['tone'], string> = {
  primary: 'text-primary bg-primary/10',
  success: 'text-success bg-success/10',
  destructive: 'text-destructive bg-destructive/10',
};

function StatPill({ icon: Icon, label, value, tone }: StatPillProps) {
  return (
    <div className="flex items-center gap-2 rounded-lg border border-border bg-card px-3 py-1.5">
      <div className={cn('flex h-7 w-7 items-center justify-center rounded-md', toneClasses[tone])}>
        <Icon className="h-3.5 w-3.5" />
      </div>
      <div className="leading-tight">
        <p className="text-[10px] font-medium uppercase tracking-wider text-muted-foreground">{label}</p>
        <p className="text-sm font-semibold text-foreground">{value}</p>
      </div>
    </div>
  );
}

function StatChip({ label, value, tone }: { label: string; value: number; tone: StatPillProps['tone'] }) {
  return (
    <div className={cn('flex shrink-0 items-center gap-1.5 rounded-full border border-border bg-card px-3 py-1', toneClasses[tone])}>
      <span className="text-[11px] font-medium uppercase tracking-wider opacity-80">{label}</span>
      <span className="text-sm font-semibold">{value}</span>
    </div>
  );
}

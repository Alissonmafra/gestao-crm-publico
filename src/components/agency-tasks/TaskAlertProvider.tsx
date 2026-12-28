import { useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { AlertTriangle, Clock, X, ListChecks } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useMyAgencyTasksAlert } from '@/hooks/useMyAgencyTasksAlert';
import { TaskAlertSheet } from './TaskAlertSheet';
import { TaskWelcomeDialog } from './TaskWelcomeDialog';
import { useAuth } from '@/hooks/useAuth';
import { useCurrentAccount } from '@/hooks/useCurrentAccount';

const PUBLIC_ROUTE_PREFIXES = [
  '/auth',
  '/admin-login',
  '/politica-privacidade',
  '/termos-servico',
  '/wa/',
  '/plano/',
  '/selecionar-cliente',
];

const SNOOZE_KEY = 'agency-tasks-alert-snooze-until';
const SNOOZE_MS = 10 * 60_000;

function getSnoozeUntil(): number {
  const v = localStorage.getItem(SNOOZE_KEY);
  return v ? parseInt(v, 10) || 0 : 0;
}

export function TaskAlertProvider({ children }: { children: React.ReactNode }) {
  const location = useLocation();
  const navigate = useNavigate();
  const isPublicRoute = PUBLIC_ROUTE_PREFIXES.some((p) =>
    location.pathname === p || location.pathname.startsWith(p === '/wa/' ? p : `${p}`)
  );
  const { isStaff, isAdmin, overdue, dueToday, total, tasks, markDone } = useMyAgencyTasksAlert(!isPublicRoute);
  const { user } = useAuth();
  const { currentAccountId } = useCurrentAccount();
  const [snoozeUntil, setSnoozeUntil] = useState<number>(() => getSnoozeUntil());
  const [sheetOpen, setSheetOpen] = useState(false);

  // Re-check snooze on route change & every 30s
  useEffect(() => {
    setSnoozeUntil(getSnoozeUntil());
  }, [location.pathname]);

  useEffect(() => {
    const id = setInterval(() => {
      const u = getSnoozeUntil();
      if (u && Date.now() > u) {
        localStorage.removeItem(SNOOZE_KEY);
        setSnoozeUntil(0);
      }
    }, 30_000);
    return () => clearInterval(id);
  }, []);

  const snoozed = snoozeUntil > Date.now();
  // Admin global pode ver pendências sem currentAccountId; staff comum exige conta selecionada
  const accountReady = isAdmin || !!currentAccountId;
  const visible =
    !!user && accountReady && !isPublicRoute && isStaff && total > 0 && !snoozed;
  const welcomeEnabled = !!user && accountReady && !isPublicRoute && isStaff;

  const tone: 'destructive' | 'warning' = overdue.length > 0 ? 'destructive' : 'warning';

  const handleSnooze = () => {
    const until = Date.now() + SNOOZE_MS;
    localStorage.setItem(SNOOZE_KEY, String(until));
    setSnoozeUntil(until);
  };

  return (
    <>
      {visible && (
        <div
          role="alert"
          aria-live="polite"
          className={`fixed top-0 inset-x-0 z-50 border-b shadow-sm ${
            tone === 'destructive'
              ? 'bg-destructive text-destructive-foreground border-destructive/60'
              : 'bg-amber-500 text-white border-amber-600'
          }`}
        >
          <div className="container mx-auto px-3 py-2 flex flex-wrap items-center gap-x-3 gap-y-2">
            <div className="flex items-center gap-2 min-w-0 flex-1">
              {tone === 'destructive' ? (
                <AlertTriangle className="h-4 w-4 shrink-0" />
              ) : (
                <Clock className="h-4 w-4 shrink-0" />
              )}
              <span className="text-sm font-medium truncate">
                {overdue.length > 0 && (
                  <>
                    {overdue.length} {overdue.length === 1 ? 'tarefa atrasada' : 'tarefas atrasadas'}
                  </>
                )}
                {overdue.length > 0 && dueToday.length > 0 && ' · '}
                {dueToday.length > 0 && (
                  <>
                    {dueToday.length} {dueToday.length === 1 ? 'vence hoje' : 'vencem hoje'}
                  </>
                )}
              </span>
            </div>

            <div className="flex items-center gap-2 ml-auto">
              <Button
                size="sm"
                variant="secondary"
                className="h-7 text-xs"
                onClick={() => setSheetOpen(true)}
              >
                <ListChecks className="h-3.5 w-3.5 mr-1" />
                Detalhes
              </Button>
              <Button
                size="sm"
                variant="secondary"
                className="h-7 text-xs"
                onClick={() => navigate('/admin/tarefas')}
              >
                Ver tarefas
              </Button>
              <Button
                size="sm"
                variant="ghost"
                className="h-7 text-xs hover:bg-white/20 hover:text-current"
                onClick={handleSnooze}
                title="Lembrar daqui a 10 minutos"
              >
                <X className="h-3.5 w-3.5 mr-1" />
                <span className="hidden sm:inline">Lembrar depois</span>
              </Button>
            </div>
          </div>
        </div>
      )}

      <div style={visible ? { paddingTop: 44 } : undefined}>{children}</div>

      <TaskAlertSheet
        open={sheetOpen}
        onOpenChange={setSheetOpen}
        tasks={tasks}
        onMarkDone={markDone}
      />

      <TaskWelcomeDialog
        userId={user?.id}
        tasks={tasks}
        overdueCount={overdue.length}
        dueTodayCount={dueToday.length}
        enabled={welcomeEnabled}
      />
    </>
  );
}

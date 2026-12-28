import { SidebarProvider, SidebarTrigger } from '@/components/ui/sidebar';
import { AdminSidebar } from './AdminSidebar';
import { TaskNotificationBell } from '@/components/agency-tasks/TaskNotificationBell';
import { Button } from '@/components/ui/button';
import { ArrowLeft, CircleHelp } from 'lucide-react';
import { Link, useLocation, useNavigate } from 'react-router-dom';

interface AdminLayoutProps {
  children: React.ReactNode;
}

export function AdminLayout({ children }: AdminLayoutProps) {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  return (
    <SidebarProvider>
      <div className="min-h-screen flex w-full">
        <AdminSidebar />
        <main className="flex-1 overflow-y-auto">
          <header className="sticky top-0 z-30 flex items-center justify-between gap-2 border-b bg-background/80 backdrop-blur px-4 h-12">
            <div className="flex items-center gap-2">
              <SidebarTrigger />
              <Button
                variant="ghost"
                size="sm"
                onClick={() => navigate('/selecionar-cliente')}
              >
                <ArrowLeft className="h-4 w-4 mr-1" />
                <span className="hidden sm:inline">Voltar para clientes</span>
              </Button>
            </div>
            <Link
              to={`/ajuda/ir?rota=${encodeURIComponent(pathname)}`}
              title="Como usar esta tela"
              aria-label="Como usar esta tela"
              className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-primary/30 bg-primary/10 text-primary hover:bg-primary/20 transition-colors"
            >
              <CircleHelp className="h-5 w-5" />
            </Link>
            <TaskNotificationBell />
          </header>
          {children}
        </main>
      </div>
    </SidebarProvider>
  );
}

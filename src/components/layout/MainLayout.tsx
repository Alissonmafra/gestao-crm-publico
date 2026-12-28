import { ReactNode } from 'react';
import { SidebarProvider } from '@/components/ui/sidebar';
import { AppSidebar } from './AppSidebar';
import { Header } from './Header';
import { MobileBottomNav } from './MobileBottomNav';

interface MainLayoutProps {
  children: ReactNode;
  searchTerm?: string;
  onSearchChange?: (value: string) => void;
  totalLeads?: number;
  leadsGanhos?: number;
  leadsPerdidos?: number;
  fullHeight?: boolean;
  showStats?: boolean;
  hideBottomNav?: boolean;
  hideHeader?: boolean;
}

export function MainLayout({
  children,
  searchTerm = '',
  onSearchChange = () => {},
  totalLeads = 0,
  leadsGanhos = 0,
  leadsPerdidos = 0,
  fullHeight = false,
  showStats = true,
  hideBottomNav = false,
  hideHeader = false,
}: MainLayoutProps) {
  return (
    <SidebarProvider>
      <div className="flex min-h-screen w-full bg-background">
        <div className="hidden md:block">
          <AppSidebar />
        </div>
        <div className="flex min-w-0 flex-1 flex-col">
          {!hideHeader && (
            <Header
              searchTerm={searchTerm}
              onSearchChange={onSearchChange}
              totalLeads={totalLeads}
              leadsGanhos={leadsGanhos}
              leadsPerdidos={leadsPerdidos}
              showStats={showStats}
            />
          )}
          <main className={`flex-1 ${fullHeight ? 'overflow-hidden' : ''}`}>
            {children}
          </main>
          {!hideBottomNav && <MobileBottomNav />}
        </div>
      </div>
    </SidebarProvider>
  );
}

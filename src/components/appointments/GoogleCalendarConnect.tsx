import { Calendar, Link2, Unlink, RefreshCw, Loader2, ChevronDown, Check } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { useGoogleCalendar } from '@/hooks/useGoogleCalendar';
import { useAppointments } from '@/hooks/useAppointments';
import { useEffect, useState } from 'react';

export function GoogleCalendarConnect() {
  const { 
    isConnected, 
    isLoading, 
    isConnecting, 
    calendars,
    selectedCalendarId,
    isLoadingCalendars,
    connect, 
    disconnect,
    listCalendars,
    selectCalendar,
  } = useGoogleCalendar();
  const { syncWithGoogle } = useAppointments();
  const [showCalendarSelect, setShowCalendarSelect] = useState(false);

  // Load calendars when connected
  useEffect(() => {
    if (isConnected && calendars.length === 0) {
      listCalendars();
    }
  }, [isConnected, calendars.length, listCalendars]);

  const handleSelectCalendar = async (calendarId: string) => {
    const success = await selectCalendar(calendarId);
    if (success) {
      setShowCalendarSelect(false);
      // Auto-sync after selecting calendar
      syncWithGoogle.mutate();
    }
  };

  const selectedCalendar = calendars.find(c => c.id === selectedCalendarId);

  if (isLoading) {
    return (
      <Card>
        <CardContent className="flex items-center justify-center py-8">
          <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
        </CardContent>
      </Card>
    );
  }

  return (
    <Card>
      <CardHeader className="pb-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-lg bg-primary/10">
              <Calendar className="h-5 w-5 text-primary" />
            </div>
            <div>
              <CardTitle className="text-lg">Google Calendar</CardTitle>
              <CardDescription>
                Sincronize seus agendamentos com o Google Calendar
              </CardDescription>
            </div>
          </div>
          <Badge variant={isConnected ? 'default' : 'secondary'}>
            {isConnected ? 'Conectado' : 'Desconectado'}
          </Badge>
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        {isConnected && (
          <div className="space-y-2">
            <p className="text-sm text-muted-foreground">Calendário selecionado:</p>
            <DropdownMenu open={showCalendarSelect} onOpenChange={setShowCalendarSelect}>
              <DropdownMenuTrigger asChild>
                <Button variant="outline" className="w-full justify-between" disabled={isLoadingCalendars}>
                  {isLoadingCalendars ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <>
                      <span className="truncate">
                        {selectedCalendar?.summary || selectedCalendarId || 'Selecione um calendário'}
                      </span>
                      <ChevronDown className="h-4 w-4 ml-2 shrink-0" />
                    </>
                  )}
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="start" className="w-[300px]">
                {calendars.length === 0 ? (
                  <DropdownMenuItem disabled>
                    Nenhum calendário encontrado
                  </DropdownMenuItem>
                ) : (
                  calendars.map((calendar) => (
                    <DropdownMenuItem
                      key={calendar.id}
                      onClick={() => handleSelectCalendar(calendar.id)}
                      className="flex items-center justify-between"
                    >
                      <div className="flex items-center gap-2 truncate">
                        {calendar.backgroundColor && (
                          <div 
                            className="w-3 h-3 rounded-full shrink-0" 
                            style={{ backgroundColor: calendar.backgroundColor }}
                          />
                        )}
                        <span className="truncate">{calendar.summary}</span>
                        {calendar.primary && (
                          <Badge variant="secondary" className="text-xs shrink-0">Principal</Badge>
                        )}
                      </div>
                      {selectedCalendarId === calendar.id && (
                        <Check className="h-4 w-4 shrink-0 ml-2" />
                      )}
                    </DropdownMenuItem>
                  ))
                )}
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        )}

        <div className="flex flex-wrap gap-2">
          {isConnected ? (
            <>
              <Button
                variant="outline"
                size="sm"
                onClick={() => syncWithGoogle.mutate()}
                disabled={syncWithGoogle.isPending}
              >
                {syncWithGoogle.isPending ? (
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                ) : (
                  <RefreshCw className="mr-2 h-4 w-4" />
                )}
                Sincronizar
              </Button>
              <Button
                variant="ghost"
                size="sm"
                onClick={disconnect}
                className="text-destructive hover:text-destructive"
              >
                <Unlink className="mr-2 h-4 w-4" />
                Desconectar
              </Button>
            </>
          ) : (
            <Button onClick={connect} disabled={isConnecting}>
              {isConnecting ? (
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              ) : (
                <Link2 className="mr-2 h-4 w-4" />
              )}
              Conectar Google Calendar
            </Button>
          )}
        </div>
      </CardContent>
    </Card>
  );
}

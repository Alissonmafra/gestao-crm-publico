import { useState } from 'react';
import { Bell } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Badge } from '@/components/ui/badge';
import { useNavigate } from 'react-router-dom';
import {
  useAgencyTaskNotifications,
  useMarkNotificationRead,
  useMarkAllNotificationsRead,
} from '@/hooks/useAgencyTaskNotifications';
import { format } from 'date-fns';
import { ptBR } from 'date-fns/locale';

export function TaskNotificationBell() {
  const { data: notifs = [] } = useAgencyTaskNotifications();
  const markRead = useMarkNotificationRead();
  const markAll = useMarkAllNotificationsRead();
  const [open, setOpen] = useState(false);
  const navigate = useNavigate();

  const unread = notifs.filter((n) => !n.read_at);

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button variant="ghost" size="icon" className="relative">
          <Bell className="h-5 w-5" />
          {unread.length > 0 && (
            <Badge className="absolute -top-1 -right-1 h-5 min-w-5 px-1 text-[10px] flex items-center justify-center bg-red-500 text-white">
              {unread.length}
            </Badge>
          )}
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-80 p-0" align="end">
        <div className="flex items-center justify-between p-3 border-b">
          <h4 className="font-semibold">Notificações</h4>
          {unread.length > 0 && (
            <Button variant="ghost" size="sm" onClick={() => markAll.mutate()}>
              Marcar todas
            </Button>
          )}
        </div>
        <ScrollArea className="max-h-96">
          {notifs.length === 0 && (
            <p className="text-sm text-muted-foreground text-center p-6">Sem notificações</p>
          )}
          {notifs.map((n) => (
            <button
              key={n.id}
              className={`w-full text-left p-3 border-b hover:bg-muted/50 ${
                !n.read_at ? 'bg-primary/5' : ''
              }`}
              onClick={() => {
                if (!n.read_at) markRead.mutate(n.id);
                setOpen(false);
                navigate('/admin/tarefas');
              }}
            >
              <p className="text-sm">{n.message}</p>
              <p className="text-xs text-muted-foreground mt-1">
                {format(new Date(n.created_at), "dd/MM HH:mm", { locale: ptBR })}
              </p>
            </button>
          ))}
        </ScrollArea>
      </PopoverContent>
    </Popover>
  );
}

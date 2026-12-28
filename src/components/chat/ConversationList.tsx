import { useState } from 'react';
import { Input } from '@/components/ui/input';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Badge } from '@/components/ui/badge';
import { Search, MessageCircle } from 'lucide-react';
import { format, isToday, formatDistanceToNow } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import { cn } from '@/lib/utils';

interface Conversation {
  id: string;
  nome: string;
  telefone: string;
  last_message_preview: string | null;
  ultima_interacao_at: string | null;
  has_unread_message: boolean;
  etapa_funil: string;
}

interface ConversationListProps {
  conversations: Conversation[];
  selectedId: string | null;
  onSelect: (id: string) => void;
  loading?: boolean;
}

export function ConversationList({ 
  conversations, 
  selectedId, 
  onSelect,
  loading 
}: ConversationListProps) {
  const [search, setSearch] = useState('');

  const filtered = conversations.filter(conv => 
    conv.nome.toLowerCase().includes(search.toLowerCase()) ||
    conv.telefone.includes(search)
  );

  if (loading) {
    return (
      <div className="flex items-center justify-center h-full">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary"></div>
      </div>
    );
  }

  return (
    <div className="flex flex-col h-full">
      {/* Search */}
      <div className="p-3 border-b">
        <div className="relative">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input
            placeholder="Buscar conversa..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="pl-9"
          />
        </div>
      </div>

      {/* Conversation list */}
      <ScrollArea className="flex-1">
        {filtered.length === 0 ? (
          <div className="flex flex-col items-center justify-center p-8 text-center text-muted-foreground">
            <MessageCircle className="h-12 w-12 mb-4 opacity-20" />
            <p>Nenhuma conversa encontrada</p>
          </div>
        ) : (
          <div className="divide-y">
            {filtered.map((conv) => (
              <button
                key={conv.id}
                onClick={() => onSelect(conv.id)}
                className={cn(
                  "w-full p-4 text-left hover:bg-muted/50 transition-colors",
                  selectedId === conv.id && "bg-muted",
                  conv.has_unread_message && "bg-green-50 dark:bg-green-950/20 border-l-4 border-green-500"
                )}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2">
                      <span className={cn(
                        "truncate",
                        conv.has_unread_message ? "font-semibold" : "font-medium"
                      )}>
                        {conv.nome}
                      </span>
                    </div>
                    <p className="text-sm text-muted-foreground truncate">
                      {conv.telefone}
                    </p>
                    {conv.last_message_preview && (
                      <p className={cn(
                        "text-sm truncate mt-1",
                        conv.has_unread_message ? "font-medium text-foreground" : "text-muted-foreground"
                      )}>
                        {conv.last_message_preview}
                      </p>
                    )}
                  </div>
                  <div className="flex flex-col items-end gap-1">
                    {conv.ultima_interacao_at && (
                      <span className={cn(
                        "text-xs whitespace-nowrap",
                        conv.has_unread_message ? "text-primary font-medium" : "text-muted-foreground"
                      )}>
                        {isToday(new Date(conv.ultima_interacao_at))
                          ? format(new Date(conv.ultima_interacao_at), 'HH:mm')
                          : formatDistanceToNow(new Date(conv.ultima_interacao_at), {
                              addSuffix: true,
                              locale: ptBR,
                            })
                        }
                      </span>
                    )}
                    {conv.has_unread_message && (
                      <Badge className="bg-green-500 hover:bg-green-600 text-white text-xs px-1.5 py-0 h-5 min-w-[20px] flex items-center justify-center">
                        Nova
                      </Badge>
                    )}
                  </div>
                </div>
              </button>
            ))}
          </div>
        )}
      </ScrollArea>
    </div>
  );
}

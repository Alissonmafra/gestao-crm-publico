import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
} from '@/components/ui/dropdown-menu';
import { Button } from '@/components/ui/button';
import { MessageCircle, ExternalLink, Smartphone, MessageSquare } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { Lead } from '@/types/lead';

interface WhatsAppActionsProps {
  lead: Lead;
  onMarkAsRead?: (leadId: string) => Promise<void>;
}

export function WhatsAppActions({ lead, onMarkAsRead }: WhatsAppActionsProps) {
  const navigate = useNavigate();

  // Normalizar telefone para formato internacional
  const normalizePhone = (phone: string) => {
    const digits = phone.replace(/\D/g, '');
    // Se tem 11 dígitos (BR sem código país), adiciona 55
    if (digits.length === 11) return `55${digits}`;
    // Se já tem 13 (55 + DDD + número), retorna direto
    if (digits.length === 13) return digits;
    return digits;
  };

  const phone = normalizePhone(lead.telefone);
  const waWebUrl = `https://wa.me/${phone}`;
  const waAppUrl = `whatsapp://send?phone=${phone}`;

  const handleOpenCrmChat = async (e: React.MouseEvent) => {
    e.stopPropagation();
    if (onMarkAsRead) await onMarkAsRead(lead.id);
    navigate(`/whatsapp-chat?leadId=${lead.id}`);
  };

  const handleOpenWhatsappWeb = async (e: React.MouseEvent) => {
    e.stopPropagation();
    if (onMarkAsRead) await onMarkAsRead(lead.id);
    window.open(waWebUrl, '_blank');
  };

  const handleOpenWhatsappApp = async (e: React.MouseEvent) => {
    e.stopPropagation();
    if (onMarkAsRead) await onMarkAsRead(lead.id);
    window.open(waAppUrl, '_blank');
  };

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild onClick={(e) => e.stopPropagation()}>
        <Button variant="ghost" size="icon" className="h-7 w-7">
          <MessageCircle className="h-3 w-3" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuItem onClick={handleOpenCrmChat}>
          <MessageSquare className="h-4 w-4 mr-2" />
          Responder pelo CRM
        </DropdownMenuItem>
        <DropdownMenuItem onClick={handleOpenWhatsappWeb}>
          <ExternalLink className="h-4 w-4 mr-2" />
          Abrir WhatsApp Web
        </DropdownMenuItem>
        <DropdownMenuItem onClick={handleOpenWhatsappApp}>
          <Smartphone className="h-4 w-4 mr-2" />
          Abrir App WhatsApp
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

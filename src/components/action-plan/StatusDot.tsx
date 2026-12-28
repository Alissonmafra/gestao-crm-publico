import { Check, AlertTriangle, AlertCircle, Circle, CircleDot, X } from 'lucide-react';
import { cn } from '@/lib/utils';

export type DotStatus = 'pendente' | 'em_andamento' | 'aguardando_cliente' | 'em_revisao' | 'concluido' | 'cancelado' | 'atrasado';

export function StatusDot({ status, className }: { status: DotStatus; className?: string }) {
  const base = 'h-4 w-4 shrink-0';
  switch (status) {
    case 'concluido': return <Check className={cn(base, 'text-success', className)} strokeWidth={3} />;
    case 'em_andamento':
    case 'em_revisao': return <CircleDot className={cn(base, 'text-primary', className)} />;
    case 'aguardando_cliente': return <AlertTriangle className={cn(base, 'text-warning', className)} />;
    case 'atrasado': return <AlertCircle className={cn(base, 'text-destructive', className)} />;
    case 'cancelado': return <X className={cn(base, 'text-muted-foreground', className)} />;
    default: return <Circle className={cn(base, 'text-muted-foreground', className)} />;
  }
}

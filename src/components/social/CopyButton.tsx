import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Check, Copy } from 'lucide-react';
import { toast } from 'sonner';

interface CopyButtonProps {
  value?: string | null;
  label?: string;
  className?: string;
}

/**
 * Botão de copiar disponível para todos os usuários (inclusive somente-leitura).
 */
export function CopyButton({ value, label, className }: CopyButtonProps) {
  const [copied, setCopied] = useState(false);

  if (!value) return null;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      toast.success(label ? `${label} copiado!` : 'Copiado!');
      setTimeout(() => setCopied(false), 1500);
    } catch {
      toast.error('Não foi possível copiar');
    }
  };

  return (
    <Button
      type="button"
      variant="ghost"
      size="icon"
      aria-label={label ? `Copiar ${label}` : 'Copiar'}
      title={label ? `Copiar ${label}` : 'Copiar'}
      onClick={handleCopy}
      className={className ?? 'h-7 w-7 shrink-0'}
    >
      {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
    </Button>
  );
}

import { Badge } from '@/components/ui/badge';
import { 
  Globe, 
  Search, 
  Music2, 
  Youtube, 
  TrendingUp, 
  Users, 
  Link, 
  HelpCircle,
  Instagram,
  MessageCircle
} from 'lucide-react';
import { cn } from '@/lib/utils';

interface LeadSourceBadgeProps {
  source?: string | null;
  className?: string;
  showIcon?: boolean;
}

const sourceConfig: Record<string, { 
  icon: React.ElementType; 
  className: string; 
  label: string;
}> = {
  'Meta Ads': {
    icon: Globe,
    className: 'bg-blue-100 text-blue-700 hover:bg-blue-100 dark:bg-blue-900/30 dark:text-blue-400',
    label: 'Meta Ads',
  },
  'Google Ads': {
    icon: Search,
    className: 'bg-green-100 text-green-700 hover:bg-green-100 dark:bg-green-900/30 dark:text-green-400',
    label: 'Google Ads',
  },
  'TikTok Ads': {
    icon: Music2,
    className: 'bg-purple-100 text-purple-700 hover:bg-purple-100 dark:bg-purple-900/30 dark:text-purple-400',
    label: 'TikTok Ads',
  },
  'YouTube Ads': {
    icon: Youtube,
    className: 'bg-red-100 text-red-700 hover:bg-red-100 dark:bg-red-900/30 dark:text-red-400',
    label: 'YouTube Ads',
  },
  'Tráfego Orgânico': {
    icon: TrendingUp,
    className: 'bg-gray-100 text-gray-700 hover:bg-gray-100 dark:bg-gray-800 dark:text-gray-400',
    label: 'Orgânico',
  },
  'Orgânico - Instagram': {
    icon: Instagram,
    className: 'bg-pink-100 text-pink-700 hover:bg-pink-100 dark:bg-pink-900/30 dark:text-pink-400',
    label: 'Orgânico IG',
  },
  'Orgânico - WhatsApp': {
    icon: MessageCircle,
    className: 'bg-emerald-100 text-emerald-700 hover:bg-emerald-100 dark:bg-emerald-900/30 dark:text-emerald-400',
    label: 'Orgânico WA',
  },
  'Indicação': {
    icon: Users,
    className: 'bg-amber-100 text-amber-700 hover:bg-amber-100 dark:bg-amber-900/30 dark:text-amber-400',
    label: 'Indicação',
  },
  'Direto': {
    icon: Link,
    className: 'bg-slate-100 text-slate-600 hover:bg-slate-100 dark:bg-slate-800 dark:text-slate-400',
    label: 'Direto',
  },
  'Não informado': {
    icon: HelpCircle,
    className: 'bg-gray-100 text-gray-500 hover:bg-gray-100 dark:bg-gray-800 dark:text-gray-500',
    label: 'N/I',
  },
};

export function LeadSourceBadge({ source, className, showIcon = true }: LeadSourceBadgeProps) {
  if (!source || source === 'Não informado') {
    return null;
  }

  const config = sourceConfig[source] || sourceConfig['Não informado'];
  const Icon = config.icon;

  return (
    <Badge 
      variant="secondary" 
      className={cn(
        'text-xs font-medium gap-1',
        config.className,
        className
      )}
    >
      {showIcon && <Icon className="h-3 w-3" />}
      {config.label}
    </Badge>
  );
}

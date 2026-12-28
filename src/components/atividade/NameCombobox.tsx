import { useState } from 'react';
import { Check, ChevronsUpDown } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from '@/components/ui/command';
import { cn } from '@/lib/utils';
import { ACTIVITY_LABELS, ActivityNameEntry } from '@/hooks/useCommercialActivities';

interface Props {
  value: string;
  onChange: (v: string) => void;
  options: ActivityNameEntry[];
  placeholder?: string;
}

export function NameCombobox({ value, onChange, options, placeholder }: Props) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState('');

  const selected = options.find((o) => o.name.trim().toLowerCase() === value.trim().toLowerCase());
  const typed = search.trim();

  return (
    <div className="space-y-1">
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <Button variant="outline" role="combobox" className="w-full justify-between font-normal">
            <span className={cn('truncate', !value && 'text-muted-foreground')}>
              {value || placeholder || 'Selecione ou digite'}
            </span>
            <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
          </Button>
        </PopoverTrigger>
        <PopoverContent className="w-[--radix-popover-trigger-width] p-0" align="start">
          <Command>
            <CommandInput placeholder="Buscar ou digitar nome…" value={search} onValueChange={setSearch} />
            <CommandList>
              <CommandEmpty className="p-2 text-sm text-muted-foreground">
                Nenhum nome no histórico.
              </CommandEmpty>
              {typed && !options.some((o) => o.name.trim().toLowerCase() === typed.toLowerCase()) && (
                <CommandGroup>
                  <CommandItem
                    value={`__novo__${typed}`}
                    onSelect={() => { onChange(typed); setOpen(false); setSearch(''); }}
                  >
                    Usar "{typed}"
                  </CommandItem>
                </CommandGroup>
              )}
              <CommandGroup heading="Histórico">
                {options.map((o) => (
                  <CommandItem
                    key={o.name}
                    value={o.name}
                    onSelect={() => { onChange(o.name); setOpen(false); setSearch(''); }}
                  >
                    <Check className={cn('mr-2 h-4 w-4', o.name === value ? 'opacity-100' : 'opacity-0')} />
                    <span className="truncate">{o.name}</span>
                  </CommandItem>
                ))}
              </CommandGroup>
            </CommandList>
          </Command>
        </PopoverContent>
      </Popover>
      {selected && selected.stages.length > 0 && (
        <p className="text-xs text-muted-foreground">
          Já lançado: {selected.stages.slice(0, 4).map((s) =>
            `${ACTIVITY_LABELS[s.kind]} (${new Date(s.date + 'T00:00:00').toLocaleDateString('pt-BR')})`
          ).join(' • ')}
          {selected.stages.length > 4 ? ' …' : ''}
        </p>
      )}
    </div>
  );
}

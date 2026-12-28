import { useState, useMemo } from 'react';
import { Check, ChevronsUpDown, Search, X } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from '@/components/ui/command';
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/components/ui/popover';

interface Lead {
  id: string;
  nome: string;
  telefone: string;
  email: string | null;
}

interface LeadSearchComboboxProps {
  leads: Lead[];
  value: string;
  onValueChange: (value: string) => void;
  isLoading?: boolean;
}

export function LeadSearchCombobox({
  leads,
  value,
  onValueChange,
  isLoading,
}: LeadSearchComboboxProps) {
  const [open, setOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');

  const selectedLead = useMemo(() => {
    return leads.find((lead) => lead.id === value);
  }, [leads, value]);

  const filteredLeads = useMemo(() => {
    if (!searchQuery) return leads.slice(0, 50); // Limit initial display
    
    const query = searchQuery.toLowerCase();
    return leads.filter(
      (lead) =>
        lead.nome.toLowerCase().includes(query) ||
        lead.telefone.includes(query) ||
        (lead.email && lead.email.toLowerCase().includes(query))
    ).slice(0, 50);
  }, [leads, searchQuery]);

  const handleClear = (e: React.MouseEvent) => {
    e.stopPropagation();
    onValueChange('');
    setSearchQuery('');
  };

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          variant="outline"
          role="combobox"
          aria-expanded={open}
          className="w-full justify-between font-normal"
          disabled={isLoading}
        >
          <div className="flex items-center gap-2 truncate">
            <Search className="h-4 w-4 text-muted-foreground shrink-0" />
            {selectedLead ? (
              <span className="truncate">{selectedLead.nome}</span>
            ) : (
              <span className="text-muted-foreground">
                {isLoading ? 'Carregando...' : 'Buscar lead por nome, telefone ou email...'}
              </span>
            )}
          </div>
          <div className="flex items-center gap-1 shrink-0">
            {selectedLead && (
              <X
                className="h-4 w-4 text-muted-foreground hover:text-foreground cursor-pointer"
                onClick={handleClear}
              />
            )}
            <ChevronsUpDown className="h-4 w-4 text-muted-foreground" />
          </div>
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-[400px] p-0 z-[100]" align="start">
        <Command shouldFilter={false}>
          <CommandInput
            placeholder="Digite nome, telefone ou email..."
            value={searchQuery}
            onValueChange={setSearchQuery}
          />
          <CommandList>
            <CommandEmpty>
              {searchQuery ? 'Nenhum lead encontrado.' : 'Digite para buscar...'}
            </CommandEmpty>
            <CommandGroup>
              {filteredLeads.map((lead) => (
                <CommandItem
                  key={lead.id}
                  value={lead.id}
                  onSelect={() => {
                    onValueChange(lead.id);
                    setOpen(false);
                    setSearchQuery('');
                  }}
                  className="flex flex-col items-start py-3"
                >
                  <div className="flex items-center gap-2 w-full">
                    <Check
                      className={cn(
                        'h-4 w-4 shrink-0',
                        value === lead.id ? 'opacity-100' : 'opacity-0'
                      )}
                    />
                    <div className="flex flex-col flex-1 min-w-0">
                      <span className="font-medium truncate">{lead.nome}</span>
                      <span className="text-xs text-muted-foreground truncate">
                        {lead.telefone}
                        {lead.email && ` • ${lead.email}`}
                      </span>
                    </div>
                  </div>
                </CommandItem>
              ))}
            </CommandGroup>
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}

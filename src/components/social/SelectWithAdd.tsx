import { useState } from 'react';
import { Plus } from 'lucide-react';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { ContentOption } from '@/hooks/useContentChannels';
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from '@/components/ui/tooltip';

interface SelectWithAddProps {
  options: ContentOption[];
  value: string;
  onChange: (value: string) => void;
  onAdd: (name: string) => Promise<ContentOption | null>;
  placeholder: string;
  addLabel: string;
  canAdd: boolean;
  disabled?: boolean;
}

export function SelectWithAdd({
  options,
  value,
  onChange,
  onAdd,
  placeholder,
  addLabel,
  canAdd,
  disabled,
}: SelectWithAddProps) {
  const [dialogOpen, setDialogOpen] = useState(false);
  const [newName, setNewName] = useState('');
  const [saving, setSaving] = useState(false);

  const handleAdd = async () => {
    if (!newName.trim()) return;

    setSaving(true);
    const result = await onAdd(newName.trim());
    setSaving(false);

    if (result) {
      onChange(result.name);
      setNewName('');
      setDialogOpen(false);
    }
  };

  return (
    <>
      <Select value={value} onValueChange={onChange} disabled={disabled}>
        <SelectTrigger>
          <SelectValue placeholder={placeholder} />
        </SelectTrigger>
        <SelectContent>
          {options
            .filter((option, index, self) => 
              self.findIndex(o => o.name.toLowerCase().trim() === option.name.toLowerCase().trim()) === index
            )
            .map((option) => (
              <SelectItem key={option.id} value={option.name}>
                {option.name}
              </SelectItem>
            ))}
          
          {canAdd ? (
            <div
              className="relative flex w-full cursor-pointer select-none items-center rounded-sm py-1.5 pl-2 pr-8 text-sm outline-none hover:bg-accent hover:text-accent-foreground text-primary font-medium"
              onClick={(e) => {
                e.preventDefault();
                e.stopPropagation();
                setDialogOpen(true);
              }}
            >
              <Plus className="mr-2 h-4 w-4" />
              {addLabel}
            </div>
          ) : (
            <TooltipProvider>
              <Tooltip>
                <TooltipTrigger asChild>
                  <div className="relative flex w-full cursor-not-allowed select-none items-center rounded-sm py-1.5 pl-2 pr-8 text-sm outline-none text-muted-foreground opacity-50">
                    <Plus className="mr-2 h-4 w-4" />
                    {addLabel}
                  </div>
                </TooltipTrigger>
                <TooltipContent>
                  <p>Só a equipe Agência pode criar novas opções</p>
                </TooltipContent>
              </Tooltip>
            </TooltipProvider>
          )}
        </SelectContent>
      </Select>

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="sm:max-w-[400px]">
          <DialogHeader>
            <DialogTitle>{addLabel}</DialogTitle>
          </DialogHeader>
          <div className="grid gap-4 py-4">
            <div className="grid gap-2">
              <Label htmlFor="name">Nome</Label>
              <Input
                id="name"
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder="Digite o nome..."
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleAdd();
                  }
                }}
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDialogOpen(false)}>
              Cancelar
            </Button>
            <Button onClick={handleAdd} disabled={!newName.trim() || saving}>
              {saving ? 'Salvando...' : 'Salvar'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

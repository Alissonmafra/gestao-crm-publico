import { useState, useEffect } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Switch } from '@/components/ui/switch';
import { supabase } from '@/integrations/supabase/client';
import { usePlaybookPermissions, useUpsertPlaybookPermission } from '@/hooks/usePlaybookPermissions';
import { Loader2 } from 'lucide-react';

interface StaffRow {
  id: string;
  user_id: string | null;
  name: string;
  email: string;
  role: string;
}

interface Props {
  open: boolean;
  onOpenChange: (v: boolean) => void;
}

export function PlaybookPermissionsDialog({ open, onOpenChange }: Props) {
  const { data: perms = [], isLoading: loadingPerms } = usePlaybookPermissions();
  const upsert = useUpsertPlaybookPermission();
  const [staff, setStaff] = useState<StaffRow[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!open) return;
    (async () => {
      setLoading(true);
      const { data } = await supabase
        .from('agency_staff')
        .select('id, user_id, name, email, role')
        .eq('is_active', true)
        .order('name');
      setStaff((data || []) as StaffRow[]);
      setLoading(false);
    })();
  }, [open]);

  function getPerm(userId: string) {
    return perms.find((p) => p.user_id === userId);
  }

  function toggle(userId: string, field: 'can_create' | 'can_edit' | 'can_delete', value: boolean) {
    const current = getPerm(userId) || {
      user_id: userId,
      can_create: false,
      can_edit: false,
      can_delete: false,
    };
    upsert.mutate({ ...current, [field]: value });
  }

  const eligibleStaff = staff.filter((s) => s.user_id && !['owner', 'admin'].includes(s.role));

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl max-h-[80vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Permissões de Playbooks</DialogTitle>
        </DialogHeader>
        <p className="text-sm text-muted-foreground -mt-2 mb-3">
          Donos e administradores da agência sempre têm acesso total. Defina abaixo o que cada
          colaborador pode fazer.
        </p>

        {(loading || loadingPerms) ? (
          <div className="flex justify-center py-8">
            <Loader2 className="h-6 w-6 animate-spin" />
          </div>
        ) : eligibleStaff.length === 0 ? (
          <p className="text-sm text-muted-foreground text-center py-6">
            Nenhum colaborador disponível.
          </p>
        ) : (
          <div className="space-y-2">
            <div className="grid grid-cols-[1fr_80px_80px_80px] items-center gap-2 px-3 py-2 text-xs font-medium text-muted-foreground">
              <span>Colaborador</span>
              <span className="text-center">Criar</span>
              <span className="text-center">Editar</span>
              <span className="text-center">Excluir</span>
            </div>
            {eligibleStaff.map((s) => {
              const p = getPerm(s.user_id!);
              return (
                <div
                  key={s.id}
                  className="grid grid-cols-[1fr_80px_80px_80px] items-center gap-2 px-3 py-2 rounded-md border"
                >
                  <div>
                    <div className="text-sm font-medium">{s.name}</div>
                    <div className="text-xs text-muted-foreground">{s.email}</div>
                  </div>
                  <div className="flex justify-center">
                    <Switch
                      checked={!!p?.can_create}
                      onCheckedChange={(v) => toggle(s.user_id!, 'can_create', v)}
                    />
                  </div>
                  <div className="flex justify-center">
                    <Switch
                      checked={!!p?.can_edit}
                      onCheckedChange={(v) => toggle(s.user_id!, 'can_edit', v)}
                    />
                  </div>
                  <div className="flex justify-center">
                    <Switch
                      checked={!!p?.can_delete}
                      onCheckedChange={(v) => toggle(s.user_id!, 'can_delete', v)}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}

import { useState, useEffect } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Label } from '@/components/ui/label';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Skeleton } from '@/components/ui/skeleton';
import { supabase } from '@/integrations/supabase/client';
import { useAgencyStaff, AgencyStaff } from '@/hooks/useAgencyStaff';

interface Account {
  id: string;
  name: string;
  slug: string;
}

interface Permission {
  account_id: string;
  can_dashboard: boolean;
  can_leads: boolean;
  can_kanban: boolean;
  can_whatsapp: boolean;
  can_campaigns: boolean;
  can_calendar: boolean;
  can_files: boolean;
  can_funnel_config: boolean;
  can_team: boolean;
  can_video_schedule: boolean;
}

interface StaffPermissionsDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  staff: AgencyStaff | null;
}

const permissionLabels = {
  can_dashboard: 'Dashboard',
  can_leads: 'Leads',
  can_kanban: 'Funis',
  can_whatsapp: 'WhatsApp',
  can_campaigns: 'Campanhas',
  can_calendar: 'Calendário de Conteúdo',
  can_files: 'Arquivos & Relatórios',
  can_funnel_config: 'Configurações do Funil',
  can_team: 'Time',
  can_video_schedule: 'Agendamentos Vídeo Maker',
};

const presets = {
  full: {
    label: 'Acesso Total',
    permissions: {
      can_dashboard: true,
      can_leads: true,
      can_kanban: true,
      can_whatsapp: true,
      can_campaigns: true,
      can_calendar: true,
      can_files: true,
      can_funnel_config: true,
      can_team: true,
      can_video_schedule: true,
    },
  },
  attendance: {
    label: 'Atendimento',
    permissions: {
      can_dashboard: true,
      can_leads: true,
      can_kanban: true,
      can_whatsapp: true,
      can_campaigns: true,
      can_calendar: false,
      can_files: false,
      can_funnel_config: false,
      can_team: false,
      can_video_schedule: false,
    },
  },
  view: {
    label: 'Visualização',
    permissions: {
      can_dashboard: true,
      can_leads: true,
      can_kanban: true,
      can_whatsapp: false,
      can_campaigns: false,
      can_calendar: true,
      can_files: true,
      can_funnel_config: false,
      can_team: false,
      can_video_schedule: false,
    },
  },
};

const defaultPermission: Omit<Permission, 'account_id'> = {
  can_dashboard: true,
  can_leads: true,
  can_kanban: true,
  can_whatsapp: false,
  can_campaigns: false,
  can_calendar: true,
  can_files: true,
  can_funnel_config: false,
  can_team: false,
  can_video_schedule: false,
};

export function StaffPermissionsDialog({ open, onOpenChange, staff }: StaffPermissionsDialogProps) {
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [permissions, setPermissions] = useState<Record<string, Permission>>({});
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const { getStaffPermissions, saveStaffPermissions } = useAgencyStaff();

  useEffect(() => {
    if (open && staff) {
      loadData();
    }
  }, [open, staff]);

  const loadData = async () => {
    if (!staff) return;
    setLoading(true);
    try {
      // Carregar todas as accounts
      const { data: accountsData } = await supabase
        .from('accounts')
        .select('id, name, slug')
        .order('name');

      setAccounts(accountsData || []);

      // Carregar permissões existentes
      const existingPerms = await getStaffPermissions(staff.id);
      const permsMap: Record<string, Permission> = {};
      
      existingPerms.forEach(p => {
        permsMap[p.account_id] = {
          account_id: p.account_id,
          can_dashboard: p.can_dashboard,
          can_leads: p.can_leads,
          can_kanban: p.can_kanban,
          can_whatsapp: p.can_whatsapp,
          can_campaigns: p.can_campaigns,
          can_calendar: p.can_calendar,
          can_files: p.can_files,
          can_funnel_config: p.can_funnel_config,
          can_team: p.can_team,
          can_video_schedule: p.can_video_schedule,
        };
      });

      setPermissions(permsMap);
    } catch (error) {
      console.error('Error loading data:', error);
    } finally {
      setLoading(false);
    }
  };

  const toggleAccountEnabled = (accountId: string) => {
    setPermissions(prev => {
      if (prev[accountId]) {
        const newPerms = { ...prev };
        delete newPerms[accountId];
        return newPerms;
      } else {
        return {
          ...prev,
          [accountId]: {
            account_id: accountId,
            ...defaultPermission,
          },
        };
      }
    });
  };

  const updatePermission = (accountId: string, key: keyof Omit<Permission, 'account_id'>, value: boolean) => {
    setPermissions(prev => ({
      ...prev,
      [accountId]: {
        ...prev[accountId],
        [key]: value,
      },
    }));
  };

  const applyPreset = (accountId: string, presetKey: keyof typeof presets) => {
    const preset = presets[presetKey];
    setPermissions(prev => ({
      ...prev,
      [accountId]: {
        account_id: accountId,
        ...preset.permissions,
      },
    }));
  };

  const handleSave = async () => {
    if (!staff) return;
    setSaving(true);
    try {
      const permsArray = Object.values(permissions).map(p => ({
        account_id: p.account_id,
        can_dashboard: p.can_dashboard,
        can_leads: p.can_leads,
        can_kanban: p.can_kanban,
        can_whatsapp: p.can_whatsapp,
        can_campaigns: p.can_campaigns,
        can_calendar: p.can_calendar,
        can_files: p.can_files,
        can_funnel_config: p.can_funnel_config,
        can_team: p.can_team,
        can_video_schedule: p.can_video_schedule,
      }));

      const result = await saveStaffPermissions(staff.id, permsArray);
      if (result.success) {
        onOpenChange(false);
      }
    } finally {
      setSaving(false);
    }
  };

  const isOwnerOrAdmin = staff?.role === 'owner' || staff?.role === 'admin';

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl max-h-[80vh]">
        <DialogHeader>
          <DialogTitle>
            Permissões de {staff?.name}
          </DialogTitle>
        </DialogHeader>

        {isOwnerOrAdmin ? (
          <div className="py-8 text-center text-muted-foreground">
            <p className="text-lg font-medium">Acesso Total</p>
            <p className="text-sm mt-2">
              Funcionários com papel de "{staff?.role}" têm acesso total a todos os CRMs.
            </p>
          </div>
        ) : loading ? (
          <div className="space-y-4 py-4">
            {[1, 2, 3].map(i => (
              <Skeleton key={i} className="h-24 w-full" />
            ))}
          </div>
        ) : (
          <ScrollArea className="max-h-[50vh] pr-4">
            <div className="space-y-6 py-4">
              {accounts.map(account => {
                const isEnabled = !!permissions[account.id];
                const perm = permissions[account.id];

                return (
                  <div key={account.id} className="border rounded-lg p-4">
                    <div className="flex items-center justify-between mb-3">
                      <div className="flex items-center gap-3">
                        <Checkbox
                          id={`account-${account.id}`}
                          checked={isEnabled}
                          onCheckedChange={() => toggleAccountEnabled(account.id)}
                        />
                        <Label htmlFor={`account-${account.id}`} className="font-medium cursor-pointer">
                          {account.name}
                        </Label>
                      </div>
                      {isEnabled && (
                        <div className="flex gap-2">
                          {Object.entries(presets).map(([key, preset]) => (
                            <Button
                              key={key}
                              variant="outline"
                              size="sm"
                              onClick={() => applyPreset(account.id, key as keyof typeof presets)}
                            >
                              {preset.label}
                            </Button>
                          ))}
                        </div>
                      )}
                    </div>

                    {isEnabled && perm && (
                      <div className="grid grid-cols-3 gap-3 ml-7">
                        {(Object.keys(permissionLabels) as Array<keyof typeof permissionLabels>).map(key => (
                          <div key={key} className="flex items-center gap-2">
                            <Checkbox
                              id={`${account.id}-${key}`}
                              checked={perm[key]}
                              onCheckedChange={(checked) => 
                                updatePermission(account.id, key, checked as boolean)
                              }
                            />
                            <Label 
                              htmlFor={`${account.id}-${key}`} 
                              className="text-sm cursor-pointer"
                            >
                              {permissionLabels[key]}
                            </Label>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}

              {accounts.length === 0 && (
                <p className="text-center text-muted-foreground py-8">
                  Nenhum cliente cadastrado
                </p>
              )}
            </div>
          </ScrollArea>
        )}

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancelar
          </Button>
          {!isOwnerOrAdmin && (
            <Button onClick={handleSave} disabled={saving}>
              {saving ? 'Salvando...' : 'Salvar Permissões'}
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

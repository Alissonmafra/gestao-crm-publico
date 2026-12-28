import { useState, useEffect } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Checkbox } from '@/components/ui/checkbox';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Building2, CheckSquare, Square, X } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';

export interface ClientPermission {
  accountId: string;
  accountName: string;
  canDashboard: boolean;
  canLeads: boolean;
  canKanban: boolean;
  canWhatsapp: boolean;
  canCampaigns: boolean;
  canCalendar: boolean;
  canFiles: boolean;
  canFunnelConfig: boolean;
  canTeam: boolean;
}

interface Account {
  id: string;
  name: string;
  slug: string;
}

interface ClientPermissionsFormProps {
  permissions: ClientPermission[];
  onChange: (permissions: ClientPermission[]) => void;
}

const permissionLabels: Record<string, string> = {
  canDashboard: 'Dashboard',
  canLeads: 'Leads',
  canKanban: 'Funis',
  canWhatsapp: 'WhatsApp',
  canCampaigns: 'Campanhas',
  canCalendar: 'Calendário',
  canFiles: 'Arquivos',
  canFunnelConfig: 'Config. Funil',
  canTeam: 'Time',
};

const permissionKeys = Object.keys(permissionLabels) as (keyof Omit<ClientPermission, 'accountId' | 'accountName'>)[];

export function ClientPermissionsForm({ permissions, onChange }: ClientPermissionsFormProps) {
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchAccounts = async () => {
      const { data } = await supabase
        .from('accounts')
        .select('id, name, slug')
        .order('name');
      setAccounts(data || []);
      setLoading(false);
    };
    fetchAccounts();
  }, []);

  const isAccountEnabled = (accountId: string) => {
    return permissions.some(p => p.accountId === accountId);
  };

  const toggleAccount = (account: Account) => {
    if (isAccountEnabled(account.id)) {
      onChange(permissions.filter(p => p.accountId !== account.id));
    } else {
      onChange([
        ...permissions,
        {
          accountId: account.id,
          accountName: account.name,
          canDashboard: true,
          canLeads: true,
          canKanban: true,
          canWhatsapp: false,
          canCampaigns: false,
          canCalendar: true,
          canFiles: true,
          canFunnelConfig: false,
          canTeam: false,
        },
      ]);
    }
  };

  const updatePermission = (accountId: string, key: keyof ClientPermission, value: boolean) => {
    onChange(
      permissions.map(p =>
        p.accountId === accountId ? { ...p, [key]: value } : p
      )
    );
  };

  const setAllPermissions = (accountId: string, value: boolean) => {
    onChange(
      permissions.map(p => {
        if (p.accountId !== accountId) return p;
        return {
          ...p,
          canDashboard: value,
          canLeads: value,
          canKanban: value,
          canWhatsapp: value,
          canCampaigns: value,
          canCalendar: value,
          canFiles: value,
          canFunnelConfig: value,
          canTeam: value,
        };
      })
    );
  };

  const applyPreset = (accountId: string, preset: 'full' | 'atendimento' | 'view') => {
    onChange(
      permissions.map(p => {
        if (p.accountId !== accountId) return p;
        
        if (preset === 'full') {
          return { ...p, canDashboard: true, canLeads: true, canKanban: true, canWhatsapp: true, canCampaigns: true, canCalendar: true, canFiles: true, canFunnelConfig: true, canTeam: true };
        }
        if (preset === 'atendimento') {
          return { ...p, canDashboard: true, canLeads: true, canKanban: true, canWhatsapp: true, canCampaigns: true, canCalendar: true, canFiles: true, canFunnelConfig: false, canTeam: false };
        }
        // view
        return { ...p, canDashboard: true, canLeads: true, canKanban: true, canWhatsapp: false, canCampaigns: false, canCalendar: true, canFiles: true, canFunnelConfig: false, canTeam: false };
      })
    );
  };

  if (loading) {
    return <div className="text-sm text-muted-foreground">Carregando clientes...</div>;
  }

  const enabledAccounts = permissions.filter(p => accounts.some(a => a.id === p.accountId));

  return (
    <div className="space-y-4">
      {/* Seleção de Clientes */}
      <div className="space-y-2">
        <Label>Clientes que este funcionário pode acessar</Label>
        <div className="flex flex-wrap gap-2">
          {accounts.map(account => (
            <Badge
              key={account.id}
              variant={isAccountEnabled(account.id) ? 'default' : 'outline'}
              className="cursor-pointer transition-colors"
              onClick={() => toggleAccount(account)}
            >
              <Building2 className="h-3 w-3 mr-1" />
              {account.name}
              {isAccountEnabled(account.id) && <X className="h-3 w-3 ml-1" />}
            </Badge>
          ))}
        </div>
        {accounts.length === 0 && (
          <p className="text-sm text-muted-foreground">Nenhum cliente cadastrado</p>
        )}
      </div>

      {/* Permissões por Cliente */}
      {enabledAccounts.length > 0 && (
        <div className="space-y-3">
          <Label>Permissões por cliente</Label>
          {enabledAccounts.map(perm => (
            <Card key={perm.accountId} className="border">
              <CardHeader className="py-3 px-4">
                <div className="flex items-center justify-between">
                  <CardTitle className="text-sm font-medium flex items-center gap-2">
                    <Building2 className="h-4 w-4" />
                    {perm.accountName}
                  </CardTitle>
                  <div className="flex gap-1">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="h-7 text-xs"
                      onClick={() => applyPreset(perm.accountId, 'full')}
                    >
                      Acesso Total
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="h-7 text-xs"
                      onClick={() => applyPreset(perm.accountId, 'atendimento')}
                    >
                      Atendimento
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="h-7 text-xs"
                      onClick={() => applyPreset(perm.accountId, 'view')}
                    >
                      Visualização
                    </Button>
                  </div>
                </div>
              </CardHeader>
              <CardContent className="py-3 px-4">
                <div className="grid grid-cols-3 gap-3">
                  {permissionKeys.map(key => (
                    <div key={key} className="flex items-center space-x-2">
                      <Checkbox
                        id={`${perm.accountId}-${key}`}
                        checked={perm[key] as boolean}
                        onCheckedChange={(checked) => updatePermission(perm.accountId, key, !!checked)}
                      />
                      <Label
                        htmlFor={`${perm.accountId}-${key}`}
                        className="text-sm font-normal cursor-pointer"
                      >
                        {permissionLabels[key]}
                      </Label>
                    </div>
                  ))}
                </div>
                <div className="flex gap-2 mt-3 pt-3 border-t">
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="h-7 text-xs"
                    onClick={() => setAllPermissions(perm.accountId, true)}
                  >
                    <CheckSquare className="h-3 w-3 mr-1" />
                    Marcar tudo
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="h-7 text-xs"
                    onClick={() => setAllPermissions(perm.accountId, false)}
                  >
                    <Square className="h-3 w-3 mr-1" />
                    Desmarcar tudo
                  </Button>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}

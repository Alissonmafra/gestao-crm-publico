import { useState, useEffect, useCallback } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { useCurrentAccount } from './useCurrentAccount';
import { useAccessProfile } from './useAccessProfile';

export interface TeamMember {
  id: string;
  name: string;
  email: string;
  source: 'account' | 'agency';
  role: string;
}

export function useAccountTeamMembers() {
  const [members, setMembers] = useState<TeamMember[]>([]);
  const [loading, setLoading] = useState(true);
  const { currentAccountId } = useCurrentAccount();
  const { isAdmin, isStaff, loading: accessLoading } = useAccessProfile();
  const isAgencyViewer = isAdmin || isStaff;

  const loadMembers = useCallback(async () => {
    if (accessLoading) return;
    if (!currentAccountId) {
      setMembers([]);
      setLoading(false);
      return;
    }

    try {
      setLoading(true);
      const allMembers: TeamMember[] = [];

      // 1. Buscar membros do account_users
      const { data: accountUsers, error: accountError } = await supabase
        .from('account_users')
        .select('user_id, role')
        .eq('account_id', currentAccountId);

      if (accountError) {
        console.error('Erro ao buscar account_users:', accountError);
      } else if (accountUsers && accountUsers.length > 0) {
        // 2. Buscar profiles dos user_ids encontrados
        const userIds = accountUsers.map(au => au.user_id);
        const { data: profiles, error: profilesError } = await supabase
          .from('profiles')
          .select('id, full_name, email')
          .in('id', userIds);

        if (profilesError) {
          console.error('Erro ao buscar profiles:', profilesError);
        } else if (profiles) {
          // Combinar dados
          accountUsers.forEach(au => {
            const profile = profiles.find(p => p.id === au.user_id);
            if (profile) {
              allMembers.push({
                id: profile.id,
                name: profile.full_name || profile.email || 'Sem nome',
                email: profile.email || '',
                source: 'account',
                role: au.role || 'member',
              });
            }
          });
        }
      }

      // 3. Funcionários da agência: equipe da agência vê todos os ativos;
      // clientes veem só os marcados nessa account
      let staffIds: string[] | null = null;
      if (!isAgencyViewer) {
        const { data: permissions, error: permError } = await supabase
          .from('staff_client_permissions')
          .select('staff_id')
          .eq('account_id', currentAccountId);
        if (permError) console.error('Erro ao buscar permissões:', permError);
        staffIds = (permissions || []).map(p => p.staff_id);
      }

      if (staffIds === null || staffIds.length > 0) {
        let q = supabase
          .from('agency_staff')
          .select('id, user_id, name, email, role')
          .eq('is_active', true);
        if (staffIds) q = q.in('id', staffIds);
        const { data: staffData, error: staffError } = await q;

        if (staffError) {
          console.error('Erro ao buscar agency_staff:', staffError);
        } else if (staffData) {
          staffData.forEach(staff => {
            if (staff.user_id) {
              // Evitar duplicatas
              const exists = allMembers.some(m => m.id === staff.user_id);
              if (!exists) {
                allMembers.push({
                  id: staff.user_id,
                  name: staff.name || 'Sem nome',
                  email: staff.email || '',
                  source: 'agency',
                  role: staff.role || 'colaborador',
                });
              }
            }
          });
        }
      }

      // Ordenar por nome
      allMembers.sort((a, b) => a.name.localeCompare(b.name));
      setMembers(allMembers);
    } catch (error) {
      console.error('Erro ao carregar membros do time:', error);
    } finally {
      setLoading(false);
    }
  }, [currentAccountId, isAgencyViewer, accessLoading]);

  useEffect(() => {
    loadMembers();
  }, [loadMembers]);

  return { members, loading, refresh: loadMembers };
}

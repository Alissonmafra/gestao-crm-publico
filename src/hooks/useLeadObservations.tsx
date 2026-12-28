import { useState, useEffect, useCallback } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/hooks/useAuth';

export interface LeadObservation {
  id: string;
  lead_id: string;
  account_id: string;
  content: string;
  created_by: string;
  created_by_name: string | null;
  created_at: string;
}

export function useLeadObservations(leadId: string | null) {
  const [observations, setObservations] = useState<LeadObservation[]>([]);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const { user } = useAuth();

  const fetchObservations = useCallback(async () => {
    if (!leadId) {
      setObservations([]);
      return;
    }
    setLoading(true);
    try {
      const { data, error } = await supabase
        .from('lead_observations')
        .select('*')
        .eq('lead_id', leadId)
        .order('created_at', { ascending: false });

      if (error) throw error;
      setObservations((data || []) as LeadObservation[]);
    } catch (err) {
      console.error('Erro ao carregar observações:', err);
    } finally {
      setLoading(false);
    }
  }, [leadId]);

  useEffect(() => {
    fetchObservations();
  }, [fetchObservations]);

  const addObservation = async (content: string, accountId: string) => {
    if (!leadId) throw new Error('Lead não identificado');
    if (!user) throw new Error('Sessão expirada — faça login novamente');
    if (!accountId) throw new Error('Conta do lead não identificada');

    setSaving(true);
    try {
      // Nome do autor (não bloqueia a gravação se o perfil falhar)
      let authorName = user.email || 'Usuário';
      const { data: profile } = await supabase
        .from('profiles')
        .select('full_name, email')
        .eq('id', user.id)
        .maybeSingle();
      authorName = profile?.full_name || profile?.email || authorName;

      const { data, error } = await supabase
        .from('lead_observations')
        .insert({
          lead_id: leadId,
          account_id: accountId,
          content,
          created_by: user.id,
          created_by_name: authorName,
        })
        .select('*')
        .single();

      if (error) throw error;

      // Atualização otimista: aparece na lista imediatamente
      if (data) {
        setObservations((prev) => [data as LeadObservation, ...prev]);
      }
      // Sincroniza em background
      fetchObservations();
      return data as LeadObservation;
    } finally {
      setSaving(false);
    }
  };

  return { observations, loading, saving, addObservation, refetch: fetchObservations };
}

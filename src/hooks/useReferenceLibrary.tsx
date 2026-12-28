import { useState, useEffect, useCallback } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { useCurrentAccount } from '@/hooks/useCurrentAccount';
import { toast } from 'sonner';

export type ReferenceKind = 'estudo' | 'referencia';

export interface ReferenceItem {
  id: string;
  account_id: string;
  kind: ReferenceKind;
  title: string;
  description: string | null;
  url: string | null;
  image_url: string | null;
  tags: string[] | null;
  created_by: string | null;
  created_at: string;
  updated_at: string;
}

export function useReferenceLibrary(kind: ReferenceKind) {
  const [items, setItems] = useState<ReferenceItem[]>([]);
  const [loading, setLoading] = useState(true);
  const { currentAccount } = useCurrentAccount();

  const fetchItems = useCallback(async () => {
    if (!currentAccount) {
      setLoading(false);
      return;
    }

    try {
      const { data, error } = await supabase
        .from('reference_library')
        .select('*')
        .eq('account_id', currentAccount.id)
        .eq('kind', kind)
        .order('created_at', { ascending: false });

      if (error) throw error;
      setItems((data || []) as ReferenceItem[]);
    } catch (error) {
      console.error('Erro ao buscar itens:', error);
      toast.error('Erro ao carregar biblioteca');
    } finally {
      setLoading(false);
    }
  }, [currentAccount, kind]);

  useEffect(() => {
    fetchItems();
  }, [fetchItems]);

  const createItem = async (itemData: {
    title: string;
    description?: string;
    url?: string;
    image_url?: string;
    tags?: string[];
  }) => {
    if (!currentAccount) return null;

    try {
      const { data: userData } = await supabase.auth.getUser();
      
      const { data, error } = await supabase
        .from('reference_library')
        .insert({
          account_id: currentAccount.id,
          kind,
          ...itemData,
          created_by: userData.user?.id,
        })
        .select()
        .single();

      if (error) throw error;
      
      setItems([data as ReferenceItem, ...items]);
      toast.success('Item adicionado com sucesso');
      return data;
    } catch (error: any) {
      console.error('Erro ao criar item:', error);
      toast.error(error.message || 'Erro ao criar item');
      return null;
    }
  };

  const updateItem = async (id: string, updates: Partial<Pick<ReferenceItem, 'title' | 'description' | 'url' | 'image_url' | 'tags'>>) => {
    try {
      const { data, error } = await supabase
        .from('reference_library')
        .update(updates)
        .eq('id', id)
        .select()
        .single();

      if (error) throw error;

      setItems(items.map(item => 
        item.id === id ? { ...item, ...data } as ReferenceItem : item
      ));
      toast.success('Item atualizado');
      return data;
    } catch (error: any) {
      console.error('Erro ao atualizar item:', error);
      toast.error(error.message || 'Erro ao atualizar item');
      return null;
    }
  };

  const deleteItem = async (id: string) => {
    try {
      const { error } = await supabase
        .from('reference_library')
        .delete()
        .eq('id', id);

      if (error) throw error;

      setItems(items.filter(item => item.id !== id));
      toast.success('Item excluído');
      return true;
    } catch (error: any) {
      console.error('Erro ao excluir item:', error);
      toast.error(error.message || 'Erro ao excluir item');
      return false;
    }
  };

  return {
    items,
    loading,
    refresh: fetchItems,
    createItem,
    updateItem,
    deleteItem,
  };
}

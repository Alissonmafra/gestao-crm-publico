import { useState, useEffect, useCallback } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { useCurrentAccount } from '@/hooks/useCurrentAccount';
import { toast } from 'sonner';

export type StrategyDocumentType = 'escopo' | 'icp' | 'persona';

export interface StrategyDocument {
  id: string;
  account_id: string;
  type: StrategyDocumentType;
  title: string;
  content: Record<string, any>;
  order_index: number;
  created_by: string | null;
  created_at: string;
  updated_at: string;
}

export function useStrategyDocuments(type: StrategyDocumentType) {
  const [documents, setDocuments] = useState<StrategyDocument[]>([]);
  const [loading, setLoading] = useState(true);
  const { currentAccount } = useCurrentAccount();

  const fetchDocuments = useCallback(async () => {
    if (!currentAccount) {
      setLoading(false);
      return;
    }

    try {
      const { data, error } = await supabase
        .from('strategy_documents')
        .select('*')
        .eq('account_id', currentAccount.id)
        .eq('type', type)
        .order('order_index', { ascending: true });

      if (error) throw error;
      setDocuments((data || []) as StrategyDocument[]);
    } catch (error) {
      console.error('Erro ao buscar documentos:', error);
      toast.error('Erro ao carregar documentos');
    } finally {
      setLoading(false);
    }
  }, [currentAccount, type]);

  useEffect(() => {
    fetchDocuments();
  }, [fetchDocuments]);

  const createDocument = async (title: string, content: Record<string, any> = {}) => {
    if (!currentAccount) return null;

    try {
      const { data: userData } = await supabase.auth.getUser();
      
      const { data, error } = await supabase
        .from('strategy_documents')
        .insert({
          account_id: currentAccount.id,
          type,
          title,
          content,
          created_by: userData.user?.id,
          order_index: documents.length,
        })
        .select()
        .single();

      if (error) throw error;
      
      setDocuments([...documents, data as StrategyDocument]);
      toast.success('Documento criado com sucesso');
      return data;
    } catch (error: any) {
      console.error('Erro ao criar documento:', error);
      toast.error(error.message || 'Erro ao criar documento');
      return null;
    }
  };

  const updateDocument = async (id: string, updates: Partial<Pick<StrategyDocument, 'title' | 'content' | 'order_index'>>) => {
    try {
      const { data, error } = await supabase
        .from('strategy_documents')
        .update(updates)
        .eq('id', id)
        .select()
        .single();

      if (error) throw error;

      setDocuments(documents.map(doc => 
        doc.id === id ? { ...doc, ...data } as StrategyDocument : doc
      ));
      toast.success('Documento atualizado');
      return data;
    } catch (error: any) {
      console.error('Erro ao atualizar documento:', error);
      toast.error(error.message || 'Erro ao atualizar documento');
      return null;
    }
  };

  const deleteDocument = async (id: string) => {
    try {
      const { error } = await supabase
        .from('strategy_documents')
        .delete()
        .eq('id', id);

      if (error) throw error;

      setDocuments(documents.filter(doc => doc.id !== id));
      toast.success('Documento excluído');
      return true;
    } catch (error: any) {
      console.error('Erro ao excluir documento:', error);
      toast.error(error.message || 'Erro ao excluir documento');
      return false;
    }
  };

  return {
    documents,
    loading,
    refresh: fetchDocuments,
    createDocument,
    updateDocument,
    deleteDocument,
  };
}

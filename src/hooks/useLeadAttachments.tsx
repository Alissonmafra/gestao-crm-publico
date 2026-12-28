import { useState, useEffect, useCallback } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { useToast } from '@/hooks/use-toast';
import { useCurrentAccount } from '@/hooks/useCurrentAccount';

interface LeadAttachment {
  id: string;
  lead_id: string;
  account_id: string;
  file_name: string;
  file_path: string;
  file_size: number | null;
  mime_type: string | null;
  uploaded_by: string | null;
  created_at: string;
}

export function useLeadAttachments(leadId: string | undefined) {
  const [attachments, setAttachments] = useState<LeadAttachment[]>([]);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const { toast } = useToast();
  const { currentAccountId } = useCurrentAccount();

  const loadAttachments = useCallback(async () => {
    if (!leadId) {
      setAttachments([]);
      setLoading(false);
      return;
    }

    try {
      setLoading(true);
      const { data, error } = await supabase
        .from('lead_attachments')
        .select('*')
        .eq('lead_id', leadId)
        .order('created_at', { ascending: false });

      if (error) throw error;
      setAttachments(data || []);
    } catch (error: any) {
      console.error('Erro ao carregar anexos:', error);
      toast({
        title: 'Erro ao carregar anexos',
        description: error.message,
        variant: 'destructive',
      });
    } finally {
      setLoading(false);
    }
  }, [leadId, toast]);

  useEffect(() => {
    loadAttachments();
  }, [loadAttachments]);

  const uploadFile = async (file: File) => {
    if (!leadId) {
      toast({
        title: 'Erro',
        description: 'Salve o lead antes de anexar arquivos',
        variant: 'destructive',
      });
      return null;
    }

    if (!currentAccountId) {
      toast({
        title: 'Erro',
        description: 'Selecione uma conta antes de anexar arquivos',
        variant: 'destructive',
      });
      return null;
    }

    try {
      setUploading(true);

      // Get user info
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) throw new Error('Usuário não autenticado');

      // Generate unique file path
      const fileExt = file.name.split('.').pop();
      const fileName = `${Date.now()}-${Math.random().toString(36).substring(7)}.${fileExt}`;
      const filePath = `${leadId}/${fileName}`;

      // Upload to storage
      const { error: uploadError } = await supabase.storage
        .from('lead-attachments')
        .upload(filePath, file);

      if (uploadError) throw uploadError;

      // Save to database
      const { data: attachment, error: dbError } = await supabase
        .from('lead_attachments')
        .insert({
          lead_id: leadId,
          account_id: currentAccountId,
          file_name: file.name,
          file_path: filePath,
          file_size: file.size,
          mime_type: file.type,
          uploaded_by: user.id,
        })
        .select()
        .single();

      if (dbError) throw dbError;

      setAttachments(prev => [attachment, ...prev]);
      toast({
        title: 'Arquivo anexado',
        description: `${file.name} foi anexado com sucesso`,
      });

      return attachment;
    } catch (error: any) {
      console.error('Erro ao fazer upload:', error);
      toast({
        title: 'Erro ao anexar arquivo',
        description: error.message,
        variant: 'destructive',
      });
      return null;
    } finally {
      setUploading(false);
    }
  };

  const deleteAttachment = async (attachmentId: string) => {
    try {
      const attachment = attachments.find(a => a.id === attachmentId);
      if (!attachment) return;

      // Delete from storage
      const { error: storageError } = await supabase.storage
        .from('lead-attachments')
        .remove([attachment.file_path]);

      if (storageError) throw storageError;

      // Delete from database
      const { error: dbError } = await supabase
        .from('lead_attachments')
        .delete()
        .eq('id', attachmentId);

      if (dbError) throw dbError;

      setAttachments(prev => prev.filter(a => a.id !== attachmentId));
      toast({
        title: 'Arquivo removido',
        description: `${attachment.file_name} foi removido`,
      });
    } catch (error: any) {
      console.error('Erro ao excluir anexo:', error);
      toast({
        title: 'Erro ao excluir arquivo',
        description: error.message,
        variant: 'destructive',
      });
    }
  };

  const downloadFile = async (attachment: LeadAttachment) => {
    try {
      const { data, error } = await supabase.storage
        .from('lead-attachments')
        .createSignedUrl(attachment.file_path, 60); // 60 seconds expiry

      if (error) throw error;

      // Open in new tab
      window.open(data.signedUrl, '_blank');
    } catch (error: any) {
      console.error('Erro ao baixar arquivo:', error);
      toast({
        title: 'Erro ao baixar arquivo',
        description: error.message,
        variant: 'destructive',
      });
    }
  };

  return {
    attachments,
    loading,
    uploading,
    uploadFile,
    deleteAttachment,
    downloadFile,
    refetch: loadAttachments,
  };
}

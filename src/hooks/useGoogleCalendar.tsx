import { useState, useEffect, useCallback } from 'react';
import { useCurrentAccount } from './useCurrentAccount';
import { supabase } from '@/integrations/supabase/client';
import { useToast } from '@/hooks/use-toast';

interface GoogleCalendar {
  id: string;
  summary: string;
  primary: boolean;
  accessRole: string;
  backgroundColor?: string;
}

export function useGoogleCalendar() {
  const { currentAccountId } = useCurrentAccount();
  const { toast } = useToast();
  const [isConnected, setIsConnected] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [isConnecting, setIsConnecting] = useState(false);
  const [calendars, setCalendars] = useState<GoogleCalendar[]>([]);
  const [selectedCalendarId, setSelectedCalendarId] = useState<string | null>(null);
  const [isLoadingCalendars, setIsLoadingCalendars] = useState(false);

  const checkConnection = useCallback(async () => {
    if (!currentAccountId) {
      setIsLoading(false);
      return;
    }

    try {
      const session = await supabase.auth.getSession();
      const response = await fetch(
        `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/google-calendar-auth?action=status&account_id=${currentAccountId}`,
        {
          headers: {
            Authorization: `Bearer ${session.data.session?.access_token}`,
          },
        }
      );

      const result = await response.json();
      setIsConnected(result.connected || false);
      if (result.calendar_id) {
        setSelectedCalendarId(result.calendar_id);
      }
    } catch (error) {
      console.error('Error checking Google Calendar connection:', error);
      setIsConnected(false);
    } finally {
      setIsLoading(false);
    }
  }, [currentAccountId]);

  useEffect(() => {
    checkConnection();
  }, [checkConnection]);

  const listCalendars = useCallback(async () => {
    if (!currentAccountId || !isConnected) return [];

    setIsLoadingCalendars(true);
    try {
      const session = await supabase.auth.getSession();
      const response = await fetch(
        `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/google-calendar?action=list-calendars&account_id=${currentAccountId}`,
        {
          headers: {
            Authorization: `Bearer ${session.data.session?.access_token}`,
          },
        }
      );

      const result = await response.json();
      
      if (result.error) {
        throw new Error(result.error);
      }

      setCalendars(result.calendars || []);
      return result.calendars || [];
    } catch (error) {
      console.error('Error listing calendars:', error);
      toast({
        title: 'Erro',
        description: 'Falha ao listar calendários',
        variant: 'destructive',
      });
      return [];
    } finally {
      setIsLoadingCalendars(false);
    }
  }, [currentAccountId, isConnected, toast]);

  const selectCalendar = useCallback(async (calendarId: string) => {
    if (!currentAccountId) return false;

    try {
      const session = await supabase.auth.getSession();
      const response = await fetch(
        `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/google-calendar?action=select-calendar`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${session.data.session?.access_token}`,
          },
          body: JSON.stringify({ 
            account_id: currentAccountId,
            calendar_id: calendarId 
          }),
        }
      );

      const result = await response.json();
      
      if (result.error) {
        throw new Error(result.error);
      }

      setSelectedCalendarId(calendarId);
      toast({
        title: 'Calendário selecionado',
        description: 'O calendário foi selecionado com sucesso',
      });
      return true;
    } catch (error) {
      console.error('Error selecting calendar:', error);
      toast({
        title: 'Erro',
        description: 'Falha ao selecionar calendário',
        variant: 'destructive',
      });
      return false;
    }
  }, [currentAccountId, toast]);

  const connect = useCallback(async () => {
    if (!currentAccountId) {
      toast({
        title: 'Erro',
        description: 'Selecione uma conta primeiro',
        variant: 'destructive',
      });
      return;
    }

    setIsConnecting(true);

    try {
      const response = await fetch(
        `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/google-calendar-auth?action=get-auth-url&account_id=${currentAccountId}`,
        {
          headers: {
            Authorization: `Bearer ${(await supabase.auth.getSession()).data.session?.access_token}`,
          },
        }
      );

      const { url, error } = await response.json();

      if (error) {
        throw new Error(error);
      }

      // Open popup for OAuth
      const popup = window.open(url, 'google-calendar-auth', 'width=600,height=700');

      // Listen for success message from popup
      const handleMessage = async (event: MessageEvent) => {
        if (event.data?.type === 'google-calendar-success') {
          setIsConnected(true);
          toast({
            title: 'Sucesso!',
            description: 'Google Calendar conectado com sucesso',
          });
          popup?.close();
          window.removeEventListener('message', handleMessage);
          setIsConnecting(false);
          
          // Fetch available calendars after connecting
          await listCalendars();
        } else if (event.data?.type === 'google-calendar-error') {
          toast({
            title: 'Erro',
            description: event.data.error || 'Falha na conexão',
            variant: 'destructive',
          });
          popup?.close();
          window.removeEventListener('message', handleMessage);
          setIsConnecting(false);
        }
      };

      window.addEventListener('message', handleMessage);

      // Check if popup was closed manually
      const checkClosed = setInterval(() => {
        if (popup?.closed) {
          clearInterval(checkClosed);
          window.removeEventListener('message', handleMessage);
          setIsConnecting(false);
          // Re-check connection status
          checkConnection();
        }
      }, 1000);
    } catch (error) {
      console.error('Error connecting to Google Calendar:', error);
      toast({
        title: 'Erro',
        description: 'Falha ao conectar com Google Calendar',
        variant: 'destructive',
      });
      setIsConnecting(false);
    }
  }, [currentAccountId, toast, checkConnection, listCalendars]);

  const disconnect = useCallback(async () => {
    if (!currentAccountId) return;

    try {
      const response = await fetch(
        `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/google-calendar-auth?action=disconnect`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${(await supabase.auth.getSession()).data.session?.access_token}`,
          },
          body: JSON.stringify({ account_id: currentAccountId }),
        }
      );

      const result = await response.json();

      if (result.success) {
        setIsConnected(false);
        setCalendars([]);
        setSelectedCalendarId(null);
        toast({
          title: 'Desconectado',
          description: 'Google Calendar desconectado',
        });
      } else {
        throw new Error(result.error);
      }
    } catch (error) {
      console.error('Error disconnecting Google Calendar:', error);
      toast({
        title: 'Erro',
        description: 'Falha ao desconectar',
        variant: 'destructive',
      });
    }
  }, [currentAccountId, toast]);

  return {
    isConnected,
    isLoading,
    isConnecting,
    calendars,
    selectedCalendarId,
    isLoadingCalendars,
    connect,
    disconnect,
    checkConnection,
    listCalendars,
    selectCalendar,
  };
}

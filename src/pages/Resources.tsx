import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '@/hooks/useAuth';
import { useCurrentAccount } from '@/hooks/useCurrentAccount';
import { MainLayout } from '@/components/layout/MainLayout';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { supabase } from '@/integrations/supabase/client';
import { ExternalLink, FileText, FolderOpen } from 'lucide-react';

interface AccountData {
  reportei_url: string | null;
  drive_folder_url: string | null;
}

export default function Resources() {
  const navigate = useNavigate();
  const { user, loading: authLoading } = useAuth();
  const { currentAccountId } = useCurrentAccount();
  const [accountData, setAccountData] = useState<AccountData | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!authLoading && !user) {
      navigate('/auth');
    }
  }, [user, authLoading, navigate]);

  useEffect(() => {
    const loadAccountData = async () => {
      if (!currentAccountId) {
        setLoading(false);
        return;
      }

      try {
        const { data, error } = await supabase
          .from('accounts')
          .select('reportei_url, drive_folder_url')
          .eq('id', currentAccountId)
          .single();

        if (error) throw error;
        setAccountData(data);
      } catch (error) {
        console.error('Erro ao carregar dados da conta:', error);
      } finally {
        setLoading(false);
      }
    };

    loadAccountData();
  }, [currentAccountId]);

  const openExternalLink = (url: string) => {
    const newWindow = window.open(url, '_blank', 'noopener,noreferrer');
    if (newWindow) newWindow.opener = null;
  };

  if (authLoading || loading) {
    return <div className="flex items-center justify-center min-h-screen">Carregando...</div>;
  }

  return (
    <MainLayout>
      <div className="container mx-auto px-4 py-6">
        <div className="mb-6">
          <h1 className="text-3xl font-bold mb-2">Arquivos & Relatórios</h1>
          <p className="text-muted-foreground">
            Acesse seus relatórios e arquivos importantes
          </p>
        </div>

        <div className="grid gap-6 md:grid-cols-2">
          <Card>
            <CardHeader>
              <div className="flex items-center gap-2">
                <FileText className="h-5 w-5 text-primary" />
                <CardTitle>Relatório de Resultados</CardTitle>
              </div>
              <CardDescription>
                Acesse o painel completo de métricas e resultados do seu negócio no Reportei
              </CardDescription>
            </CardHeader>
            <CardContent>
              {accountData?.reportei_url ? (
                <Button 
                  onClick={() => openExternalLink(accountData.reportei_url!)}
                  className="w-full"
                >
                  <ExternalLink className="mr-2 h-4 w-4" />
                  Abrir Relatório
                </Button>
              ) : (
                <div className="text-center p-4 bg-muted rounded-lg">
                  <p className="text-sm text-muted-foreground">
                    Link ainda não configurado. Entre em contato com a Sua Agência para configurar.
                  </p>
                </div>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <div className="flex items-center gap-2">
                <FolderOpen className="h-5 w-5 text-primary" />
                <CardTitle>Pasta no Google Drive</CardTitle>
              </div>
              <CardDescription>
                Todos os arquivos, criativos e documentos do seu projeto
              </CardDescription>
            </CardHeader>
            <CardContent>
              {accountData?.drive_folder_url ? (
                <Button 
                  onClick={() => openExternalLink(accountData.drive_folder_url!)}
                  className="w-full"
                >
                  <FolderOpen className="mr-2 h-4 w-4" />
                  Abrir Pasta
                </Button>
              ) : (
                <div className="text-center p-4 bg-muted rounded-lg">
                  <p className="text-sm text-muted-foreground">
                    Link ainda não configurado. Entre em contato com a Sua Agência para configurar.
                  </p>
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </MainLayout>
  );
}

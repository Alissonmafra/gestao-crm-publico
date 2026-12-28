import { useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '@/hooks/useAuth';
import { MainLayout } from '@/components/layout/MainLayout';
import { WhatsAppCampaigns } from '@/components/whatsapp/WhatsAppCampaigns';

export default function Campanhas() {
  const navigate = useNavigate();
  const { user, loading: authLoading } = useAuth();

  useEffect(() => {
    if (!authLoading && !user) {
      navigate('/auth');
    }
  }, [user, authLoading, navigate]);

  if (authLoading) {
    return <div className="flex items-center justify-center min-h-screen">Carregando...</div>;
  }

  return (
    <MainLayout>
      <div className="container mx-auto px-4 py-6">
        <WhatsAppCampaigns />
      </div>
    </MainLayout>
  );
}

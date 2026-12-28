import { useSearchParams } from 'react-router-dom';
import { BookOpenCheck, Loader2, Lock } from 'lucide-react';
import { AdminLayout } from '@/components/layout/AdminLayout';
import { PainelRoteiro, type AbaRoteiro } from '@/components/comercial/RoteiroCloser';
import { useAccessProfile } from '@/hooks/useAccessProfile';

/**
 * O roteiro do closer em página própria — para deixar aberto numa segunda
 * janela/monitor enquanto a tela do cliente é compartilhada.
 */
export default function AdminComercialRoteiro() {
  const [p] = useSearchParams();
  const { canCommercial, loading } = useAccessProfile();
  const aba = (['roteiro', 'objecoes', 'concessoes'].includes(p.get('aba') || '') ? p.get('aba') : 'roteiro') as AbaRoteiro;
  const fase = p.get('fase') === 'proposta' ? 'proposta' : 'diagnostico';

  return (
    <AdminLayout>
      <div className="p-4 md:p-8 max-w-2xl space-y-5">
        <div>
          <h1 className="text-3xl font-bold text-slate-900 flex items-center gap-3">
            <BookOpenCheck className="w-7 h-7 text-primary shrink-0" /> Roteiro do closer
          </h1>
          <p className="text-muted-foreground text-sm">Etapas da reunião, respostas às objeções e o que pode ou não ser concedido.</p>
        </div>
        {loading ? (
          <div className="py-16 flex justify-center"><Loader2 className="w-6 h-6 animate-spin text-primary" /></div>
        ) : !canCommercial ? (
          <div className="rounded-2xl border bg-card p-8 text-center text-sm text-muted-foreground">
            <Lock className="w-6 h-6 mx-auto mb-2" />
            Você não tem acesso ao Comercial. Peça a um administrador para liberar em Equipe da Agência.
          </div>
        ) : (
          <PainelRoteiro abaInicial={aba} faseInicial={fase} chave={p.get('chave') || undefined} />
        )}
      </div>
    </AdminLayout>
  );
}

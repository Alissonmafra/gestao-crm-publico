import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { Loader2, Lock } from 'lucide-react';
import { useAuth } from '@/hooks/useAuth';
import { useAccessProfile } from '@/hooks/useAccessProfile';
import { agora, useDocsComercial, useDocumento } from '@/lib/comercial/docs';
import type { Proposta } from '@/lib/comercial/comercial';
import { tituloDaProposta } from '@/lib/comercial/exportar';
import { VisualizadorProposta, dadosDoDeck } from '@/components/comercial/VisualizadorProposta';

/**
 * Apresentação da proposta em tela cheia — fora do AdminLayout, porque é a
 * tela projetada para o cliente. Equipe apenas (login + acesso ao Comercial);
 * usa o SNAPSHOT da linha salvo na proposta, então reeditar o cadastro depois
 * não muda uma proposta já apresentada. Com `?imprimir=1` abre direto no
 * documento e chama a impressão (a lista usa isto num iframe oculto para
 * exportar o PDF sem abrir a apresentação).
 */
export default function ComercialApresentar() {
  const { id = '' } = useParams();
  const [busca] = useSearchParams();
  const navigate = useNavigate();
  const imprimir = busca.get('imprimir') === '1';
  const { user, loading: authLoading } = useAuth();
  const { canCommercial, loading: perfilLoading } = useAccessProfile();
  const { atualizar } = useDocsComercial();

  useEffect(() => {
    if (!authLoading && !user) navigate('/auth', { replace: true });
  }, [authLoading, user, navigate]);

  const { data: proposta, hasLoaded } = useDocumento<Proposta>('propostas', canCommercial ? id : null);
  // a mudança aparece na hora; a gravação segue em paralelo
  const [local, setLocal] = useState<Partial<Proposta>>({});
  const dados = useMemo(() => (proposta ? dadosDoDeck({ ...proposta, ...local }) : null), [proposta, local]);

  if (authLoading || perfilLoading || !user || (canCommercial && !hasLoaded)) {
    return (
      <div className="min-h-screen bg-[#07070C] flex items-center justify-center">
        <Loader2 className="w-8 h-8 animate-spin text-[#F58634]" />
      </div>
    );
  }

  if (!canCommercial) {
    return (
      <div className="min-h-screen bg-[#07070C] flex items-center justify-center text-center px-6">
        <div>
          <Lock className="w-6 h-6 mx-auto mb-3 text-[#9A98AE]" />
          <p className="text-white font-bold">Sem acesso ao Comercial</p>
          <p className="text-sm text-[#9A98AE] mt-1">Peça a um administrador para liberar em Equipe da Agência.</p>
        </div>
      </div>
    );
  }

  if (!proposta || !dados) {
    return (
      <div className="min-h-screen bg-[#07070C] flex items-center justify-center text-center px-6">
        <div>
          <p className="text-white font-bold">Proposta não encontrada</p>
          <p className="text-sm text-[#9A98AE] mt-1">Ela pode ter sido apagada, ou o seu usuário não tem acesso ao Comercial.</p>
        </div>
      </div>
    );
  }

  return (
    <VisualizadorProposta dados={dados} titulo={tituloDaProposta(proposta.restaurante, proposta.decisor)}
      imprimirAoAbrir={imprimir}
      // grava na proposta: o link e o PDF enviados depois saem como foi mostrado
      aoMudarPreco={imprimir ? undefined : (m) => {
        const mudanca: Partial<Proposta> = {
          ...(m.destaque ? { destaquePreco: m.destaque } : {}),
          ...(m.pix !== undefined ? { exibirPix: m.pix } : {}),
          ...(m.boleto !== undefined ? { exibirBoleto: m.boleto } : {}),
        };
        setLocal((l) => ({ ...l, ...mudanca }));
        atualizar('propostas', proposta.id, { ...mudanca, atualizadoEm: agora() })
          .catch(() => window.alert('Não consegui salvar a mudança do preço. Confira a conexão.'));
      }}
      aoFechar={imprimir ? undefined : () => { window.close(); setTimeout(() => navigate('/admin/comercial?aba=gerador'), 150); }} />
  );
}

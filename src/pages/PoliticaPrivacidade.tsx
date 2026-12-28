import { Link } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import { Button } from '@/components/ui/button';

export default function PoliticaPrivacidade() {
  return (
    <div className="min-h-screen bg-background">
      <div className="max-w-4xl mx-auto px-4 py-12">
        <Button variant="ghost" asChild className="mb-8">
          <Link to="/">
            <ArrowLeft className="mr-2 h-4 w-4" />
            Voltar
          </Link>
        </Button>

        <h1 className="text-3xl font-bold mb-8">Política de Privacidade</h1>
        
        <div className="prose prose-neutral dark:prose-invert max-w-none space-y-6">
          <p className="text-muted-foreground">
            Última atualização: {new Date().toLocaleDateString('pt-BR')}
          </p>

          <section className="space-y-4">
            <h2 className="text-xl font-semibold">1. Introdução</h2>
            <p>
              A Sua Agência ("nós", "nosso" ou "empresa") está comprometida em proteger sua privacidade. 
              Esta Política de Privacidade explica como coletamos, usamos, divulgamos e protegemos suas 
              informações quando você utiliza nossa plataforma de gestão.
            </p>
          </section>

          <section className="space-y-4">
            <h2 className="text-xl font-semibold">2. Informações que Coletamos</h2>
            <p>Podemos coletar os seguintes tipos de informações:</p>
            <ul className="list-disc pl-6 space-y-2">
              <li>
                <strong>Informações de Conta:</strong> Nome, endereço de e-mail, número de telefone 
                e outras informações fornecidas durante o cadastro.
              </li>
              <li>
                <strong>Dados do Google Calendar:</strong> Quando você conecta sua conta do Google Calendar, 
                acessamos seus eventos de calendário para sincronizar agendamentos. Apenas lemos e criamos 
                eventos relacionados aos agendamentos da plataforma.
              </li>
              <li>
                <strong>Dados de Leads:</strong> Informações sobre leads e clientes que você cadastra 
                na plataforma.
              </li>
              <li>
                <strong>Dados de Uso:</strong> Informações sobre como você interage com nossa plataforma.
              </li>
            </ul>
          </section>

          <section className="space-y-4">
            <h2 className="text-xl font-semibold">3. Uso do Google Calendar</h2>
            <p>
              Nossa integração com o Google Calendar é utilizada exclusivamente para:
            </p>
            <ul className="list-disc pl-6 space-y-2">
              <li>Sincronizar agendamentos criados na plataforma com seu Google Calendar</li>
              <li>Exibir eventos do seu calendário na visualização de agendamentos</li>
              <li>Criar, atualizar e excluir eventos relacionados aos agendamentos</li>
            </ul>
            <p>
              <strong>Não compartilhamos</strong> seus dados do Google Calendar com terceiros. 
              Os tokens de acesso são armazenados de forma segura e criptografada.
            </p>
          </section>

          <section className="space-y-4">
            <h2 className="text-xl font-semibold">4. Como Usamos Suas Informações</h2>
            <p>Utilizamos as informações coletadas para:</p>
            <ul className="list-disc pl-6 space-y-2">
              <li>Fornecer, manter e melhorar nossos serviços</li>
              <li>Processar e gerenciar seus agendamentos</li>
              <li>Sincronizar dados com serviços integrados (como Google Calendar)</li>
              <li>Enviar comunicações relacionadas ao serviço</li>
              <li>Proteger contra atividades fraudulentas</li>
            </ul>
          </section>

          <section className="space-y-4">
            <h2 className="text-xl font-semibold">5. Compartilhamento de Informações</h2>
            <p>
              Não vendemos, alugamos ou compartilhamos suas informações pessoais com terceiros, 
              exceto nas seguintes circunstâncias:
            </p>
            <ul className="list-disc pl-6 space-y-2">
              <li>Com seu consentimento explícito</li>
              <li>Para cumprir obrigações legais</li>
              <li>Para proteger nossos direitos e segurança</li>
              <li>Com provedores de serviços que nos auxiliam na operação da plataforma</li>
            </ul>
          </section>

          <section className="space-y-4">
            <h2 className="text-xl font-semibold">6. Segurança dos Dados</h2>
            <p>
              Implementamos medidas de segurança técnicas e organizacionais adequadas para proteger 
              suas informações contra acesso não autorizado, alteração, divulgação ou destruição. 
              Isso inclui criptografia de dados em trânsito e em repouso.
            </p>
          </section>

          <section className="space-y-4">
            <h2 className="text-xl font-semibold">7. Seus Direitos</h2>
            <p>Você tem o direito de:</p>
            <ul className="list-disc pl-6 space-y-2">
              <li>Acessar suas informações pessoais</li>
              <li>Corrigir dados incorretos</li>
              <li>Solicitar a exclusão de seus dados</li>
              <li>Revogar o acesso ao Google Calendar a qualquer momento</li>
              <li>Exportar seus dados</li>
            </ul>
          </section>

          <section className="space-y-4">
            <h2 className="text-xl font-semibold">8. Retenção de Dados</h2>
            <p>
              Mantemos suas informações pelo tempo necessário para fornecer nossos serviços 
              ou conforme exigido por lei. Quando você desconecta o Google Calendar ou 
              encerra sua conta, removemos os tokens de acesso e dados associados.
            </p>
          </section>

          <section className="space-y-4">
            <h2 className="text-xl font-semibold">9. Alterações nesta Política</h2>
            <p>
              Podemos atualizar esta Política de Privacidade periodicamente. Notificaremos 
              você sobre quaisquer alterações significativas por meio da plataforma ou por e-mail.
            </p>
          </section>

          <section className="space-y-4">
            <h2 className="text-xl font-semibold">10. Contato</h2>
            <p>
              Se você tiver dúvidas sobre esta Política de Privacidade, entre em contato conosco:
            </p>
            <ul className="list-none space-y-1">
              <li><strong>E-mail:</strong> admin@example.com</li>
              <li><strong>Website:</strong> example.com</li>
            </ul>
          </section>
        </div>
      </div>
    </div>
  );
}

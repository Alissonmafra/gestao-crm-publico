import { Link } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import { Button } from '@/components/ui/button';

export default function TermosServico() {
  return (
    <div className="min-h-screen bg-background">
      <div className="max-w-4xl mx-auto px-4 py-12">
        <Button variant="ghost" asChild className="mb-8">
          <Link to="/">
            <ArrowLeft className="mr-2 h-4 w-4" />
            Voltar
          </Link>
        </Button>

        <h1 className="text-3xl font-bold mb-8">Termos de Serviço</h1>
        
        <div className="prose prose-neutral dark:prose-invert max-w-none space-y-6">
          <p className="text-muted-foreground">
            Última atualização: {new Date().toLocaleDateString('pt-BR')}
          </p>

          <section className="space-y-4">
            <h2 className="text-xl font-semibold">1. Aceitação dos Termos</h2>
            <p>
              Ao acessar e usar a plataforma Sua Agência ("Serviço"), você concorda em cumprir 
              e estar vinculado a estes Termos de Serviço. Se você não concordar com qualquer 
              parte destes termos, não poderá acessar o Serviço.
            </p>
          </section>

          <section className="space-y-4">
            <h2 className="text-xl font-semibold">2. Descrição do Serviço</h2>
            <p>
              A Sua Agência é uma plataforma de gestão que oferece:
            </p>
            <ul className="list-disc pl-6 space-y-2">
              <li>Gestão de leads e funil de vendas</li>
              <li>Calendário de conteúdo para redes sociais</li>
              <li>Agendamento de compromissos com integração ao Google Calendar</li>
              <li>Gestão de equipe e permissões</li>
              <li>Campanhas de WhatsApp</li>
            </ul>
          </section>

          <section className="space-y-4">
            <h2 className="text-xl font-semibold">3. Conta de Usuário</h2>
            <p>Para usar o Serviço, você deve:</p>
            <ul className="list-disc pl-6 space-y-2">
              <li>Fornecer informações precisas e completas durante o registro</li>
              <li>Manter a segurança de sua senha e conta</li>
              <li>Notificar-nos imediatamente sobre qualquer uso não autorizado</li>
              <li>Ser responsável por todas as atividades em sua conta</li>
            </ul>
          </section>

          <section className="space-y-4">
            <h2 className="text-xl font-semibold">4. Integrações de Terceiros</h2>
            <h3 className="text-lg font-medium">4.1 Google Calendar</h3>
            <p>
              Ao conectar sua conta do Google Calendar, você autoriza nosso aplicativo a:
            </p>
            <ul className="list-disc pl-6 space-y-2">
              <li>Ler eventos do seu calendário</li>
              <li>Criar novos eventos relacionados aos agendamentos</li>
              <li>Atualizar e excluir eventos criados pela plataforma</li>
            </ul>
            <p>
              Você pode revogar este acesso a qualquer momento através das configurações 
              da plataforma ou diretamente nas configurações de segurança da sua conta Google.
            </p>
          </section>

          <section className="space-y-4">
            <h2 className="text-xl font-semibold">5. Uso Aceitável</h2>
            <p>Você concorda em não usar o Serviço para:</p>
            <ul className="list-disc pl-6 space-y-2">
              <li>Violar qualquer lei ou regulamento aplicável</li>
              <li>Enviar spam ou mensagens não solicitadas</li>
              <li>Distribuir vírus ou código malicioso</li>
              <li>Tentar acessar contas de outros usuários</li>
              <li>Interferir no funcionamento do Serviço</li>
              <li>Coletar informações de outros usuários sem consentimento</li>
            </ul>
          </section>

          <section className="space-y-4">
            <h2 className="text-xl font-semibold">6. Propriedade Intelectual</h2>
            <p>
              O Serviço e seu conteúdo original, recursos e funcionalidades são de propriedade 
              da Sua Agência e são protegidos por leis de direitos autorais, marcas registradas 
              e outras leis de propriedade intelectual.
            </p>
            <p>
              Você mantém a propriedade de todo o conteúdo que você enviar ou criar através 
              do Serviço, incluindo dados de leads e agendamentos.
            </p>
          </section>

          <section className="space-y-4">
            <h2 className="text-xl font-semibold">7. Privacidade</h2>
            <p>
              O uso do Serviço também é regido por nossa{' '}
              <Link to="/politica-privacidade" className="text-primary hover:underline">
                Política de Privacidade
              </Link>
              , que descreve como coletamos, usamos e protegemos suas informações pessoais.
            </p>
          </section>

          <section className="space-y-4">
            <h2 className="text-xl font-semibold">8. Limitação de Responsabilidade</h2>
            <p>
              O Serviço é fornecido "como está" e "conforme disponível". Não garantimos que o 
              Serviço será ininterrupto, seguro ou livre de erros. Em nenhum caso seremos 
              responsáveis por danos indiretos, incidentais, especiais ou consequentes 
              decorrentes do uso ou incapacidade de uso do Serviço.
            </p>
          </section>

          <section className="space-y-4">
            <h2 className="text-xl font-semibold">9. Modificações do Serviço</h2>
            <p>
              Reservamo-nos o direito de modificar ou descontinuar o Serviço (ou qualquer parte 
              dele) a qualquer momento, com ou sem aviso prévio. Não seremos responsáveis perante 
              você ou terceiros por qualquer modificação, suspensão ou descontinuação do Serviço.
            </p>
          </section>

          <section className="space-y-4">
            <h2 className="text-xl font-semibold">10. Rescisão</h2>
            <p>
              Podemos encerrar ou suspender seu acesso ao Serviço imediatamente, sem aviso prévio, 
              por qualquer motivo, incluindo violação destes Termos. Após a rescisão, seu direito 
              de usar o Serviço cessará imediatamente.
            </p>
          </section>

          <section className="space-y-4">
            <h2 className="text-xl font-semibold">11. Alterações nos Termos</h2>
            <p>
              Reservamo-nos o direito de modificar estes termos a qualquer momento. Se fizermos 
              alterações materiais, notificaremos você por meio da plataforma ou por e-mail. 
              O uso continuado do Serviço após tais modificações constitui aceitação dos 
              novos termos.
            </p>
          </section>

          <section className="space-y-4">
            <h2 className="text-xl font-semibold">12. Lei Aplicável</h2>
            <p>
              Estes Termos serão regidos e interpretados de acordo com as leis do Brasil, 
              sem considerar conflitos de disposições legais.
            </p>
          </section>

          <section className="space-y-4">
            <h2 className="text-xl font-semibold">13. Contato</h2>
            <p>
              Se você tiver dúvidas sobre estes Termos de Serviço, entre em contato conosco:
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

import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Bot } from 'lucide-react';

export function AgentInstructionsPanel() {
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          <Bot className="h-4 w-4" /> Como falar com o agente WhatsApp
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-4 text-sm">
        <p className="text-muted-foreground">
          Mande mensagem (texto ou áudio) para o número do agente. Pode falar livre — se faltar algo, ele pergunta.
        </p>

        <div className="grid gap-3 md:grid-cols-2">
          <Block title="📊 Indicações recebidas" examples={[
            '"Indicação do Pedro Silva: João Mendes"',
            '"Recebi 3 indicações hoje"',
            '"Registra indicação: Maria indicou Carlos"',
          ]} />
          <Block title="📅 Reuniões" examples={[
            '"2 reuniões agendadas hoje"',
            '"3 reuniões realizadas ontem"',
            '"Reunião agendada com Empresa X amanhã"',
          ]} />
          <Block title="📞 Follow-ups" examples={[
            '"Fiz 5 follow-ups hoje"',
            '"Registra 10 follow-ups da semana"',
          ]} />
          <Block title="📱 Social selling" examples={[
            '"8 social selling hoje"',
            '"Fiz 15 interações no instagram"',
          ]} />
          <Block title="💰 Contrato fechado via indicação" examples={[
            '"Fechei contrato com Empresa X, indicação do Pedro, valor 5000"',
            '"Contrato fechado: cliente Y, indicado por Maria, R$ 3000"',
          ]} />
          <Block title="📅 Datas aceitas" examples={[
            'hoje, ontem, anteontem',
            'segunda, terça, ... sexta',
            '25/06, 2026-07-01',
            '"em 3 dias"',
          ]} />
        </div>

        <p className="text-xs text-muted-foreground border-t pt-3">
          💡 Dica: o agente identifica você automaticamente pelo seu número de WhatsApp cadastrado em <strong>Equipe da Agência</strong>. Se não conseguir, ele pergunta o nome do responsável.
        </p>
      </CardContent>
    </Card>
  );
}

function Block({ title, examples }: { title: string; examples: string[] }) {
  return (
    <div className="rounded-md border p-3 bg-muted/30">
      <div className="font-medium mb-1">{title}</div>
      <ul className="space-y-1 text-xs text-muted-foreground">
        {examples.map((e, i) => <li key={i}>{e}</li>)}
      </ul>
    </div>
  );
}

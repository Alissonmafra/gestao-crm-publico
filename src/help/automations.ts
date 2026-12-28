// Rotinas automáticas do CRM (horário de Brasília), conferidas nos agendamentos reais do banco
// (tabela cron.job na VPS) em 2026-11-23.
export interface Automation { when: string; what: string; group: 'De hora em hora ou menos' | 'Todo dia' | 'Toda semana' }

export const AUTOMATIONS: Automation[] = [
  { group: 'De hora em hora ou menos', when: 'A cada minuto', what: 'Processa a fila de mensagens de WhatsApp (envio e recebimento) e dispara eventos de conversão de anúncios pendentes' },
  { group: 'De hora em hora ou menos', when: 'A cada 5 minutos', what: 'Confere lembretes de agendamento a enviar, avança o agendador de follow-up de leads (WhatsApp e e-mail), dispara campanhas de WhatsApp programadas e envia notificações de chat da equipe' },
  { group: 'De hora em hora ou menos', when: 'A cada 15 minutos', what: 'Confere se o webhook do WhatsApp de cada cliente está respondendo e reconecta sozinho quando necessário' },
  { group: 'De hora em hora ou menos', when: 'De hora em hora', what: 'Marca tarefas atrasadas da Gestão de Tarefas e envia o resumo do chat da equipe por e-mail' },
  { group: 'Todo dia', when: '06:00', what: 'Recria as tarefas recorrentes (diárias/semanais/mensais) da Gestão de Tarefas' },
  { group: 'Todo dia', when: '07:15', what: 'Limpa o histórico antigo de execuções dos agendamentos automáticos' },
  { group: 'Todo dia', when: '09:00', what: 'Escreve por IA o resumo de relacionamento do dia com cada cliente' },
  { group: 'Todo dia', when: '11:00', what: 'Envia lembretes diários de tarefas pendentes' },
  { group: 'Todo dia', when: '12:00', what: 'Avisa os responsáveis sobre tarefas que vencem no dia' },
  { group: 'Toda semana', when: 'Segunda, 09:00', what: 'Escreve por IA o documento semanal de relacionamento com cada cliente' },
]

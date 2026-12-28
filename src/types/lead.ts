// Mantido para compatibilidade, mas agora dinâmico via banco de dados
export const ETAPAS_FUNIL = [
  'Novo Lead',
  'Em atendimento',
  'Em Agendamento',
  'Reunião Agendada',
  'Proposta Enviada',
  'Ganho',
  'Perdido',
  'Sem interesse',
  'Ghost',
  'Nutrir',
] as const;

export type EtapaFunil = typeof ETAPAS_FUNIL[number];

export type StageType = 'normal' | 'ganho' | 'perdido';

export interface Pipeline {
  id: string;
  account_id: string;
  name: string;
  description?: string | null;
  color?: string | null;
  is_default: boolean;
  is_active: boolean;
  created_by?: string | null;
  created_at: string;
  updated_at: string;
}

export interface PipelineStage {
  id: string;
  name: string;
  order_index: number;
  color?: string | null;
  created_at: string;
  account_id?: string | null;
  pipeline_id?: string | null;
  stage_type?: StageType | null;
}

export interface Profile {
  id: string;
  email?: string | null;
  full_name?: string | null;
  created_at?: string | null;
  updated_at?: string | null;
  account_id?: string | null;
  role?: string;
}

export interface Lead {
  id: string;
  data_criacao: string;
  nome: string;
  email?: string | null;
  telefone: string;
  interesse?: string | null;
  nicho?: string | null; // Nicho/segmento do cliente
  observacoes?: string | null;
  valor?: number | null;
  cidade?: string | null;
  uf?: string | null;
  etapa_funil: EtapaFunil; // Mantido para compatibilidade
  stage_id?: string | null; // Novo campo dinâmico
  pipeline_id?: string | null; // Funil ao qual o lead pertence
  assigned_to?: string | null; // Responsável pelo atendimento
  follow_up_date?: string | null; // Data de follow-up
  account_id?: string | null;
  // Campos de origem do tráfego
  lead_source?: string | null;
  utm_source?: string | null;
  utm_medium?: string | null;
  utm_campaign?: string | null;
  utm_content?: string | null;
  utm_term?: string | null;
  // Campos de interação (calculados)
  ultima_interacao_at?: string | null;
  interaction_count?: number;
  has_unread_message?: boolean;
  last_message_preview?: string | null;
  instagram_url?: string | null;
  website_url?: string | null;
  closed_at?: string | null;
}

export interface WhatsAppInstance {
  id: string;
  instance_id?: string | null;
  instance_name?: string | null;
  qr_code_data?: string | null;
  status: 'pending_qr' | 'connected' | 'disconnected';
  connected_phone?: string | null;
  profile_picture_url?: string | null;
  created_at: string;
  updated_at: string;
  evolution_api_base_url?: string | null;
  evolution_api_token?: string | null;
  account_id?: string | null;
}

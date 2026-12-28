export type TaskStatus =
  | 'a_fazer'
  | 'em_andamento'
  | 'em_revisao'
  | 'aguardando_cliente'
  | 'concluido'
  | 'atrasado';
export type TaskPriority = 'baixa' | 'media' | 'alta' | 'urgente';
export type TaskArea =
  | 'social_media'
  | 'video_maker'
  | 'trafego_pago'
  | 'designer'
  | 'site'
  | 'onboarding'
  | 'sdr'
  | 'comercial'
  | 'administrativo'
  | 'design'
  | 'outro'
  | 'cs_social_selling'
  | 'cardapio_digital';
export type TaskRecurrence = 'unica' | 'diaria' | 'semanal' | 'quinzenal' | 'mensal' | 'trimestral';

export const TASK_STATUS_LABELS: Record<TaskStatus, string> = {
  a_fazer: 'A Fazer',
  em_andamento: 'Em Andamento',
  em_revisao: 'Em Revisão',
  aguardando_cliente: 'Aguardando Cliente',
  concluido: 'Concluído',
  atrasado: 'Atrasado',
};

export const TASK_PRIORITY_LABELS: Record<TaskPriority, string> = {
  baixa: 'Baixa',
  media: 'Média',
  alta: 'Alta',
  urgente: 'Urgente',
};

export const TASK_AREA_LABELS: Record<TaskArea, string> = {
  social_media: 'Social Media',
  video_maker: 'Video Maker',
  trafego_pago: 'Tráfego Pago',
  designer: 'Designer',
  site: 'Site',
  onboarding: 'Onboarding',
  sdr: 'SDR',
  comercial: 'Comercial',
  administrativo: 'Administrativo',
  design: 'Design',
  outro: 'Outro',
  cs_social_selling: 'CS - Social Selling',
  cardapio_digital: 'Cardápio Digital',
};

export const TASK_RECURRENCE_LABELS: Record<TaskRecurrence, string> = {
  unica: 'Única',
  diaria: 'Diária',
  semanal: 'Semanal',
  quinzenal: 'Quinzenal',
  mensal: 'Mensal',
  trimestral: 'Trimestral',
};

export const TASK_PRIORITY_COLORS: Record<TaskPriority, string> = {
  baixa: 'bg-slate-500/15 text-slate-700 dark:text-slate-300',
  media: 'bg-blue-500/15 text-blue-700 dark:text-blue-300',
  alta: 'bg-orange-500/15 text-orange-700 dark:text-orange-300',
  urgente: 'bg-red-500/15 text-red-700 dark:text-red-300',
};

export const TASK_STATUS_COLORS: Record<TaskStatus, string> = {
  a_fazer: 'bg-slate-500/15 text-slate-700 dark:text-slate-300',
  em_andamento: 'bg-blue-500/15 text-blue-700 dark:text-blue-300',
  em_revisao: 'bg-purple-500/15 text-purple-700 dark:text-purple-300',
  aguardando_cliente: 'bg-amber-500/15 text-amber-700 dark:text-amber-300',
  concluido: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300',
  atrasado: 'bg-red-500/15 text-red-700 dark:text-red-300',
};

export interface AgencyTask {
  id: string;
  title: string;
  description: string | null;
  account_id: string | null;
  assigned_to_staff_id: string | null;
  client_responsible: boolean;
  area: TaskArea;
  priority: TaskPriority;
  status: TaskStatus;
  start_date: string | null;
  due_date: string | null;
  recurrence: TaskRecurrence;
  recurrence_parent_id: string | null;
  series_id: string | null;
  occurrence_date: string | null;
  template_id: string | null;
  observations: string | null;
  external_links: string[] | null;
  drive_url: string | null;
  social_post_id: string | null;
  template_item_id: string | null;
  responsible_role: ResponsibleRole | null;
  archived: boolean;
  archived_at: string | null;
  created_by: string | null;
  completed_at: string | null;
  completed_by: string | null;
  created_at: string;
  updated_at: string;
}

export type SeriesRecurrenceType = 'diaria' | 'semanal' | 'quinzenal' | 'mensal' | 'trimestral';
export type SeriesEndSource = 'contract' | 'manual';

export interface AgencyTaskSeries {
  id: string;
  account_id: string | null;
  title: string;
  description: string | null;
  assigned_to_staff_id: string | null;
  responsible_role: ResponsibleRole | null;
  auto_distribute: boolean;
  checklist_per_channel?: boolean;
  monday_note?: string | null;
  area: TaskArea;
  priority: TaskPriority;
  recurrence_type: SeriesRecurrenceType;
  business_days_only: boolean;
  weekdays: number[] | null;
  start_date: string;
  end_date: string;
  end_source: SeriesEndSource;
  active: boolean;
  last_generated_until: string | null;
  observations: string | null;
  external_links: string[] | null;
  drive_url: string | null;
  template_id: string | null;
  template_item_id?: string | null;
  created_by: string | null;
  created_at: string;
  updated_at: string;
}

export interface AgencyTaskWithRelations extends AgencyTask {
  account?: { id: string; name: string } | null;
  assignee?: { id: string; name: string; email: string } | null;
  checklist_count?: number;
  checklist_done?: number;
  comments_count?: number;
}

export interface AgencyTaskChecklistItem {
  id: string;
  task_id: string;
  label: string;
  done: boolean;
  order_index: number;
  created_at: string;
}

export interface AgencyTaskComment {
  id: string;
  task_id: string;
  author_id: string | null;
  author_name: string | null;
  message: string;
  created_at: string;
}

export interface AgencyTaskAttachment {
  id: string;
  task_id: string;
  file_name: string;
  file_path: string | null;
  external_url: string | null;
  mime_type: string | null;
  file_size: number | null;
  uploaded_by: string | null;
  created_at: string;
}

export interface AgencyTaskActivity {
  id: string;
  task_id: string;
  actor_id: string | null;
  actor_name: string | null;
  action: string;
  from_value: string | null;
  to_value: string | null;
  created_at: string;
}

export interface AgencyTaskNotification {
  id: string;
  task_id: string | null;
  recipient_user_id: string;
  kind: string;
  message: string | null;
  read_at: string | null;
  created_at: string;
}

export type ResponsibleRole = 'sm' | 'vm' | 'tp' | 'cs' | 'pm' | 'cardapio';

export interface AgencyTaskTemplate {
  id: string;
  name: string;
  description: string | null;
  is_onboarding: boolean;
  is_active: boolean;
  created_by: string | null;
  created_at: string;
  updated_at: string;
}

export interface AgencyTaskTemplateItem {
  id: string;
  template_id: string;
  title: string;
  description: string | null;
  area: TaskArea;
  priority: TaskPriority;
  default_assigned_role: ResponsibleRole | null;
  auto_distribute?: boolean;
  is_food_only?: boolean;
  required_service_field?: string | null;
  checklist_per_channel?: boolean;
  monday_note?: string | null;
  due_offset_days: number;
  recurrence: TaskRecurrence;
  weekdays: number[] | null;
  business_days_only?: boolean;
  order_index: number;
  checklist: { label: string }[];
  drive_url: string | null;
  created_at: string;
}

export interface AgencyTaskTemplateItemDependency {
  item_id: string;
  depends_on_item_id: string;
}

export interface AgencyTaskDependency {
  task_id: string;
  depends_on_task_id: string;
}

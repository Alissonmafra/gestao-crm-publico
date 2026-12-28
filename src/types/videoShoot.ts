export interface VideoShootItem {
  tema: string;
  script: string;
  quantidade: number;
}

export interface VideoShootSchedule {
  id: string;
  account_id: string;
  data: string; // YYYY-MM-DD
  horario_inicio: string | null; // HH:MM(:SS)
  horario_fim: string | null; // HH:MM(:SS)
  items: VideoShootItem[];
  observacoes: string | null;
  created_by: string | null;
  created_at: string | null;
  updated_at: string | null;
}

export interface VideoEditLog {
  id: string;
  account_id: string;
  data: string; // YYYY-MM-DD
  quantidade: number;
  retrabalho: boolean;
  observacoes: string | null;
  created_by: string | null;
  created_at: string | null;
  updated_at: string | null;
}


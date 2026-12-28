export type PostStatus =
  | 'gravar_video'           // Falta gravar o vídeo
  | 'editar_video'           // Falta editar o vídeo
  | 'video_editado'          // Vídeo editado, pronto
  | 'criar_arte'             // Falta criar a arte/design
  | 'falta_legenda'          // Falta escrever a legenda
  | 'aguardando_aprovacao'   // Novo post - aguardando aprovação
  | 'ajuste_necessario'      // Cliente solicitou ajuste
  | 'ajuste_realizado'       // Social media fez as correções
  | 'aprovado_para_publicar' // Aprovado para publicação
  | 'reprovado'              // Descartado
  | 'publicado';             // Já postado nas redes

// Mantido para compatibilidade, mas não mais usado no fluxo principal
export type ClientApprovalStatus = 'pendente' | 'aprovado' | 'reprovado';

export interface SocialPost {
  id: string;
  account_id: string;
  
  // Informações básicas
  title: string;
  channel: string;
  retina?: string;
  editorial_line?: string;
  format?: string;
  form?: string;
  
  // Agendamento
  publish_date: string;
  publish_time?: string;
  
  // Status
  status: PostStatus;
  client_approval_status: ClientApprovalStatus;
  client_approval_at?: string;
  client_approved_by?: string;
  
  // Rastreamento de alteração de status
  status_updated_at?: string;
  status_updated_by?: string;
  
  // Links externos
  drive_folder_url?: string;
  assets_url?: string;
  
  // Conteúdo
  content_description?: string;
  caption?: string;
  notes?: string;

  
  // Responsáveis
  responsible_id?: string;
  created_by?: string;
  
  // Timestamps
  created_at: string;
  updated_at: string;
  
  // Joins
  responsible?: {
    id: string;
    full_name: string;
    email: string;
  };
  created_by_profile?: {
    id: string;
    full_name: string;
    email: string;
  };
  client_approved_by_profile?: {
    id: string;
    full_name: string;
    email: string;
  };
  status_updated_by_profile?: {
    id: string;
    full_name: string;
    email: string;
  };
}

export interface PostComment {
  id: string;
  post_id: string;
  author_id: string;
  author_role: 'cliente' | 'agencia';
  message: string;
  is_internal: boolean;
  created_at: string;
  
  // Joins
  author?: {
    id: string;
    full_name: string;
    email: string;
  };
}

export interface CreateSocialPost {
  account_id: string;
  title: string;
  channel: string;
  publish_date: string;
  retina?: string;
  editorial_line?: string;
  format?: string;
  form?: string;
  publish_time?: string;
  status?: PostStatus;
  client_approval_status?: ClientApprovalStatus;
  drive_folder_url?: string;
  assets_url?: string;
  content_description?: string;
  caption?: string;

  notes?: string;
  responsible_id?: string;
  created_by?: string;
}

export interface UpdateSocialPost {
  title?: string;
  channel?: string;
  retina?: string;
  editorial_line?: string;
  format?: string;
  form?: string;
  publish_date?: string;
  publish_time?: string;
  status?: PostStatus;
  client_approval_status?: ClientApprovalStatus;
  client_approval_at?: string;
  client_approved_by?: string;
  status_updated_at?: string;
  status_updated_by?: string;
  drive_folder_url?: string;
  assets_url?: string;
  content_description?: string;
  caption?: string;

  notes?: string;
  responsible_id?: string;
}

export interface CreatePostComment {
  post_id: string;
  author_id: string;
  author_role: 'cliente' | 'agencia';
  message: string;
  is_internal?: boolean;
}

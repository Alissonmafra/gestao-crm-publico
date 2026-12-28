export type AgencyClient = {
  id: string;
  name: string;
  status: 'ativo' | 'pausado' | 'cancelado' | 'prospecto';
  obs: string | null;
  niche: 'comercio_local' | 'food' | 'saude' | null;
  /** De onde veio o lead que virou esse cliente. */
  lead_source: 'indicacao' | 'social_selling' | 'anuncio' | null;

  start_date: string | null;
  end_date: string | null;
  contract_months: number | null;
  monthly_value: number | null;
  monthly_value_tp: number | null;
  monthly_value_sm: number | null;
  due_day: number | null;
  use_conta_azul: boolean;
  has_contract: boolean;
  cs_call_cadence_days: number | null;
  is_food_client: boolean;
  has_marketplace_management: boolean;
  has_own_menu_management: boolean;
  has_ifood: boolean;
  has_99food: boolean;
  has_keeta: boolean;
  has_own_menu_channel: boolean;

  has_social_media: boolean;
  has_video_maker: boolean;
  has_traffic_paid: boolean;
  has_google_meu_negocio: boolean;
  posts_per_month: number | null;
  creatives_per_month: number | null;
  videos_per_month: number | null;


  sm_responsible_id: string | null;
  vm_responsible_id: string | null;
  tp_responsible_id: string | null;
  cs_responsible_id: string | null;
  pm_responsible_id: string | null;
  cardapio_responsible_id: string | null;
  sm_responsible: { id: string; name: string } | null;
  vm_responsible: { id: string; name: string } | null;
  tp_responsible: { id: string; name: string } | null;

  instagram_url: string | null;
  meta_business: string | null;
  meta_ads_account: string | null;
  google_ads_account: string | null;
  drive_folder_url: string | null;

  meta_investment: number | null;
  google_investment: number | null;
  cpa_meta: number | null;
  cpa_google: number | null;

  account_id: string | null;
  account?: { id: string; created_at: string } | null;

  contracts?: AgencyClientContract[];

  created_at: string;
  updated_at: string;
};

export type AgencyClientContract = {
  id: string;
  client_id: string;
  account_id: string | null;
  start_date: string | null;
  end_date: string | null;
  contract_months: number | null;
  monthly_value: number | null;
  monthly_value_tp: number | null;
  monthly_value_sm: number | null;
  notes: string | null;
  is_current: boolean;
  created_at: string;
  updated_at: string;
};

export type AgencyClientFormData = Omit<AgencyClient, 'id' | 'created_at' | 'updated_at' | 'sm_responsible' | 'vm_responsible' | 'tp_responsible' | 'contracts'>;

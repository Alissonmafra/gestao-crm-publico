export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "13.0.5"
  }
  public: {
    Tables: {
      account_users: {
        Row: {
          account_id: string
          created_at: string | null
          id: string
          role: Database["public"]["Enums"]["account_role"] | null
          user_id: string
        }
        Insert: {
          account_id: string
          created_at?: string | null
          id?: string
          role?: Database["public"]["Enums"]["account_role"] | null
          user_id: string
        }
        Update: {
          account_id?: string
          created_at?: string | null
          id?: string
          role?: Database["public"]["Enums"]["account_role"] | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "account_users_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "accounts"
            referencedColumns: ["id"]
          },
        ]
      }
      accounts: {
        Row: {
          created_at: string | null
          drive_folder_url: string | null
          id: string
          lead_duplicate_days: number | null
          lead_duplicate_policy: string
          name: string
          owner_email: string | null
          plan: string | null
          reportei_url: string | null
          slug: string
          updated_at: string | null
        }
        Insert: {
          created_at?: string | null
          drive_folder_url?: string | null
          id?: string
          lead_duplicate_days?: number | null
          lead_duplicate_policy?: string
          name: string
          owner_email?: string | null
          plan?: string | null
          reportei_url?: string | null
          slug: string
          updated_at?: string | null
        }
        Update: {
          created_at?: string | null
          drive_folder_url?: string | null
          id?: string
          lead_duplicate_days?: number | null
          lead_duplicate_policy?: string
          name?: string
          owner_email?: string | null
          plan?: string | null
          reportei_url?: string | null
          slug?: string
          updated_at?: string | null
        }
        Relationships: []
      }
      action_plan_template_items: {
        Row: {
          checklist: Json
          created_at: string
          description: string | null
          due_offset_days: number
          id: string
          position: number
          priority: string
          responsible_role: string | null
          section_id: string | null
          template_id: string
          title: string
        }
        Insert: {
          checklist?: Json
          created_at?: string
          description?: string | null
          due_offset_days?: number
          id?: string
          position?: number
          priority?: string
          responsible_role?: string | null
          section_id?: string | null
          template_id: string
          title: string
        }
        Update: {
          checklist?: Json
          created_at?: string
          description?: string | null
          due_offset_days?: number
          id?: string
          position?: number
          priority?: string
          responsible_role?: string | null
          section_id?: string | null
          template_id?: string
          title?: string
        }
        Relationships: [
          {
            foreignKeyName: "action_plan_template_items_section_id_fkey"
            columns: ["section_id"]
            isOneToOne: false
            referencedRelation: "action_plan_template_sections"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "action_plan_template_items_template_id_fkey"
            columns: ["template_id"]
            isOneToOne: false
            referencedRelation: "action_plan_templates"
            referencedColumns: ["id"]
          },
        ]
      }
      action_plan_template_sections: {
        Row: {
          created_at: string
          id: string
          name: string
          position: number
          template_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          name: string
          position?: number
          template_id: string
        }
        Update: {
          created_at?: string
          id?: string
          name?: string
          position?: number
          template_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "action_plan_template_sections_template_id_fkey"
            columns: ["template_id"]
            isOneToOne: false
            referencedRelation: "action_plan_templates"
            referencedColumns: ["id"]
          },
        ]
      }
      action_plan_templates: {
        Row: {
          created_at: string
          created_by: string | null
          description: string | null
          id: string
          name: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          created_by?: string | null
          description?: string | null
          id?: string
          name: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          description?: string | null
          id?: string
          name?: string
          updated_at?: string
        }
        Relationships: []
      }
      ad_conversion_account_settings: {
        Row: {
          account_id: string
          ga4_api_secret: string | null
          ga4_enabled: boolean
          ga4_measurement_id: string | null
          google_ads_conversion_action_id: string | null
          google_ads_customer_id: string | null
          google_ads_enabled: boolean
          google_ads_lead_conversion_action_id: string | null
          meta_access_token: string | null
          meta_enabled: boolean
          meta_pixel_id: string | null
          meta_test_event_code: string | null
          updated_at: string
          updated_by: string | null
        }
        Insert: {
          account_id: string
          ga4_api_secret?: string | null
          ga4_enabled?: boolean
          ga4_measurement_id?: string | null
          google_ads_conversion_action_id?: string | null
          google_ads_customer_id?: string | null
          google_ads_enabled?: boolean
          google_ads_lead_conversion_action_id?: string | null
          meta_access_token?: string | null
          meta_enabled?: boolean
          meta_pixel_id?: string | null
          meta_test_event_code?: string | null
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          account_id?: string
          ga4_api_secret?: string | null
          ga4_enabled?: boolean
          ga4_measurement_id?: string | null
          google_ads_conversion_action_id?: string | null
          google_ads_customer_id?: string | null
          google_ads_enabled?: boolean
          google_ads_lead_conversion_action_id?: string | null
          meta_access_token?: string | null
          meta_enabled?: boolean
          meta_pixel_id?: string | null
          meta_test_event_code?: string | null
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "ad_conversion_account_settings_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: true
            referencedRelation: "accounts"
            referencedColumns: ["id"]
          },
        ]
      }
      ad_conversion_events: {
        Row: {
          account_id: string
          created_at: string
          event_type: string
          ga4_attempts: number
          ga4_error: string | null
          ga4_status: string
          google_ads_attempts: number
          google_ads_error: string | null
          google_ads_status: string
          id: string
          lead_id: string
          lead_value: number | null
          meta_attempts: number
          meta_error: string | null
          meta_status: string
          updated_at: string
        }
        Insert: {
          account_id: string
          created_at?: string
          event_type?: string
          ga4_attempts?: number
          ga4_error?: string | null
          ga4_status?: string
          google_ads_attempts?: number
          google_ads_error?: string | null
          google_ads_status?: string
          id?: string
          lead_id: string
          lead_value?: number | null
          meta_attempts?: number
          meta_error?: string | null
          meta_status?: string
          updated_at?: string
        }
        Update: {
          account_id?: string
          created_at?: string
          event_type?: string
          ga4_attempts?: number
          ga4_error?: string | null
          ga4_status?: string
          google_ads_attempts?: number
          google_ads_error?: string | null
          google_ads_status?: string
          id?: string
          lead_id?: string
          lead_value?: number | null
          meta_attempts?: number
          meta_error?: string | null
          meta_status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "ad_conversion_events_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "accounts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ad_conversion_events_lead_id_fkey"
            columns: ["lead_id"]
            isOneToOne: false
            referencedRelation: "leads"
            referencedColumns: ["id"]
          },
        ]
      }
      agency_client_contracts: {
        Row: {
          account_id: string | null
          client_id: string
          contract_months: number | null
          created_at: string
          end_date: string | null
          id: string
          is_current: boolean
          monthly_value: number | null
          monthly_value_sm: number | null
          monthly_value_tp: number | null
          notes: string | null
          start_date: string | null
          updated_at: string
        }
        Insert: {
          account_id?: string | null
          client_id: string
          contract_months?: number | null
          created_at?: string
          end_date?: string | null
          id?: string
          is_current?: boolean
          monthly_value?: number | null
          monthly_value_sm?: number | null
          monthly_value_tp?: number | null
          notes?: string | null
          start_date?: string | null
          updated_at?: string
        }
        Update: {
          account_id?: string | null
          client_id?: string
          contract_months?: number | null
          created_at?: string
          end_date?: string | null
          id?: string
          is_current?: boolean
          monthly_value?: number | null
          monthly_value_sm?: number | null
          monthly_value_tp?: number | null
          notes?: string | null
          start_date?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "agency_client_contracts_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "agency_clients"
            referencedColumns: ["id"]
          },
        ]
      }
      agency_clients: {
        Row: {
          account_id: string | null
          contract_months: number | null
          cpa_google: number | null
          cpa_meta: number | null
          created_at: string | null
          creatives_per_month: number | null
          cs_call_cadence_days: number | null
          curva_abc: string | null
          drive_folder_url: string | null
          due_day: number | null
          end_date: string | null
          google_ads_account: string | null
          google_investment: number | null
          has_contract: boolean | null
          has_google_meu_negocio: boolean | null
          has_social_media: boolean | null
          has_traffic_paid: boolean | null
          has_video_maker: boolean | null
          id: string
          instagram_url: string | null
          meta_ads_account: string | null
          meta_business: string | null
          meta_investment: number | null
          monthly_value: number | null
          monthly_value_sm: number | null
          monthly_value_tp: number | null
          name: string
          obs: string | null
          posts_per_month: number | null
          sm_responsible_id: string | null
          sprint: string | null
          start_date: string | null
          status: string
          tp_responsible_id: string | null
          updated_at: string | null
          use_conta_azul: boolean | null
          videos_per_month: number | null
          vm_responsible_id: string | null
        }
        Insert: {
          account_id?: string | null
          contract_months?: number | null
          cpa_google?: number | null
          cpa_meta?: number | null
          created_at?: string | null
          creatives_per_month?: number | null
          cs_call_cadence_days?: number | null
          curva_abc?: string | null
          drive_folder_url?: string | null
          due_day?: number | null
          end_date?: string | null
          google_ads_account?: string | null
          google_investment?: number | null
          has_contract?: boolean | null
          has_google_meu_negocio?: boolean | null
          has_social_media?: boolean | null
          has_traffic_paid?: boolean | null
          has_video_maker?: boolean | null
          id?: string
          instagram_url?: string | null
          meta_ads_account?: string | null
          meta_business?: string | null
          meta_investment?: number | null
          monthly_value?: number | null
          monthly_value_sm?: number | null
          monthly_value_tp?: number | null
          name: string
          obs?: string | null
          posts_per_month?: number | null
          sm_responsible_id?: string | null
          sprint?: string | null
          start_date?: string | null
          status?: string
          tp_responsible_id?: string | null
          updated_at?: string | null
          use_conta_azul?: boolean | null
          videos_per_month?: number | null
          vm_responsible_id?: string | null
        }
        Update: {
          account_id?: string | null
          contract_months?: number | null
          cpa_google?: number | null
          cpa_meta?: number | null
          created_at?: string | null
          creatives_per_month?: number | null
          cs_call_cadence_days?: number | null
          curva_abc?: string | null
          drive_folder_url?: string | null
          due_day?: number | null
          end_date?: string | null
          google_ads_account?: string | null
          google_investment?: number | null
          has_contract?: boolean | null
          has_google_meu_negocio?: boolean | null
          has_social_media?: boolean | null
          has_traffic_paid?: boolean | null
          has_video_maker?: boolean | null
          id?: string
          instagram_url?: string | null
          meta_ads_account?: string | null
          meta_business?: string | null
          meta_investment?: number | null
          monthly_value?: number | null
          monthly_value_sm?: number | null
          monthly_value_tp?: number | null
          name?: string
          obs?: string | null
          posts_per_month?: number | null
          sm_responsible_id?: string | null
          sprint?: string | null
          start_date?: string | null
          status?: string
          tp_responsible_id?: string | null
          updated_at?: string | null
          use_conta_azul?: boolean | null
          videos_per_month?: number | null
          vm_responsible_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "agency_clients_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "accounts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "agency_clients_sm_responsible_id_fkey"
            columns: ["sm_responsible_id"]
            isOneToOne: false
            referencedRelation: "agency_staff"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "agency_clients_tp_responsible_id_fkey"
            columns: ["tp_responsible_id"]
            isOneToOne: false
            referencedRelation: "agency_staff"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "agency_clients_vm_responsible_id_fkey"
            columns: ["vm_responsible_id"]
            isOneToOne: false
            referencedRelation: "agency_staff"
            referencedColumns: ["id"]
          },
        ]
      }
      agency_staff: {
        Row: {
          can_chat: boolean
          can_commercial: boolean
          can_create_tasks: boolean
          can_delete_tasks: boolean
          can_edit_tasks: boolean
          created_at: string | null
          email: string
          id: string
          is_active: boolean
          job_title: string | null
          name: string
          notify_whatsapp: boolean
          role: string
          updated_at: string | null
          user_id: string | null
          whatsapp_phone: string | null
        }
        Insert: {
          can_chat?: boolean
          can_commercial?: boolean
          can_create_tasks?: boolean
          can_delete_tasks?: boolean
          can_edit_tasks?: boolean
          created_at?: string | null
          email: string
          id?: string
          is_active?: boolean
          job_title?: string | null
          name: string
          notify_whatsapp?: boolean
          role?: string
          updated_at?: string | null
          user_id?: string | null
          whatsapp_phone?: string | null
        }
        Update: {
          can_chat?: boolean
          can_commercial?: boolean
          can_create_tasks?: boolean
          can_delete_tasks?: boolean
          can_edit_tasks?: boolean
          created_at?: string | null
          email?: string
          id?: string
          is_active?: boolean
          job_title?: string | null
          name?: string
          notify_whatsapp?: boolean
          role?: string
          updated_at?: string | null
          user_id?: string | null
          whatsapp_phone?: string | null
        }
        Relationships: []
      }
      agency_task_activity_log: {
        Row: {
          action: string
          actor_id: string | null
          actor_name: string | null
          created_at: string
          from_value: string | null
          id: string
          task_id: string
          to_value: string | null
        }
        Insert: {
          action: string
          actor_id?: string | null
          actor_name?: string | null
          created_at?: string
          from_value?: string | null
          id?: string
          task_id: string
          to_value?: string | null
        }
        Update: {
          action?: string
          actor_id?: string | null
          actor_name?: string | null
          created_at?: string
          from_value?: string | null
          id?: string
          task_id?: string
          to_value?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "agency_task_activity_log_task_id_fkey"
            columns: ["task_id"]
            isOneToOne: false
            referencedRelation: "agency_tasks"
            referencedColumns: ["id"]
          },
        ]
      }
      agency_task_attachments: {
        Row: {
          created_at: string
          external_url: string | null
          file_name: string
          file_path: string | null
          file_size: number | null
          id: string
          mime_type: string | null
          task_id: string
          uploaded_by: string | null
        }
        Insert: {
          created_at?: string
          external_url?: string | null
          file_name: string
          file_path?: string | null
          file_size?: number | null
          id?: string
          mime_type?: string | null
          task_id: string
          uploaded_by?: string | null
        }
        Update: {
          created_at?: string
          external_url?: string | null
          file_name?: string
          file_path?: string | null
          file_size?: number | null
          id?: string
          mime_type?: string | null
          task_id?: string
          uploaded_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "agency_task_attachments_task_id_fkey"
            columns: ["task_id"]
            isOneToOne: false
            referencedRelation: "agency_tasks"
            referencedColumns: ["id"]
          },
        ]
      }
      agency_task_checklist: {
        Row: {
          created_at: string
          done: boolean
          id: string
          label: string
          order_index: number
          task_id: string
        }
        Insert: {
          created_at?: string
          done?: boolean
          id?: string
          label: string
          order_index?: number
          task_id: string
        }
        Update: {
          created_at?: string
          done?: boolean
          id?: string
          label?: string
          order_index?: number
          task_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "agency_task_checklist_task_id_fkey"
            columns: ["task_id"]
            isOneToOne: false
            referencedRelation: "agency_tasks"
            referencedColumns: ["id"]
          },
        ]
      }
      agency_task_comments: {
        Row: {
          author_id: string | null
          author_name: string | null
          created_at: string
          id: string
          message: string
          task_id: string
        }
        Insert: {
          author_id?: string | null
          author_name?: string | null
          created_at?: string
          id?: string
          message: string
          task_id: string
        }
        Update: {
          author_id?: string | null
          author_name?: string | null
          created_at?: string
          id?: string
          message?: string
          task_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "agency_task_comments_task_id_fkey"
            columns: ["task_id"]
            isOneToOne: false
            referencedRelation: "agency_tasks"
            referencedColumns: ["id"]
          },
        ]
      }
      agency_task_notifications: {
        Row: {
          channel: string
          created_at: string
          error: string | null
          id: string
          kind: string
          message: string | null
          read_at: string | null
          recipient_user_id: string
          sent_at: string | null
          task_id: string | null
        }
        Insert: {
          channel?: string
          created_at?: string
          error?: string | null
          id?: string
          kind: string
          message?: string | null
          read_at?: string | null
          recipient_user_id: string
          sent_at?: string | null
          task_id?: string | null
        }
        Update: {
          channel?: string
          created_at?: string
          error?: string | null
          id?: string
          kind?: string
          message?: string | null
          read_at?: string | null
          recipient_user_id?: string
          sent_at?: string | null
          task_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "agency_task_notifications_task_id_fkey"
            columns: ["task_id"]
            isOneToOne: false
            referencedRelation: "agency_tasks"
            referencedColumns: ["id"]
          },
        ]
      }
      agency_task_series: {
        Row: {
          account_id: string | null
          active: boolean
          area: Database["public"]["Enums"]["task_area"]
          assigned_to_staff_id: string | null
          business_days_only: boolean
          created_at: string
          created_by: string | null
          description: string | null
          drive_url: string | null
          end_date: string
          end_source: string
          external_links: string[] | null
          id: string
          last_generated_until: string | null
          observations: string | null
          priority: Database["public"]["Enums"]["task_priority"]
          recurrence_type: string
          start_date: string
          template_id: string | null
          template_item_id: string | null
          title: string
          updated_at: string
          weekdays: number[] | null
        }
        Insert: {
          account_id?: string | null
          active?: boolean
          area?: Database["public"]["Enums"]["task_area"]
          assigned_to_staff_id?: string | null
          business_days_only?: boolean
          created_at?: string
          created_by?: string | null
          description?: string | null
          drive_url?: string | null
          end_date: string
          end_source?: string
          external_links?: string[] | null
          id?: string
          last_generated_until?: string | null
          observations?: string | null
          priority?: Database["public"]["Enums"]["task_priority"]
          recurrence_type: string
          start_date: string
          template_id?: string | null
          template_item_id?: string | null
          title: string
          updated_at?: string
          weekdays?: number[] | null
        }
        Update: {
          account_id?: string | null
          active?: boolean
          area?: Database["public"]["Enums"]["task_area"]
          assigned_to_staff_id?: string | null
          business_days_only?: boolean
          created_at?: string
          created_by?: string | null
          description?: string | null
          drive_url?: string | null
          end_date?: string
          end_source?: string
          external_links?: string[] | null
          id?: string
          last_generated_until?: string | null
          observations?: string | null
          priority?: Database["public"]["Enums"]["task_priority"]
          recurrence_type?: string
          start_date?: string
          template_id?: string | null
          template_item_id?: string | null
          title?: string
          updated_at?: string
          weekdays?: number[] | null
        }
        Relationships: [
          {
            foreignKeyName: "agency_task_series_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "accounts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "agency_task_series_assigned_to_staff_id_fkey"
            columns: ["assigned_to_staff_id"]
            isOneToOne: false
            referencedRelation: "agency_staff"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "agency_task_series_template_item_id_fkey"
            columns: ["template_item_id"]
            isOneToOne: false
            referencedRelation: "agency_task_template_items"
            referencedColumns: ["id"]
          },
        ]
      }
      agency_task_template_items: {
        Row: {
          area: Database["public"]["Enums"]["task_area"]
          business_days_only: boolean
          checklist: Json
          created_at: string
          default_assigned_role: string | null
          description: string | null
          drive_url: string | null
          due_offset_days: number
          id: string
          order_index: number
          priority: Database["public"]["Enums"]["task_priority"]
          recurrence: Database["public"]["Enums"]["task_recurrence"]
          template_id: string
          title: string
          weekdays: number[] | null
        }
        Insert: {
          area?: Database["public"]["Enums"]["task_area"]
          business_days_only?: boolean
          checklist?: Json
          created_at?: string
          default_assigned_role?: string | null
          description?: string | null
          drive_url?: string | null
          due_offset_days?: number
          id?: string
          order_index?: number
          priority?: Database["public"]["Enums"]["task_priority"]
          recurrence?: Database["public"]["Enums"]["task_recurrence"]
          template_id: string
          title: string
          weekdays?: number[] | null
        }
        Update: {
          area?: Database["public"]["Enums"]["task_area"]
          business_days_only?: boolean
          checklist?: Json
          created_at?: string
          default_assigned_role?: string | null
          description?: string | null
          drive_url?: string | null
          due_offset_days?: number
          id?: string
          order_index?: number
          priority?: Database["public"]["Enums"]["task_priority"]
          recurrence?: Database["public"]["Enums"]["task_recurrence"]
          template_id?: string
          title?: string
          weekdays?: number[] | null
        }
        Relationships: [
          {
            foreignKeyName: "agency_task_template_items_template_id_fkey"
            columns: ["template_id"]
            isOneToOne: false
            referencedRelation: "agency_task_templates"
            referencedColumns: ["id"]
          },
        ]
      }
      agency_task_templates: {
        Row: {
          created_at: string
          created_by: string | null
          description: string | null
          id: string
          is_onboarding: boolean
          name: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          created_by?: string | null
          description?: string | null
          id?: string
          is_onboarding?: boolean
          name: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          description?: string | null
          id?: string
          is_onboarding?: boolean
          name?: string
          updated_at?: string
        }
        Relationships: []
      }
      agency_tasks: {
        Row: {
          account_id: string | null
          action_plan_item_id: string | null
          area: Database["public"]["Enums"]["task_area"]
          assigned_to_staff_id: string | null
          client_responsible: boolean
          completed_at: string | null
          completed_by: string | null
          created_at: string
          created_by: string | null
          description: string | null
          drive_url: string | null
          due_date: string | null
          external_links: string[] | null
          id: string
          lead_id: string | null
          observations: string | null
          occurrence_date: string | null
          priority: Database["public"]["Enums"]["task_priority"]
          recurrence: Database["public"]["Enums"]["task_recurrence"]
          recurrence_parent_id: string | null
          series_id: string | null
          social_post_id: string | null
          start_date: string | null
          status: Database["public"]["Enums"]["task_status"]
          template_id: string | null
          title: string
          updated_at: string
        }
        Insert: {
          account_id?: string | null
          action_plan_item_id?: string | null
          area?: Database["public"]["Enums"]["task_area"]
          assigned_to_staff_id?: string | null
          client_responsible?: boolean
          completed_at?: string | null
          completed_by?: string | null
          created_at?: string
          created_by?: string | null
          description?: string | null
          drive_url?: string | null
          due_date?: string | null
          external_links?: string[] | null
          id?: string
          lead_id?: string | null
          observations?: string | null
          occurrence_date?: string | null
          priority?: Database["public"]["Enums"]["task_priority"]
          recurrence?: Database["public"]["Enums"]["task_recurrence"]
          recurrence_parent_id?: string | null
          series_id?: string | null
          social_post_id?: string | null
          start_date?: string | null
          status?: Database["public"]["Enums"]["task_status"]
          template_id?: string | null
          title: string
          updated_at?: string
        }
        Update: {
          account_id?: string | null
          action_plan_item_id?: string | null
          area?: Database["public"]["Enums"]["task_area"]
          assigned_to_staff_id?: string | null
          client_responsible?: boolean
          completed_at?: string | null
          completed_by?: string | null
          created_at?: string
          created_by?: string | null
          description?: string | null
          drive_url?: string | null
          due_date?: string | null
          external_links?: string[] | null
          id?: string
          lead_id?: string | null
          observations?: string | null
          occurrence_date?: string | null
          priority?: Database["public"]["Enums"]["task_priority"]
          recurrence?: Database["public"]["Enums"]["task_recurrence"]
          recurrence_parent_id?: string | null
          series_id?: string | null
          social_post_id?: string | null
          start_date?: string | null
          status?: Database["public"]["Enums"]["task_status"]
          template_id?: string | null
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "agency_tasks_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "accounts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "agency_tasks_action_plan_item_id_fkey"
            columns: ["action_plan_item_id"]
            isOneToOne: false
            referencedRelation: "client_action_plan_items"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "agency_tasks_assigned_to_staff_id_fkey"
            columns: ["assigned_to_staff_id"]
            isOneToOne: false
            referencedRelation: "agency_staff"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "agency_tasks_lead_id_fkey"
            columns: ["lead_id"]
            isOneToOne: false
            referencedRelation: "leads"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "agency_tasks_recurrence_parent_id_fkey"
            columns: ["recurrence_parent_id"]
            isOneToOne: false
            referencedRelation: "agency_tasks"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "agency_tasks_series_id_fkey"
            columns: ["series_id"]
            isOneToOne: false
            referencedRelation: "agency_task_series"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "agency_tasks_social_post_id_fkey"
            columns: ["social_post_id"]
            isOneToOne: false
            referencedRelation: "social_posts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "agency_tasks_template_id_fkey"
            columns: ["template_id"]
            isOneToOne: false
            referencedRelation: "agency_task_templates"
            referencedColumns: ["id"]
          },
        ]
      }
      agent_sessions: {
        Row: {
          created_at: string | null
          id: string
          instance_id: string | null
          partial_data: Json
          sender_phone: string
          state: string
          updated_at: string | null
        }
        Insert: {
          created_at?: string | null
          id?: string
          instance_id?: string | null
          partial_data?: Json
          sender_phone: string
          state?: string
          updated_at?: string | null
        }
        Update: {
          created_at?: string | null
          id?: string
          instance_id?: string | null
          partial_data?: Json
          sender_phone?: string
          state?: string
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "agent_sessions_instance_id_fkey"
            columns: ["instance_id"]
            isOneToOne: false
            referencedRelation: "whatsapp_instances"
            referencedColumns: ["id"]
          },
        ]
      }
      ai_followup_account_settings: {
        Row: {
          account_id: string
          business_hours_end: string
          business_hours_start: string
          enabled: boolean
          sender_email: string | null
          sender_name: string | null
          system_prompt_extra: string | null
          updated_at: string
          updated_by: string | null
          whatsapp_instance_id: string | null
        }
        Insert: {
          account_id: string
          business_hours_end?: string
          business_hours_start?: string
          enabled?: boolean
          sender_email?: string | null
          sender_name?: string | null
          system_prompt_extra?: string | null
          updated_at?: string
          updated_by?: string | null
          whatsapp_instance_id?: string | null
        }
        Update: {
          account_id?: string
          business_hours_end?: string
          business_hours_start?: string
          enabled?: boolean
          sender_email?: string | null
          sender_name?: string | null
          system_prompt_extra?: string | null
          updated_at?: string
          updated_by?: string | null
          whatsapp_instance_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "ai_followup_account_settings_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: true
            referencedRelation: "accounts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ai_followup_account_settings_whatsapp_instance_id_fkey"
            columns: ["whatsapp_instance_id"]
            isOneToOne: false
            referencedRelation: "whatsapp_instances"
            referencedColumns: ["id"]
          },
        ]
      }
      ai_followup_cadence_steps: {
        Row: {
          channel: string
          created_at: string
          delay_days: number
          id: string
          objective: string | null
          preferred_time: string | null
          step_order: number
          template_id: string
        }
        Insert: {
          channel: string
          created_at?: string
          delay_days?: number
          id?: string
          objective?: string | null
          preferred_time?: string | null
          step_order: number
          template_id: string
        }
        Update: {
          channel?: string
          created_at?: string
          delay_days?: number
          id?: string
          objective?: string | null
          preferred_time?: string | null
          step_order?: number
          template_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "ai_followup_cadence_steps_template_id_fkey"
            columns: ["template_id"]
            isOneToOne: false
            referencedRelation: "ai_followup_cadence_templates"
            referencedColumns: ["id"]
          },
        ]
      }
      ai_followup_cadence_templates: {
        Row: {
          account_id: string | null
          created_at: string
          created_by: string | null
          description: string | null
          eligible_stage_ids: string[] | null
          id: string
          is_active: boolean
          name: string
          updated_at: string
        }
        Insert: {
          account_id?: string | null
          created_at?: string
          created_by?: string | null
          description?: string | null
          eligible_stage_ids?: string[] | null
          id?: string
          is_active?: boolean
          name: string
          updated_at?: string
        }
        Update: {
          account_id?: string | null
          created_at?: string
          created_by?: string | null
          description?: string | null
          eligible_stage_ids?: string[] | null
          id?: string
          is_active?: boolean
          name?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "ai_followup_cadence_templates_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "accounts"
            referencedColumns: ["id"]
          },
        ]
      }
      appointment_notifications: {
        Row: {
          account_id: string
          appointment_id: string
          channel: string
          created_at: string | null
          error_message: string | null
          id: string
          payload: Json | null
          send_at: string
          sent_at: string | null
          status: string
          type: string
        }
        Insert: {
          account_id: string
          appointment_id: string
          channel: string
          created_at?: string | null
          error_message?: string | null
          id?: string
          payload?: Json | null
          send_at: string
          sent_at?: string | null
          status?: string
          type: string
        }
        Update: {
          account_id?: string
          appointment_id?: string
          channel?: string
          created_at?: string | null
          error_message?: string | null
          id?: string
          payload?: Json | null
          send_at?: string
          sent_at?: string | null
          status?: string
          type?: string
        }
        Relationships: [
          {
            foreignKeyName: "appointment_notifications_appointment_id_fkey"
            columns: ["appointment_id"]
            isOneToOne: false
            referencedRelation: "appointments"
            referencedColumns: ["id"]
          },
        ]
      }
      appointments: {
        Row: {
          account_id: string
          attendee_email: string | null
          attendee_name: string | null
          attendee_phone: string | null
          created_at: string
          created_by: string | null
          description: string | null
          end_time: string
          google_event_id: string | null
          id: string
          lead_id: string | null
          location: string | null
          reminder_sent: boolean | null
          start_time: string
          status: string | null
          title: string
          updated_at: string
        }
        Insert: {
          account_id: string
          attendee_email?: string | null
          attendee_name?: string | null
          attendee_phone?: string | null
          created_at?: string
          created_by?: string | null
          description?: string | null
          end_time: string
          google_event_id?: string | null
          id?: string
          lead_id?: string | null
          location?: string | null
          reminder_sent?: boolean | null
          start_time: string
          status?: string | null
          title: string
          updated_at?: string
        }
        Update: {
          account_id?: string
          attendee_email?: string | null
          attendee_name?: string | null
          attendee_phone?: string | null
          created_at?: string
          created_by?: string | null
          description?: string | null
          end_time?: string
          google_event_id?: string | null
          id?: string
          lead_id?: string | null
          location?: string | null
          reminder_sent?: boolean | null
          start_time?: string
          status?: string | null
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "appointments_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "accounts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "appointments_lead_id_fkey"
            columns: ["lead_id"]
            isOneToOne: false
            referencedRelation: "leads"
            referencedColumns: ["id"]
          },
        ]
      }
      chat_conversations: {
        Row: {
          created_at: string
          created_by: string | null
          dm_key: string | null
          id: string
          kind: string
          last_message_at: string
          name: string | null
          updated_at: string
        }
        Insert: {
          created_at?: string
          created_by?: string | null
          dm_key?: string | null
          id?: string
          kind?: string
          last_message_at?: string
          name?: string | null
          updated_at?: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          dm_key?: string | null
          id?: string
          kind?: string
          last_message_at?: string
          name?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      chat_messages: {
        Row: {
          attachment_mime: string | null
          attachment_name: string | null
          attachment_path: string | null
          attachment_size: number | null
          body: string
          conversation_id: string
          created_at: string
          edited_at: string | null
          email_digest_sent_at: string | null
          id: string
          sender_name: string | null
          sender_user_id: string | null
          updated_at: string
          wa_notified_at: string | null
        }
        Insert: {
          attachment_mime?: string | null
          attachment_name?: string | null
          attachment_path?: string | null
          attachment_size?: number | null
          body: string
          conversation_id: string
          created_at?: string
          edited_at?: string | null
          email_digest_sent_at?: string | null
          id?: string
          sender_name?: string | null
          sender_user_id?: string | null
          updated_at?: string
          wa_notified_at?: string | null
        }
        Update: {
          attachment_mime?: string | null
          attachment_name?: string | null
          attachment_path?: string | null
          attachment_size?: number | null
          body?: string
          conversation_id?: string
          created_at?: string
          edited_at?: string | null
          email_digest_sent_at?: string | null
          id?: string
          sender_name?: string | null
          sender_user_id?: string | null
          updated_at?: string
          wa_notified_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "chat_messages_conversation_id_fkey"
            columns: ["conversation_id"]
            isOneToOne: false
            referencedRelation: "chat_conversations"
            referencedColumns: ["id"]
          },
        ]
      }
      chat_participants: {
        Row: {
          conversation_id: string
          id: string
          joined_at: string
          last_read_at: string
          staff_id: string | null
          user_id: string
        }
        Insert: {
          conversation_id: string
          id?: string
          joined_at?: string
          last_read_at?: string
          staff_id?: string | null
          user_id: string
        }
        Update: {
          conversation_id?: string
          id?: string
          joined_at?: string
          last_read_at?: string
          staff_id?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "chat_participants_conversation_id_fkey"
            columns: ["conversation_id"]
            isOneToOne: false
            referencedRelation: "chat_conversations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "chat_participants_staff_id_fkey"
            columns: ["staff_id"]
            isOneToOne: false
            referencedRelation: "agency_staff"
            referencedColumns: ["id"]
          },
        ]
      }
      client_action_plan_activity: {
        Row: {
          account_id: string
          action: string
          action_plan_id: string
          created_at: string
          id: string
          item_id: string | null
          new_value: string | null
          old_value: string | null
          user_id: string | null
          user_name: string | null
        }
        Insert: {
          account_id: string
          action: string
          action_plan_id: string
          created_at?: string
          id?: string
          item_id?: string | null
          new_value?: string | null
          old_value?: string | null
          user_id?: string | null
          user_name?: string | null
        }
        Update: {
          account_id?: string
          action?: string
          action_plan_id?: string
          created_at?: string
          id?: string
          item_id?: string | null
          new_value?: string | null
          old_value?: string | null
          user_id?: string | null
          user_name?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "client_action_plan_activity_action_plan_id_fkey"
            columns: ["action_plan_id"]
            isOneToOne: false
            referencedRelation: "client_action_plans"
            referencedColumns: ["id"]
          },
        ]
      }
      client_action_plan_attachments: {
        Row: {
          account_id: string
          created_at: string
          created_by: string | null
          created_by_name: string | null
          id: string
          item_id: string
          mime_type: string | null
          name: string
          storage_path: string | null
          type: string
          url: string | null
        }
        Insert: {
          account_id: string
          created_at?: string
          created_by?: string | null
          created_by_name?: string | null
          id?: string
          item_id: string
          mime_type?: string | null
          name: string
          storage_path?: string | null
          type?: string
          url?: string | null
        }
        Update: {
          account_id?: string
          created_at?: string
          created_by?: string | null
          created_by_name?: string | null
          id?: string
          item_id?: string
          mime_type?: string | null
          name?: string
          storage_path?: string | null
          type?: string
          url?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "client_action_plan_attachments_item_id_fkey"
            columns: ["item_id"]
            isOneToOne: false
            referencedRelation: "client_action_plan_items"
            referencedColumns: ["id"]
          },
        ]
      }
      client_action_plan_checklist: {
        Row: {
          account_id: string
          completed: boolean
          completed_at: string | null
          completed_by: string | null
          created_at: string
          id: string
          item_id: string
          position: number
          title: string
        }
        Insert: {
          account_id: string
          completed?: boolean
          completed_at?: string | null
          completed_by?: string | null
          created_at?: string
          id?: string
          item_id: string
          position?: number
          title: string
        }
        Update: {
          account_id?: string
          completed?: boolean
          completed_at?: string | null
          completed_by?: string | null
          created_at?: string
          id?: string
          item_id?: string
          position?: number
          title?: string
        }
        Relationships: [
          {
            foreignKeyName: "client_action_plan_checklist_item_id_fkey"
            columns: ["item_id"]
            isOneToOne: false
            referencedRelation: "client_action_plan_items"
            referencedColumns: ["id"]
          },
        ]
      }
      client_action_plan_comments: {
        Row: {
          account_id: string
          content: string
          created_at: string
          id: string
          is_internal: boolean
          item_id: string
          user_id: string | null
          user_name: string | null
        }
        Insert: {
          account_id: string
          content: string
          created_at?: string
          id?: string
          is_internal?: boolean
          item_id: string
          user_id?: string | null
          user_name?: string | null
        }
        Update: {
          account_id?: string
          content?: string
          created_at?: string
          id?: string
          is_internal?: boolean
          item_id?: string
          user_id?: string | null
          user_name?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "client_action_plan_comments_item_id_fkey"
            columns: ["item_id"]
            isOneToOne: false
            referencedRelation: "client_action_plan_items"
            referencedColumns: ["id"]
          },
        ]
      }
      client_action_plan_items: {
        Row: {
          account_id: string
          action_plan_id: string
          assigned_staff_ids: string[]
          assigned_to_staff_id: string | null
          auto_complete_on_checklist: boolean
          client_responsible: boolean
          completed_at: string | null
          completed_by: string | null
          completed_by_name: string | null
          created_at: string
          created_by: string | null
          description: string | null
          due_date: string | null
          id: string
          linked_agency_task_id: string | null
          observations: string | null
          position: number
          priority: string
          responsible_type: string
          section_id: string | null
          start_date: string | null
          status: string
          title: string
          updated_at: string
        }
        Insert: {
          account_id: string
          action_plan_id: string
          assigned_staff_ids?: string[]
          assigned_to_staff_id?: string | null
          auto_complete_on_checklist?: boolean
          client_responsible?: boolean
          completed_at?: string | null
          completed_by?: string | null
          completed_by_name?: string | null
          created_at?: string
          created_by?: string | null
          description?: string | null
          due_date?: string | null
          id?: string
          linked_agency_task_id?: string | null
          observations?: string | null
          position?: number
          priority?: string
          responsible_type?: string
          section_id?: string | null
          start_date?: string | null
          status?: string
          title: string
          updated_at?: string
        }
        Update: {
          account_id?: string
          action_plan_id?: string
          assigned_staff_ids?: string[]
          assigned_to_staff_id?: string | null
          auto_complete_on_checklist?: boolean
          client_responsible?: boolean
          completed_at?: string | null
          completed_by?: string | null
          completed_by_name?: string | null
          created_at?: string
          created_by?: string | null
          description?: string | null
          due_date?: string | null
          id?: string
          linked_agency_task_id?: string | null
          observations?: string | null
          position?: number
          priority?: string
          responsible_type?: string
          section_id?: string | null
          start_date?: string | null
          status?: string
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "client_action_plan_items_action_plan_id_fkey"
            columns: ["action_plan_id"]
            isOneToOne: false
            referencedRelation: "client_action_plans"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "client_action_plan_items_assigned_to_staff_id_fkey"
            columns: ["assigned_to_staff_id"]
            isOneToOne: false
            referencedRelation: "agency_staff"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "client_action_plan_items_linked_agency_task_id_fkey"
            columns: ["linked_agency_task_id"]
            isOneToOne: false
            referencedRelation: "agency_tasks"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "client_action_plan_items_section_id_fkey"
            columns: ["section_id"]
            isOneToOne: false
            referencedRelation: "client_action_plan_sections"
            referencedColumns: ["id"]
          },
        ]
      }
      client_action_plan_sections: {
        Row: {
          account_id: string
          action_plan_id: string
          created_at: string
          description: string | null
          id: string
          name: string
          position: number
        }
        Insert: {
          account_id: string
          action_plan_id: string
          created_at?: string
          description?: string | null
          id?: string
          name: string
          position?: number
        }
        Update: {
          account_id?: string
          action_plan_id?: string
          created_at?: string
          description?: string | null
          id?: string
          name?: string
          position?: number
        }
        Relationships: [
          {
            foreignKeyName: "client_action_plan_sections_action_plan_id_fkey"
            columns: ["action_plan_id"]
            isOneToOne: false
            referencedRelation: "client_action_plans"
            referencedColumns: ["id"]
          },
        ]
      }
      client_action_plan_shares: {
        Row: {
          account_id: string
          action_plan_id: string
          created_at: string
          created_by: string | null
          expires_at: string | null
          id: string
          is_active: boolean
          permissions: Json
          token: string
          updated_at: string
        }
        Insert: {
          account_id: string
          action_plan_id: string
          created_at?: string
          created_by?: string | null
          expires_at?: string | null
          id?: string
          is_active?: boolean
          permissions?: Json
          token: string
          updated_at?: string
        }
        Update: {
          account_id?: string
          action_plan_id?: string
          created_at?: string
          created_by?: string | null
          expires_at?: string | null
          id?: string
          is_active?: boolean
          permissions?: Json
          token?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "client_action_plan_shares_action_plan_id_fkey"
            columns: ["action_plan_id"]
            isOneToOne: true
            referencedRelation: "client_action_plans"
            referencedColumns: ["id"]
          },
        ]
      }
      client_action_plans: {
        Row: {
          account_id: string
          created_at: string
          created_by: string | null
          description: string | null
          id: string
          name: string
          start_date: string | null
          status: string
          target_date: string | null
          updated_at: string
        }
        Insert: {
          account_id: string
          created_at?: string
          created_by?: string | null
          description?: string | null
          id?: string
          name: string
          start_date?: string | null
          status?: string
          target_date?: string | null
          updated_at?: string
        }
        Update: {
          account_id?: string
          created_at?: string
          created_by?: string | null
          description?: string | null
          id?: string
          name?: string
          start_date?: string | null
          status?: string
          target_date?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "client_action_plans_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "accounts"
            referencedColumns: ["id"]
          },
        ]
      }
      client_relationship_history: {
        Row: {
          account_id: string
          created_at: string
          engagement: string | null
          highlights: string[] | null
          id: string
          max_response_gap_hours: number | null
          message_count: number
          sentiment: string | null
          summary: string
          summary_date: string
        }
        Insert: {
          account_id: string
          created_at?: string
          engagement?: string | null
          highlights?: string[] | null
          id?: string
          max_response_gap_hours?: number | null
          message_count?: number
          sentiment?: string | null
          summary: string
          summary_date: string
        }
        Update: {
          account_id?: string
          created_at?: string
          engagement?: string | null
          highlights?: string[] | null
          id?: string
          max_response_gap_hours?: number | null
          message_count?: number
          sentiment?: string | null
          summary?: string
          summary_date?: string
        }
        Relationships: [
          {
            foreignKeyName: "client_relationship_history_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "accounts"
            referencedColumns: ["id"]
          },
        ]
      }
      client_relationship_messages: {
        Row: {
          account_id: string
          created_at: string
          direction: string
          id: string
          media_type: string | null
          message: string | null
          sender_name: string | null
          sender_phone: string | null
          source: string
          wa_message_id: string | null
        }
        Insert: {
          account_id: string
          created_at?: string
          direction?: string
          id?: string
          media_type?: string | null
          message?: string | null
          sender_name?: string | null
          sender_phone?: string | null
          source?: string
          wa_message_id?: string | null
        }
        Update: {
          account_id?: string
          created_at?: string
          direction?: string
          id?: string
          media_type?: string | null
          message?: string | null
          sender_name?: string | null
          sender_phone?: string | null
          source?: string
          wa_message_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "client_relationship_messages_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "accounts"
            referencedColumns: ["id"]
          },
        ]
      }
      client_relationship_alert_settings: {
        Row: {
          alert_group_jid: string | null
          alert_group_name: string | null
          id: boolean
          instance_name: string | null
          response_sla_minutes: number
          updated_at: string
        }
        Insert: {
          alert_group_jid?: string | null
          alert_group_name?: string | null
          id?: boolean
          instance_name?: string | null
          response_sla_minutes?: number
          updated_at?: string
        }
        Update: {
          alert_group_jid?: string | null
          alert_group_name?: string | null
          id?: boolean
          instance_name?: string | null
          response_sla_minutes?: number
          updated_at?: string
        }
        Relationships: []
      }
      client_relationship_settings: {
        Row: {
          account_id: string
          direct_contact_phones: string[]
          google_doc_id: string | null
          last_response_alert_at: string | null
          last_response_alert_message_id: string | null
          updated_at: string
          whatsapp_group_jid: string | null
          whatsapp_group_name: string | null
        }
        Insert: {
          account_id: string
          direct_contact_phones?: string[]
          google_doc_id?: string | null
          last_response_alert_at?: string | null
          last_response_alert_message_id?: string | null
          updated_at?: string
          whatsapp_group_jid?: string | null
          whatsapp_group_name?: string | null
        }
        Update: {
          account_id?: string
          direct_contact_phones?: string[]
          google_doc_id?: string | null
          last_response_alert_at?: string | null
          last_response_alert_message_id?: string | null
          updated_at?: string
          whatsapp_group_jid?: string | null
          whatsapp_group_name?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "client_relationship_settings_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: true
            referencedRelation: "accounts"
            referencedColumns: ["id"]
          },
        ]
      }
      client_revenue_months: {
        Row: {
          account_id: string
          ad_spend: number | null
          created_at: string
          created_by: string | null
          goal: number | null
          id: string
          month: number
          notes: string | null
          revenue: number
          sales_count: number | null
          updated_at: string
          year: number
        }
        Insert: {
          account_id: string
          ad_spend?: number | null
          created_at?: string
          created_by?: string | null
          goal?: number | null
          id?: string
          month: number
          notes?: string | null
          revenue?: number
          sales_count?: number | null
          updated_at?: string
          year: number
        }
        Update: {
          account_id?: string
          ad_spend?: number | null
          created_at?: string
          created_by?: string | null
          goal?: number | null
          id?: string
          month?: number
          notes?: string | null
          revenue?: number
          sales_count?: number | null
          updated_at?: string
          year?: number
        }
        Relationships: [
          {
            foreignKeyName: "client_revenue_months_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "accounts"
            referencedColumns: ["id"]
          },
        ]
      }
      commercial_activities: {
        Row: {
          account_id: string | null
          activity_date: string
          client_name: string | null
          contract_value: number | null
          created_at: string
          created_by: string | null
          id: string
          kind: Database["public"]["Enums"]["commercial_activity_kind"]
          notes: string | null
          quantity: number
          referred_name: string | null
          referrer_name: string | null
          source: string
          staff_id: string | null
          updated_at: string
        }
        Insert: {
          account_id?: string | null
          activity_date?: string
          client_name?: string | null
          contract_value?: number | null
          created_at?: string
          created_by?: string | null
          id?: string
          kind: Database["public"]["Enums"]["commercial_activity_kind"]
          notes?: string | null
          quantity?: number
          referred_name?: string | null
          referrer_name?: string | null
          source?: string
          staff_id?: string | null
          updated_at?: string
        }
        Update: {
          account_id?: string | null
          activity_date?: string
          client_name?: string | null
          contract_value?: number | null
          created_at?: string
          created_by?: string | null
          id?: string
          kind?: Database["public"]["Enums"]["commercial_activity_kind"]
          notes?: string | null
          quantity?: number
          referred_name?: string | null
          referrer_name?: string | null
          source?: string
          staff_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "commercial_activities_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "accounts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "commercial_activities_staff_id_fkey"
            columns: ["staff_id"]
            isOneToOne: false
            referencedRelation: "agency_staff"
            referencedColumns: ["id"]
          },
        ]
      }
      content_channels: {
        Row: {
          account_id: string | null
          color: string | null
          created_at: string | null
          id: string
          is_active: boolean
          name: string
          order_index: number
          updated_at: string | null
        }
        Insert: {
          account_id?: string | null
          color?: string | null
          created_at?: string | null
          id?: string
          is_active?: boolean
          name: string
          order_index?: number
          updated_at?: string | null
        }
        Update: {
          account_id?: string | null
          color?: string | null
          created_at?: string | null
          id?: string
          is_active?: boolean
          name?: string
          order_index?: number
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "content_channels_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "accounts"
            referencedColumns: ["id"]
          },
        ]
      }
      content_formats: {
        Row: {
          account_id: string | null
          color: string | null
          created_at: string | null
          id: string
          is_active: boolean
          name: string
          order_index: number
          updated_at: string | null
        }
        Insert: {
          account_id?: string | null
          color?: string | null
          created_at?: string | null
          id?: string
          is_active?: boolean
          name: string
          order_index?: number
          updated_at?: string | null
        }
        Update: {
          account_id?: string | null
          color?: string | null
          created_at?: string | null
          id?: string
          is_active?: boolean
          name?: string
          order_index?: number
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "content_formats_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "accounts"
            referencedColumns: ["id"]
          },
        ]
      }
      content_retina_categories: {
        Row: {
          account_id: string | null
          color: string | null
          created_at: string | null
          id: string
          is_active: boolean
          name: string
          order_index: number
          updated_at: string | null
        }
        Insert: {
          account_id?: string | null
          color?: string | null
          created_at?: string | null
          id?: string
          is_active?: boolean
          name: string
          order_index?: number
          updated_at?: string | null
        }
        Update: {
          account_id?: string | null
          color?: string | null
          created_at?: string | null
          id?: string
          is_active?: boolean
          name?: string
          order_index?: number
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "content_retina_categories_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "accounts"
            referencedColumns: ["id"]
          },
        ]
      }
      content_types: {
        Row: {
          account_id: string | null
          color: string | null
          created_at: string | null
          id: string
          is_active: boolean
          name: string
          order_index: number
          updated_at: string | null
        }
        Insert: {
          account_id?: string | null
          color?: string | null
          created_at?: string | null
          id?: string
          is_active?: boolean
          name: string
          order_index?: number
          updated_at?: string | null
        }
        Update: {
          account_id?: string | null
          color?: string | null
          created_at?: string | null
          id?: string
          is_active?: boolean
          name?: string
          order_index?: number
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "content_types_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "accounts"
            referencedColumns: ["id"]
          },
        ]
      }
      cs_churn_records: {
        Row: {
          account_id: string | null
          churn_date: string
          churn_month: string
          client_id: string | null
          client_name: string
          created_at: string
          created_by: string | null
          entry_month: string | null
          id: string
          monthly_value: number | null
          months_active: number | null
          notes: string | null
          reason: Database["public"]["Enums"]["cs_churn_reason"]
          reason_detail: string | null
          retention_attempted: boolean
          updated_at: string
        }
        Insert: {
          account_id?: string | null
          churn_date: string
          churn_month: string
          client_id?: string | null
          client_name: string
          created_at?: string
          created_by?: string | null
          entry_month?: string | null
          id?: string
          monthly_value?: number | null
          months_active?: number | null
          notes?: string | null
          reason: Database["public"]["Enums"]["cs_churn_reason"]
          reason_detail?: string | null
          retention_attempted?: boolean
          updated_at?: string
        }
        Update: {
          account_id?: string | null
          churn_date?: string
          churn_month?: string
          client_id?: string | null
          client_name?: string
          created_at?: string
          created_by?: string | null
          entry_month?: string | null
          id?: string
          monthly_value?: number | null
          months_active?: number | null
          notes?: string | null
          reason?: Database["public"]["Enums"]["cs_churn_reason"]
          reason_detail?: string | null
          retention_attempted?: boolean
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "cs_churn_records_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "accounts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "cs_churn_records_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "agency_clients"
            referencedColumns: ["id"]
          },
        ]
      }
      cs_followup_calls: {
        Row: {
          account_id: string | null
          client_id: string
          contact_made: boolean | null
          created_at: string
          id: string
          notes: string | null
          scheduled_date: string
          updated_at: string
        }
        Insert: {
          account_id?: string | null
          client_id: string
          contact_made?: boolean | null
          created_at?: string
          id?: string
          notes?: string | null
          scheduled_date: string
          updated_at?: string
        }
        Update: {
          account_id?: string | null
          client_id?: string
          contact_made?: boolean | null
          created_at?: string
          id?: string
          notes?: string | null
          scheduled_date?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "cs_followup_calls_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "accounts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "cs_followup_calls_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "agency_clients"
            referencedColumns: ["id"]
          },
        ]
      }
      cs_monthly_metrics: {
        Row: {
          active_clients: number | null
          calls_delivered_pct: number | null
          clients_in_calls: number | null
          created_at: string
          entries: number | null
          id: string
          ltv_months: number | null
          month: string
          notes: string | null
          off_target_clients: number | null
          overdue_clients: number | null
          renewals: number | null
          updated_at: string
          upsell_count: number | null
        }
        Insert: {
          active_clients?: number | null
          calls_delivered_pct?: number | null
          clients_in_calls?: number | null
          created_at?: string
          entries?: number | null
          id?: string
          ltv_months?: number | null
          month: string
          notes?: string | null
          off_target_clients?: number | null
          overdue_clients?: number | null
          renewals?: number | null
          updated_at?: string
          upsell_count?: number | null
        }
        Update: {
          active_clients?: number | null
          calls_delivered_pct?: number | null
          clients_in_calls?: number | null
          created_at?: string
          entries?: number | null
          id?: string
          ltv_months?: number | null
          month?: string
          notes?: string | null
          off_target_clients?: number | null
          overdue_clients?: number | null
          renewals?: number | null
          updated_at?: string
          upsell_count?: number | null
        }
        Relationships: []
      }
      cs_results_meetings: {
        Row: {
          account_id: string | null
          client_emails: string[]
          client_id: string
          created_at: string
          duration_minutes: number
          google_event_id: string | null
          held: boolean | null
          id: string
          meet_link: string | null
          notes: string | null
          organizer_staff_id: string | null
          participant_staff_ids: string[]
          scheduled_date: string
          scheduled_time: string | null
          sync_error: string | null
          updated_at: string
        }
        Insert: {
          account_id?: string | null
          client_emails?: string[]
          client_id: string
          created_at?: string
          duration_minutes?: number
          google_event_id?: string | null
          held?: boolean | null
          id?: string
          meet_link?: string | null
          notes?: string | null
          organizer_staff_id?: string | null
          participant_staff_ids?: string[]
          scheduled_date: string
          scheduled_time?: string | null
          sync_error?: string | null
          updated_at?: string
        }
        Update: {
          account_id?: string | null
          client_emails?: string[]
          client_id?: string
          created_at?: string
          duration_minutes?: number
          google_event_id?: string | null
          held?: boolean | null
          id?: string
          meet_link?: string | null
          notes?: string | null
          organizer_staff_id?: string | null
          participant_staff_ids?: string[]
          scheduled_date?: string
          scheduled_time?: string | null
          sync_error?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "cs_results_meetings_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "accounts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "cs_results_meetings_organizer_staff_id_fkey"
            columns: ["organizer_staff_id"]
            isOneToOne: false
            referencedRelation: "agency_staff"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "cs_results_meetings_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "agency_clients"
            referencedColumns: ["id"]
          },
        ]
      }
      email_send_log: {
        Row: {
          created_at: string
          error_message: string | null
          id: string
          message_id: string | null
          metadata: Json | null
          recipient_email: string
          status: string
          template_name: string
        }
        Insert: {
          created_at?: string
          error_message?: string | null
          id?: string
          message_id?: string | null
          metadata?: Json | null
          recipient_email: string
          status: string
          template_name: string
        }
        Update: {
          created_at?: string
          error_message?: string | null
          id?: string
          message_id?: string | null
          metadata?: Json | null
          recipient_email?: string
          status?: string
          template_name?: string
        }
        Relationships: []
      }
      email_send_state: {
        Row: {
          auth_email_ttl_minutes: number
          batch_size: number
          id: number
          retry_after_until: string | null
          send_delay_ms: number
          transactional_email_ttl_minutes: number
          updated_at: string
        }
        Insert: {
          auth_email_ttl_minutes?: number
          batch_size?: number
          id?: number
          retry_after_until?: string | null
          send_delay_ms?: number
          transactional_email_ttl_minutes?: number
          updated_at?: string
        }
        Update: {
          auth_email_ttl_minutes?: number
          batch_size?: number
          id?: number
          retry_after_until?: string | null
          send_delay_ms?: number
          transactional_email_ttl_minutes?: number
          updated_at?: string
        }
        Relationships: []
      }
      email_unsubscribe_tokens: {
        Row: {
          created_at: string
          email: string
          id: string
          token: string
          used_at: string | null
        }
        Insert: {
          created_at?: string
          email: string
          id?: string
          token: string
          used_at?: string | null
        }
        Update: {
          created_at?: string
          email?: string
          id?: string
          token?: string
          used_at?: string | null
        }
        Relationships: []
      }
      google_calendar_connections: {
        Row: {
          access_token: string
          account_id: string
          calendar_id: string | null
          created_at: string
          id: string
          is_active: boolean | null
          refresh_token: string | null
          token_expires_at: string | null
          updated_at: string
          user_id: string
        }
        Insert: {
          access_token: string
          account_id: string
          calendar_id?: string | null
          created_at?: string
          id?: string
          is_active?: boolean | null
          refresh_token?: string | null
          token_expires_at?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          access_token?: string
          account_id?: string
          calendar_id?: string | null
          created_at?: string
          id?: string
          is_active?: boolean | null
          refresh_token?: string | null
          token_expires_at?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "google_calendar_connections_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: true
            referencedRelation: "accounts"
            referencedColumns: ["id"]
          },
        ]
      }
      lead_attachments: {
        Row: {
          account_id: string
          created_at: string | null
          file_name: string
          file_path: string
          file_size: number | null
          id: string
          lead_id: string
          mime_type: string | null
          uploaded_by: string | null
        }
        Insert: {
          account_id: string
          created_at?: string | null
          file_name: string
          file_path: string
          file_size?: number | null
          id?: string
          lead_id: string
          mime_type?: string | null
          uploaded_by?: string | null
        }
        Update: {
          account_id?: string
          created_at?: string | null
          file_name?: string
          file_path?: string
          file_size?: number | null
          id?: string
          lead_id?: string
          mime_type?: string | null
          uploaded_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "lead_attachments_lead_id_fkey"
            columns: ["lead_id"]
            isOneToOne: false
            referencedRelation: "leads"
            referencedColumns: ["id"]
          },
        ]
      }
      lead_capture_webhooks: {
        Row: {
          account_id: string
          created_at: string
          created_by: string | null
          id: string
          is_active: boolean
          name: string | null
          target_pipeline_id: string | null
          target_stage_id: string | null
          token: string
          updated_at: string
        }
        Insert: {
          account_id: string
          created_at?: string
          created_by?: string | null
          id?: string
          is_active?: boolean
          name?: string | null
          target_pipeline_id?: string | null
          target_stage_id?: string | null
          token: string
          updated_at?: string
        }
        Update: {
          account_id?: string
          created_at?: string
          created_by?: string | null
          id?: string
          is_active?: boolean
          name?: string | null
          target_pipeline_id?: string | null
          target_stage_id?: string | null
          token?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "lead_capture_webhooks_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "accounts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lead_capture_webhooks_target_pipeline_id_fkey"
            columns: ["target_pipeline_id"]
            isOneToOne: false
            referencedRelation: "pipelines"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lead_capture_webhooks_target_stage_id_fkey"
            columns: ["target_stage_id"]
            isOneToOne: false
            referencedRelation: "pipeline_stages"
            referencedColumns: ["id"]
          },
        ]
      }
      lead_followup_email_queue: {
        Row: {
          account_id: string
          attempts: number
          body_html: string
          body_text: string | null
          created_at: string
          enrollment_step_id: string | null
          error: string | null
          id: string
          lead_id: string
          scheduled_at: string
          sent_at: string | null
          status: string
          subject: string
          to_email: string
        }
        Insert: {
          account_id: string
          attempts?: number
          body_html: string
          body_text?: string | null
          created_at?: string
          enrollment_step_id?: string | null
          error?: string | null
          id?: string
          lead_id: string
          scheduled_at?: string
          sent_at?: string | null
          status?: string
          subject: string
          to_email: string
        }
        Update: {
          account_id?: string
          attempts?: number
          body_html?: string
          body_text?: string | null
          created_at?: string
          enrollment_step_id?: string | null
          error?: string | null
          id?: string
          lead_id?: string
          scheduled_at?: string
          sent_at?: string | null
          status?: string
          subject?: string
          to_email?: string
        }
        Relationships: [
          {
            foreignKeyName: "lead_followup_email_queue_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "accounts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lead_followup_email_queue_enrollment_step_id_fkey"
            columns: ["enrollment_step_id"]
            isOneToOne: false
            referencedRelation: "lead_followup_enrollment_steps"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lead_followup_email_queue_lead_id_fkey"
            columns: ["lead_id"]
            isOneToOne: false
            referencedRelation: "leads"
            referencedColumns: ["id"]
          },
        ]
      }
      lead_followup_enrollment_steps: {
        Row: {
          ai_message: string | null
          channel: string
          created_at: string
          enrollment_id: string
          error: string | null
          executed_at: string | null
          id: string
          objective: string | null
          scheduled_at: string
          status: string
          step_order: number
          task_id: string | null
        }
        Insert: {
          ai_message?: string | null
          channel: string
          created_at?: string
          enrollment_id: string
          error?: string | null
          executed_at?: string | null
          id?: string
          objective?: string | null
          scheduled_at: string
          status?: string
          step_order: number
          task_id?: string | null
        }
        Update: {
          ai_message?: string | null
          channel?: string
          created_at?: string
          enrollment_id?: string
          error?: string | null
          executed_at?: string | null
          id?: string
          objective?: string | null
          scheduled_at?: string
          status?: string
          step_order?: number
          task_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "lead_followup_enrollment_steps_enrollment_id_fkey"
            columns: ["enrollment_id"]
            isOneToOne: false
            referencedRelation: "lead_followup_enrollments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lead_followup_enrollment_steps_task_id_fkey"
            columns: ["task_id"]
            isOneToOne: false
            referencedRelation: "agency_tasks"
            referencedColumns: ["id"]
          },
        ]
      }
      lead_followup_enrollments: {
        Row: {
          account_id: string
          created_at: string
          current_step: number
          enrolled_at: string
          enrolled_by: string | null
          id: string
          lead_id: string
          status: string
          stopped_at: string | null
          stopped_reason: string | null
          template_id: string | null
          updated_at: string
        }
        Insert: {
          account_id: string
          created_at?: string
          current_step?: number
          enrolled_at?: string
          enrolled_by?: string | null
          id?: string
          lead_id: string
          status?: string
          stopped_at?: string | null
          stopped_reason?: string | null
          template_id?: string | null
          updated_at?: string
        }
        Update: {
          account_id?: string
          created_at?: string
          current_step?: number
          enrolled_at?: string
          enrolled_by?: string | null
          id?: string
          lead_id?: string
          status?: string
          stopped_at?: string | null
          stopped_reason?: string | null
          template_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "lead_followup_enrollments_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "accounts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lead_followup_enrollments_lead_id_fkey"
            columns: ["lead_id"]
            isOneToOne: false
            referencedRelation: "leads"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lead_followup_enrollments_template_id_fkey"
            columns: ["template_id"]
            isOneToOne: false
            referencedRelation: "ai_followup_cadence_templates"
            referencedColumns: ["id"]
          },
        ]
      }
      lead_interactions: {
        Row: {
          account_id: string
          canal: string | null
          created_at: string | null
          direction: string | null
          id: string
          is_follow_up: boolean
          lead_id: string
          media_duration: number | null
          media_filename: string | null
          media_mime_type: string | null
          media_type: string | null
          media_url: string | null
          message: string | null
          origem: string | null
          push_name: string | null
        }
        Insert: {
          account_id: string
          canal?: string | null
          created_at?: string | null
          direction?: string | null
          id?: string
          is_follow_up?: boolean
          lead_id: string
          media_duration?: number | null
          media_filename?: string | null
          media_mime_type?: string | null
          media_type?: string | null
          media_url?: string | null
          message?: string | null
          origem?: string | null
          push_name?: string | null
        }
        Update: {
          account_id?: string
          canal?: string | null
          created_at?: string | null
          direction?: string | null
          id?: string
          is_follow_up?: boolean
          lead_id?: string
          media_duration?: number | null
          media_filename?: string | null
          media_mime_type?: string | null
          media_type?: string | null
          media_url?: string | null
          message?: string | null
          origem?: string | null
          push_name?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "lead_interactions_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "accounts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lead_interactions_lead_id_fkey"
            columns: ["lead_id"]
            isOneToOne: false
            referencedRelation: "leads"
            referencedColumns: ["id"]
          },
        ]
      }
      lead_interest_options: {
        Row: {
          account_id: string
          created_at: string | null
          id: string
          name: string
          order_index: number
        }
        Insert: {
          account_id: string
          created_at?: string | null
          id?: string
          name: string
          order_index?: number
        }
        Update: {
          account_id?: string
          created_at?: string | null
          id?: string
          name?: string
          order_index?: number
        }
        Relationships: [
          {
            foreignKeyName: "lead_interest_options_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "accounts"
            referencedColumns: ["id"]
          },
        ]
      }
      lead_niche_options: {
        Row: {
          account_id: string
          created_at: string | null
          id: string
          name: string
          order_index: number
        }
        Insert: {
          account_id: string
          created_at?: string | null
          id?: string
          name: string
          order_index?: number
        }
        Update: {
          account_id?: string
          created_at?: string | null
          id?: string
          name?: string
          order_index?: number
        }
        Relationships: []
      }
      lead_observations: {
        Row: {
          account_id: string
          content: string
          created_at: string | null
          created_by: string
          created_by_name: string | null
          id: string
          lead_id: string
        }
        Insert: {
          account_id: string
          content: string
          created_at?: string | null
          created_by: string
          created_by_name?: string | null
          id?: string
          lead_id: string
        }
        Update: {
          account_id?: string
          content?: string
          created_at?: string | null
          created_by?: string
          created_by_name?: string | null
          id?: string
          lead_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "lead_observations_lead_id_fkey"
            columns: ["lead_id"]
            isOneToOne: false
            referencedRelation: "leads"
            referencedColumns: ["id"]
          },
        ]
      }
      leads: {
        Row: {
          account_id: string | null
          assigned_to: string | null
          cidade: string | null
          closed_at: string | null
          data_criacao: string
          email: string | null
          etapa_funil: string
          fbclid: string | null
          follow_up_date: string | null
          gclid: string | null
          has_unread_message: boolean | null
          id: string
          instagram: string | null
          instagram_url: string | null
          interesse: string | null
          last_message_preview: string | null
          lead_source: string | null
          nicho: string | null
          nome: string
          observacoes: string | null
          organization_id: string | null
          pipeline_id: string | null
          stage_id: string | null
          telefone: string
          uf: string | null
          ultima_interacao_at: string | null
          utm_campaign: string | null
          utm_content: string | null
          utm_medium: string | null
          utm_source: string | null
          utm_term: string | null
          valor: number | null
          website_url: string | null
        }
        Insert: {
          account_id?: string | null
          assigned_to?: string | null
          cidade?: string | null
          closed_at?: string | null
          data_criacao?: string
          email?: string | null
          etapa_funil?: string
          fbclid?: string | null
          follow_up_date?: string | null
          gclid?: string | null
          has_unread_message?: boolean | null
          id?: string
          instagram?: string | null
          instagram_url?: string | null
          interesse?: string | null
          last_message_preview?: string | null
          lead_source?: string | null
          nicho?: string | null
          nome: string
          observacoes?: string | null
          organization_id?: string | null
          pipeline_id?: string | null
          stage_id?: string | null
          telefone: string
          uf?: string | null
          ultima_interacao_at?: string | null
          utm_campaign?: string | null
          utm_content?: string | null
          utm_medium?: string | null
          utm_source?: string | null
          utm_term?: string | null
          valor?: number | null
          website_url?: string | null
        }
        Update: {
          account_id?: string | null
          assigned_to?: string | null
          cidade?: string | null
          closed_at?: string | null
          data_criacao?: string
          email?: string | null
          etapa_funil?: string
          fbclid?: string | null
          follow_up_date?: string | null
          gclid?: string | null
          has_unread_message?: boolean | null
          id?: string
          instagram?: string | null
          instagram_url?: string | null
          interesse?: string | null
          last_message_preview?: string | null
          lead_source?: string | null
          nicho?: string | null
          nome?: string
          observacoes?: string | null
          organization_id?: string | null
          pipeline_id?: string | null
          stage_id?: string | null
          telefone?: string
          uf?: string | null
          ultima_interacao_at?: string | null
          utm_campaign?: string | null
          utm_content?: string | null
          utm_medium?: string | null
          utm_source?: string | null
          utm_term?: string | null
          valor?: number | null
          website_url?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "leads_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "accounts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "leads_assigned_to_fkey"
            columns: ["assigned_to"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "leads_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "leads_pipeline_id_fkey"
            columns: ["pipeline_id"]
            isOneToOne: false
            referencedRelation: "pipelines"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "leads_stage_id_fkey"
            columns: ["stage_id"]
            isOneToOne: false
            referencedRelation: "pipeline_stages"
            referencedColumns: ["id"]
          },
        ]
      }
      organizations: {
        Row: {
          created_at: string
          id: string
          name: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          id?: string
          name: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          id?: string
          name?: string
          updated_at?: string
        }
        Relationships: []
      }
      pipeline_automations: {
        Row: {
          account_id: string
          action_type: string
          config: Json
          created_at: string
          created_by: string | null
          id: string
          is_active: boolean
          pipeline_id: string
          stage_id: string | null
          trigger_event: string
          updated_at: string
        }
        Insert: {
          account_id: string
          action_type: string
          config?: Json
          created_at?: string
          created_by?: string | null
          id?: string
          is_active?: boolean
          pipeline_id: string
          stage_id?: string | null
          trigger_event?: string
          updated_at?: string
        }
        Update: {
          account_id?: string
          action_type?: string
          config?: Json
          created_at?: string
          created_by?: string | null
          id?: string
          is_active?: boolean
          pipeline_id?: string
          stage_id?: string | null
          trigger_event?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "pipeline_automations_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "accounts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pipeline_automations_pipeline_id_fkey"
            columns: ["pipeline_id"]
            isOneToOne: false
            referencedRelation: "pipelines"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pipeline_automations_stage_id_fkey"
            columns: ["stage_id"]
            isOneToOne: false
            referencedRelation: "pipeline_stages"
            referencedColumns: ["id"]
          },
        ]
      }
      pipeline_stages: {
        Row: {
          account_id: string | null
          color: string | null
          created_at: string | null
          id: string
          name: string
          order_index: number
          organization_id: string | null
          pipeline_id: string
          stage_type: string
          updated_at: string
        }
        Insert: {
          account_id?: string | null
          color?: string | null
          created_at?: string | null
          id?: string
          name: string
          order_index?: number
          organization_id?: string | null
          pipeline_id: string
          stage_type?: string
          updated_at?: string
        }
        Update: {
          account_id?: string | null
          color?: string | null
          created_at?: string | null
          id?: string
          name?: string
          order_index?: number
          organization_id?: string | null
          pipeline_id?: string
          stage_type?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "pipeline_stages_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "accounts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pipeline_stages_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pipeline_stages_pipeline_id_fkey"
            columns: ["pipeline_id"]
            isOneToOne: false
            referencedRelation: "pipelines"
            referencedColumns: ["id"]
          },
        ]
      }
      pipelines: {
        Row: {
          account_id: string
          color: string | null
          created_at: string
          created_by: string | null
          description: string | null
          id: string
          is_active: boolean
          is_default: boolean
          name: string
          updated_at: string
        }
        Insert: {
          account_id: string
          color?: string | null
          created_at?: string
          created_by?: string | null
          description?: string | null
          id?: string
          is_active?: boolean
          is_default?: boolean
          name: string
          updated_at?: string
        }
        Update: {
          account_id?: string
          color?: string | null
          created_at?: string
          created_by?: string | null
          description?: string | null
          id?: string
          is_active?: boolean
          is_default?: boolean
          name?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "pipelines_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "accounts"
            referencedColumns: ["id"]
          },
        ]
      }
      playbook_documents: {
        Row: {
          created_at: string
          created_by: string | null
          description: string | null
          document_type: Database["public"]["Enums"]["playbook_document_type"]
          drive_url: string
          folder_id: string | null
          id: string
          responsible_area: Database["public"]["Enums"]["task_area"] | null
          status: string
          tags: string[] | null
          title: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          created_by?: string | null
          description?: string | null
          document_type?: Database["public"]["Enums"]["playbook_document_type"]
          drive_url: string
          folder_id?: string | null
          id?: string
          responsible_area?: Database["public"]["Enums"]["task_area"] | null
          status?: string
          tags?: string[] | null
          title: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          description?: string | null
          document_type?: Database["public"]["Enums"]["playbook_document_type"]
          drive_url?: string
          folder_id?: string | null
          id?: string
          responsible_area?: Database["public"]["Enums"]["task_area"] | null
          status?: string
          tags?: string[] | null
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "playbook_documents_folder_id_fkey"
            columns: ["folder_id"]
            isOneToOne: false
            referencedRelation: "playbook_folders"
            referencedColumns: ["id"]
          },
        ]
      }
      playbook_folders: {
        Row: {
          color: string | null
          created_at: string
          created_by: string | null
          description: string | null
          icon: string | null
          id: string
          name: string
          order_index: number
          updated_at: string
        }
        Insert: {
          color?: string | null
          created_at?: string
          created_by?: string | null
          description?: string | null
          icon?: string | null
          id?: string
          name: string
          order_index?: number
          updated_at?: string
        }
        Update: {
          color?: string | null
          created_at?: string
          created_by?: string | null
          description?: string | null
          icon?: string | null
          id?: string
          name?: string
          order_index?: number
          updated_at?: string
        }
        Relationships: []
      }
      playbook_permissions: {
        Row: {
          can_create: boolean
          can_delete: boolean
          can_edit: boolean
          created_at: string
          id: string
          user_id: string
        }
        Insert: {
          can_create?: boolean
          can_delete?: boolean
          can_edit?: boolean
          created_at?: string
          id?: string
          user_id: string
        }
        Update: {
          can_create?: boolean
          can_delete?: boolean
          can_edit?: boolean
          created_at?: string
          id?: string
          user_id?: string
        }
        Relationships: []
      }
      profiles: {
        Row: {
          account_id: string | null
          created_at: string | null
          default_account_id: string | null
          email: string | null
          full_name: string | null
          id: string
          organization_id: string | null
          role: string
          updated_at: string | null
        }
        Insert: {
          account_id?: string | null
          created_at?: string | null
          default_account_id?: string | null
          email?: string | null
          full_name?: string | null
          id: string
          organization_id?: string | null
          role?: string
          updated_at?: string | null
        }
        Update: {
          account_id?: string | null
          created_at?: string | null
          default_account_id?: string | null
          email?: string | null
          full_name?: string | null
          id?: string
          organization_id?: string | null
          role?: string
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "profiles_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "accounts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "profiles_default_account_id_fkey"
            columns: ["default_account_id"]
            isOneToOne: false
            referencedRelation: "accounts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "profiles_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      reference_library: {
        Row: {
          account_id: string
          created_at: string | null
          created_by: string | null
          description: string | null
          id: string
          image_url: string | null
          kind: string
          tags: string[] | null
          title: string
          updated_at: string | null
          url: string | null
        }
        Insert: {
          account_id: string
          created_at?: string | null
          created_by?: string | null
          description?: string | null
          id?: string
          image_url?: string | null
          kind?: string
          tags?: string[] | null
          title: string
          updated_at?: string | null
          url?: string | null
        }
        Update: {
          account_id?: string
          created_at?: string | null
          created_by?: string | null
          description?: string | null
          id?: string
          image_url?: string | null
          kind?: string
          tags?: string[] | null
          title?: string
          updated_at?: string | null
          url?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "reference_library_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "accounts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reference_library_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      social_post_comments: {
        Row: {
          author_id: string
          author_role: string
          created_at: string
          id: string
          is_internal: boolean
          message: string
          post_id: string
        }
        Insert: {
          author_id: string
          author_role?: string
          created_at?: string
          id?: string
          is_internal?: boolean
          message: string
          post_id: string
        }
        Update: {
          author_id?: string
          author_role?: string
          created_at?: string
          id?: string
          is_internal?: boolean
          message?: string
          post_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "social_post_comments_author_id_fkey"
            columns: ["author_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "social_post_comments_post_id_fkey"
            columns: ["post_id"]
            isOneToOne: false
            referencedRelation: "social_posts"
            referencedColumns: ["id"]
          },
        ]
      }
      social_posts: {
        Row: {
          account_id: string
          assets_url: string | null
          caption: string | null
          channel: string
          client_approval_at: string | null
          client_approval_status: Database["public"]["Enums"]["client_approval_status"]
          client_approved_by: string | null
          content_description: string | null
          created_at: string
          created_by: string | null
          drive_folder_url: string | null
          editorial_line: string | null
          form: string | null
          format: string | null
          id: string
          notes: string | null
          publish_date: string
          publish_time: string | null
          responsible_id: string | null
          retina: string | null
          status: Database["public"]["Enums"]["post_status"]
          status_updated_at: string | null
          status_updated_by: string | null
          title: string
          updated_at: string
        }
        Insert: {
          account_id: string
          assets_url?: string | null
          caption?: string | null
          channel: string
          client_approval_at?: string | null
          client_approval_status?: Database["public"]["Enums"]["client_approval_status"]
          client_approved_by?: string | null
          content_description?: string | null
          created_at?: string
          created_by?: string | null
          drive_folder_url?: string | null
          editorial_line?: string | null
          form?: string | null
          format?: string | null
          id?: string
          notes?: string | null
          publish_date: string
          publish_time?: string | null
          responsible_id?: string | null
          retina?: string | null
          status?: Database["public"]["Enums"]["post_status"]
          status_updated_at?: string | null
          status_updated_by?: string | null
          title: string
          updated_at?: string
        }
        Update: {
          account_id?: string
          assets_url?: string | null
          caption?: string | null
          channel?: string
          client_approval_at?: string | null
          client_approval_status?: Database["public"]["Enums"]["client_approval_status"]
          client_approved_by?: string | null
          content_description?: string | null
          created_at?: string
          created_by?: string | null
          drive_folder_url?: string | null
          editorial_line?: string | null
          form?: string | null
          format?: string | null
          id?: string
          notes?: string | null
          publish_date?: string
          publish_time?: string | null
          responsible_id?: string | null
          retina?: string | null
          status?: Database["public"]["Enums"]["post_status"]
          status_updated_at?: string | null
          status_updated_by?: string | null
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "social_posts_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "accounts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "social_posts_client_approved_by_fkey"
            columns: ["client_approved_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "social_posts_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "social_posts_responsible_id_fkey"
            columns: ["responsible_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "social_posts_status_updated_by_fkey"
            columns: ["status_updated_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      staff_client_permissions: {
        Row: {
          account_id: string
          can_calendar: boolean | null
          can_campaigns: boolean | null
          can_create_pipelines: boolean | null
          can_dashboard: boolean | null
          can_delete_pipelines: boolean | null
          can_edit_pipelines: boolean | null
          can_files: boolean | null
          can_funnel_config: boolean | null
          can_kanban: boolean | null
          can_leads: boolean | null
          can_move_leads: boolean | null
          can_team: boolean | null
          can_transfer_leads_between_pipelines: boolean | null
          can_video_schedule: boolean
          can_view_pipelines: boolean | null
          can_whatsapp: boolean | null
          created_at: string | null
          id: string
          staff_id: string
          updated_at: string | null
        }
        Insert: {
          account_id: string
          can_calendar?: boolean | null
          can_campaigns?: boolean | null
          can_create_pipelines?: boolean | null
          can_dashboard?: boolean | null
          can_delete_pipelines?: boolean | null
          can_edit_pipelines?: boolean | null
          can_files?: boolean | null
          can_funnel_config?: boolean | null
          can_kanban?: boolean | null
          can_leads?: boolean | null
          can_move_leads?: boolean | null
          can_team?: boolean | null
          can_transfer_leads_between_pipelines?: boolean | null
          can_video_schedule?: boolean
          can_view_pipelines?: boolean | null
          can_whatsapp?: boolean | null
          created_at?: string | null
          id?: string
          staff_id: string
          updated_at?: string | null
        }
        Update: {
          account_id?: string
          can_calendar?: boolean | null
          can_campaigns?: boolean | null
          can_create_pipelines?: boolean | null
          can_dashboard?: boolean | null
          can_delete_pipelines?: boolean | null
          can_edit_pipelines?: boolean | null
          can_files?: boolean | null
          can_funnel_config?: boolean | null
          can_kanban?: boolean | null
          can_leads?: boolean | null
          can_move_leads?: boolean | null
          can_team?: boolean | null
          can_transfer_leads_between_pipelines?: boolean | null
          can_video_schedule?: boolean
          can_view_pipelines?: boolean | null
          can_whatsapp?: boolean | null
          created_at?: string | null
          id?: string
          staff_id?: string
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "staff_client_permissions_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "accounts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "staff_client_permissions_staff_id_fkey"
            columns: ["staff_id"]
            isOneToOne: false
            referencedRelation: "agency_staff"
            referencedColumns: ["id"]
          },
        ]
      }
      strategy_documents: {
        Row: {
          account_id: string
          content: Json | null
          created_at: string | null
          created_by: string | null
          id: string
          order_index: number | null
          title: string
          type: string
          updated_at: string | null
        }
        Insert: {
          account_id: string
          content?: Json | null
          created_at?: string | null
          created_by?: string | null
          id?: string
          order_index?: number | null
          title: string
          type: string
          updated_at?: string | null
        }
        Update: {
          account_id?: string
          content?: Json | null
          created_at?: string | null
          created_by?: string | null
          id?: string
          order_index?: number | null
          title?: string
          type?: string
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "strategy_documents_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "accounts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "strategy_documents_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      suppressed_emails: {
        Row: {
          created_at: string
          email: string
          id: string
          metadata: Json | null
          reason: string
        }
        Insert: {
          created_at?: string
          email: string
          id?: string
          metadata?: Json | null
          reason: string
        }
        Update: {
          created_at?: string
          email?: string
          id?: string
          metadata?: Json | null
          reason?: string
        }
        Relationships: []
      }
      user_roles: {
        Row: {
          created_at: string | null
          id: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Insert: {
          created_at?: string | null
          id?: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Update: {
          created_at?: string | null
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id?: string
        }
        Relationships: []
      }
      video_edit_logs: {
        Row: {
          account_id: string
          created_at: string
          created_by: string | null
          data: string
          id: string
          observacoes: string | null
          quantidade: number
          retrabalho: boolean
          task_id: string | null
          updated_at: string
        }
        Insert: {
          account_id: string
          created_at?: string
          created_by?: string | null
          data: string
          id?: string
          observacoes?: string | null
          quantidade?: number
          retrabalho?: boolean
          task_id?: string | null
          updated_at?: string
        }
        Update: {
          account_id?: string
          created_at?: string
          created_by?: string | null
          data?: string
          id?: string
          observacoes?: string | null
          quantidade?: number
          retrabalho?: boolean
          task_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "video_edit_logs_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "accounts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "video_edit_logs_task_id_fkey"
            columns: ["task_id"]
            isOneToOne: false
            referencedRelation: "agency_tasks"
            referencedColumns: ["id"]
          },
        ]
      }
      video_edit_plans: {
        Row: {
          account_id: string
          created_at: string
          created_by: string | null
          id: string
          planejado: number
          updated_at: string
          week_start: string
        }
        Insert: {
          account_id: string
          created_at?: string
          created_by?: string | null
          id?: string
          planejado?: number
          updated_at?: string
          week_start: string
        }
        Update: {
          account_id?: string
          created_at?: string
          created_by?: string | null
          id?: string
          planejado?: number
          updated_at?: string
          week_start?: string
        }
        Relationships: [
          {
            foreignKeyName: "video_edit_plans_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "accounts"
            referencedColumns: ["id"]
          },
        ]
      }
      video_shoot_schedules: {
        Row: {
          account_id: string
          created_at: string
          created_by: string | null
          data: string
          horario: string | null
          horario_fim: string | null
          horario_inicio: string | null
          id: string
          items: Json
          observacoes: string | null
          updated_at: string
        }
        Insert: {
          account_id: string
          created_at?: string
          created_by?: string | null
          data: string
          horario?: string | null
          horario_fim?: string | null
          horario_inicio?: string | null
          id?: string
          items?: Json
          observacoes?: string | null
          updated_at?: string
        }
        Update: {
          account_id?: string
          created_at?: string
          created_by?: string | null
          data?: string
          horario?: string | null
          horario_fim?: string | null
          horario_inicio?: string | null
          id?: string
          items?: Json
          observacoes?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "video_shoot_schedules_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "accounts"
            referencedColumns: ["id"]
          },
        ]
      }
      wa_tracking_clicks: {
        Row: {
          account_id: string
          code: string
          consumed_at: string | null
          consumed_by_lead_id: string | null
          created_at: string
          fbclid: string | null
          gclid: string | null
          id: string
          ip: string | null
          link_id: string | null
          referrer: string | null
          user_agent: string | null
          utm_campaign: string | null
          utm_content: string | null
          utm_medium: string | null
          utm_source: string | null
          utm_term: string | null
        }
        Insert: {
          account_id: string
          code: string
          consumed_at?: string | null
          consumed_by_lead_id?: string | null
          created_at?: string
          fbclid?: string | null
          gclid?: string | null
          id?: string
          ip?: string | null
          link_id?: string | null
          referrer?: string | null
          user_agent?: string | null
          utm_campaign?: string | null
          utm_content?: string | null
          utm_medium?: string | null
          utm_source?: string | null
          utm_term?: string | null
        }
        Update: {
          account_id?: string
          code?: string
          consumed_at?: string | null
          consumed_by_lead_id?: string | null
          created_at?: string
          fbclid?: string | null
          gclid?: string | null
          id?: string
          ip?: string | null
          link_id?: string | null
          referrer?: string | null
          user_agent?: string | null
          utm_campaign?: string | null
          utm_content?: string | null
          utm_medium?: string | null
          utm_source?: string | null
          utm_term?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "wa_tracking_clicks_link_id_fkey"
            columns: ["link_id"]
            isOneToOne: false
            referencedRelation: "wa_tracking_links"
            referencedColumns: ["id"]
          },
        ]
      }
      wa_tracking_links: {
        Row: {
          account_id: string
          created_at: string
          created_by: string | null
          default_message: string | null
          description: string | null
          destination_phone: string
          id: string
          is_active: boolean
          slug: string
          updated_at: string
        }
        Insert: {
          account_id: string
          created_at?: string
          created_by?: string | null
          default_message?: string | null
          description?: string | null
          destination_phone: string
          id?: string
          is_active?: boolean
          slug: string
          updated_at?: string
        }
        Update: {
          account_id?: string
          created_at?: string
          created_by?: string | null
          default_message?: string | null
          description?: string | null
          destination_phone?: string
          id?: string
          is_active?: boolean
          slug?: string
          updated_at?: string
        }
        Relationships: []
      }
      whatsapp_campaign_recipients: {
        Row: {
          campaign_id: string
          city: string | null
          created_at: string | null
          email: string | null
          error_message: string | null
          extra_data: Json | null
          id: string
          lead_id: string | null
          lead_name: string | null
          name: string | null
          phone: string
          sent_at: string | null
          source: string
          status: string
          uf: string | null
        }
        Insert: {
          campaign_id: string
          city?: string | null
          created_at?: string | null
          email?: string | null
          error_message?: string | null
          extra_data?: Json | null
          id?: string
          lead_id?: string | null
          lead_name?: string | null
          name?: string | null
          phone: string
          sent_at?: string | null
          source?: string
          status?: string
          uf?: string | null
        }
        Update: {
          campaign_id?: string
          city?: string | null
          created_at?: string | null
          email?: string | null
          error_message?: string | null
          extra_data?: Json | null
          id?: string
          lead_id?: string | null
          lead_name?: string | null
          name?: string | null
          phone?: string
          sent_at?: string | null
          source?: string
          status?: string
          uf?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "whatsapp_campaign_recipients_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "whatsapp_campaigns"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "whatsapp_campaign_recipients_lead_id_fkey"
            columns: ["lead_id"]
            isOneToOne: false
            referencedRelation: "leads"
            referencedColumns: ["id"]
          },
        ]
      }
      whatsapp_campaigns: {
        Row: {
          account_id: string
          created_at: string | null
          created_by: string | null
          daily_count_date: string | null
          daily_limit: number | null
          daily_sent_count: number
          delay_seconds: number
          delay_seconds_max: number | null
          failed_count: number | null
          id: string
          image_url: string | null
          instance_name: string
          mensagem: string
          nome: string
          recipients_source: string
          scheduled_start_at: string | null
          send_window_end: string | null
          send_window_start: string | null
          sent_count: number | null
          status: string
          total_recipients: number | null
          updated_at: string | null
          uploaded_list_name: string | null
        }
        Insert: {
          account_id: string
          created_at?: string | null
          created_by?: string | null
          daily_count_date?: string | null
          daily_limit?: number | null
          daily_sent_count?: number
          delay_seconds?: number
          delay_seconds_max?: number | null
          failed_count?: number | null
          id?: string
          image_url?: string | null
          instance_name: string
          mensagem: string
          nome: string
          recipients_source?: string
          scheduled_start_at?: string | null
          send_window_end?: string | null
          send_window_start?: string | null
          sent_count?: number | null
          status?: string
          total_recipients?: number | null
          updated_at?: string | null
          uploaded_list_name?: string | null
        }
        Update: {
          account_id?: string
          created_at?: string | null
          created_by?: string | null
          daily_count_date?: string | null
          daily_limit?: number | null
          daily_sent_count?: number
          delay_seconds?: number
          delay_seconds_max?: number | null
          failed_count?: number | null
          id?: string
          image_url?: string | null
          instance_name?: string
          mensagem?: string
          nome?: string
          recipients_source?: string
          scheduled_start_at?: string | null
          send_window_end?: string | null
          send_window_start?: string | null
          sent_count?: number | null
          status?: string
          total_recipients?: number | null
          updated_at?: string | null
          uploaded_list_name?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "whatsapp_campaigns_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "accounts"
            referencedColumns: ["id"]
          },
        ]
      }
      whatsapp_instance_groups: {
        Row: {
          group_jid: string
          group_name: string | null
          instance_name: string
          updated_at: string
        }
        Insert: {
          group_jid: string
          group_name?: string | null
          instance_name: string
          updated_at?: string
        }
        Update: {
          group_jid?: string
          group_name?: string | null
          instance_name?: string
          updated_at?: string
        }
        Relationships: []
      }
      whatsapp_instances: {
        Row: {
          account_id: string | null
          connected_phone: string | null
          created_at: string
          evolution_api_base_url: string | null
          evolution_api_token: string | null
          id: string
          instance_id: string | null
          instance_name: string | null
          is_agent_instance: boolean
          last_webhook_at: string | null
          openai_model: string
          organization_id: string | null
          profile_picture_url: string | null
          qr_code_data: string | null
          status: string
          updated_at: string
        }
        Insert: {
          account_id?: string | null
          connected_phone?: string | null
          created_at?: string
          evolution_api_base_url?: string | null
          evolution_api_token?: string | null
          id?: string
          instance_id?: string | null
          instance_name?: string | null
          is_agent_instance?: boolean
          last_webhook_at?: string | null
          openai_model?: string
          organization_id?: string | null
          profile_picture_url?: string | null
          qr_code_data?: string | null
          status?: string
          updated_at?: string
        }
        Update: {
          account_id?: string | null
          connected_phone?: string | null
          created_at?: string
          evolution_api_base_url?: string | null
          evolution_api_token?: string | null
          id?: string
          instance_id?: string | null
          instance_name?: string | null
          is_agent_instance?: boolean
          last_webhook_at?: string | null
          openai_model?: string
          organization_id?: string | null
          profile_picture_url?: string | null
          qr_code_data?: string | null
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "whatsapp_instances_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "accounts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "whatsapp_instances_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      whatsapp_send_queue: {
        Row: {
          attempts: number
          created_at: string
          error: string | null
          event_type: string
          id: string
          instance_name: string
          message: string
          phone: string
          recipient_user_id: string | null
          scheduled_at: string
          sent_at: string | null
          status: string
          task_id: string | null
        }
        Insert: {
          attempts?: number
          created_at?: string
          error?: string | null
          event_type: string
          id?: string
          instance_name: string
          message: string
          phone: string
          recipient_user_id?: string | null
          scheduled_at?: string
          sent_at?: string | null
          status?: string
          task_id?: string | null
        }
        Update: {
          attempts?: number
          created_at?: string
          error?: string | null
          event_type?: string
          id?: string
          instance_name?: string
          message?: string
          phone?: string
          recipient_user_id?: string | null
          scheduled_at?: string
          sent_at?: string | null
          status?: string
          task_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "whatsapp_send_queue_task_id_fkey"
            columns: ["task_id"]
            isOneToOne: false
            referencedRelation: "agency_tasks"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      _norm_name: { Args: { t: string }; Returns: string }
      add_checklist_item_to_series: {
        Args: { p_label: string; p_series_id: string }
        Returns: number
      }
      ap_actor_name: { Args: never; Returns: string }
      ap_can_edit: { Args: { _account_id: string }; Returns: boolean }
      ap_can_view: { Args: { _account_id: string }; Returns: boolean }
      can_delete_playbooks: { Args: { _user_id: string }; Returns: boolean }
      can_manage_campaigns: { Args: { _account_id: string }; Returns: boolean }
      can_manage_playbooks: { Args: { _user_id: string }; Returns: boolean }
      can_manage_whatsapp_instance: {
        Args: { _account_id: string }
        Returns: boolean
      }
      can_use_team_chat: { Args: never; Returns: boolean }
      create_account_and_assign_series: {
        Args: { p_new_name: string; p_series_id: string }
        Returns: string
      }
      create_account_quick: { Args: { p_name: string }; Returns: string }
      create_default_content_options: {
        Args: { p_account_id: string }
        Returns: undefined
      }
      create_default_pipeline_stages: {
        Args: { p_account_id: string }
        Returns: undefined
      }
      current_agency_staff_id: { Args: never; Returns: string }
      current_agency_staff_role: { Args: never; Returns: string }
      current_profile_account_id: { Args: never; Returns: string }
      current_profile_role: { Args: never; Returns: string }
      delete_email: {
        Args: { message_id: number; queue_name: string }
        Returns: boolean
      }
      dispatch_task_whatsapp_notification: {
        Args: {
          p_actor_name?: string
          p_event?: string
          p_excerpt?: string
          p_task_id: string
        }
        Returns: undefined
      }
      email_queue_dispatch: { Args: never; Returns: undefined }
      enqueue_email: {
        Args: { payload: Json; queue_name: string }
        Returns: number
      }
      generate_series_occurrences: {
        Args: { p_horizon_days?: number; p_series_id: string }
        Returns: number
      }
      get_lead_interaction_counts: {
        Args: { p_account_id: string }
        Returns: {
          lead_id: string
          total: number
        }[]
      }
      get_or_create_direct_chat: {
        Args: { _other_user_id: string }
        Returns: string
      }
      get_staff_permissions: {
        Args: { p_account_id: string }
        Returns: {
          can_calendar: boolean
          can_campaigns: boolean
          can_create_pipelines: boolean
          can_dashboard: boolean
          can_delete_pipelines: boolean
          can_edit_pipelines: boolean
          can_files: boolean
          can_funnel_config: boolean
          can_kanban: boolean
          can_leads: boolean
          can_move_leads: boolean
          can_team: boolean
          can_transfer_leads_between_pipelines: boolean
          can_view_pipelines: boolean
          can_whatsapp: boolean
          is_agency_staff: boolean
          staff_role: string
        }[]
      }
      get_user_account_id: { Args: never; Returns: string }
      get_user_accounts: { Args: never; Returns: string[] }
      get_user_organization_id: { Args: never; Returns: string }
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      increment_campaign_counters: {
        Args: {
          p_campaign_id: string
          p_failed: number
          p_sent: number
          p_today: string
        }
        Returns: {
          account_id: string
          created_at: string | null
          created_by: string | null
          daily_count_date: string | null
          daily_limit: number | null
          daily_sent_count: number
          delay_seconds: number
          delay_seconds_max: number | null
          failed_count: number | null
          id: string
          image_url: string | null
          instance_name: string
          mensagem: string
          nome: string
          recipients_source: string
          scheduled_start_at: string | null
          send_window_end: string | null
          send_window_start: string | null
          sent_count: number | null
          status: string
          total_recipients: number | null
          updated_at: string | null
          uploaded_list_name: string | null
        }
        SetofOptions: {
          from: "*"
          to: "whatsapp_campaigns"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      is_account_admin: { Args: { _account_id: string }; Returns: boolean }
      is_agency_member: { Args: never; Returns: boolean }
      is_chat_participant: {
        Args: { _conversation_id: string }
        Returns: boolean
      }
      list_chat_members: {
        Args: never
        Returns: {
          email: string
          name: string
          staff_id: string
          user_id: string
        }[]
      }
      move_to_dlq: {
        Args: {
          dlq_name: string
          message_id: number
          payload: Json
          source_queue: string
        }
        Returns: number
      }
      read_email_batch: {
        Args: { batch_size: number; queue_name: string; vt: number }
        Returns: {
          message: Json
          msg_id: number
          read_ct: number
        }[]
      }
      set_series_account: {
        Args: { p_account_id: string; p_series_id: string }
        Returns: number
      }
      set_task_account: {
        Args: { p_account_id: string; p_task_id: string }
        Returns: undefined
      }
      user_belongs_to_account: {
        Args: { _account_id: string }
        Returns: boolean
      }
      user_has_staff_access: { Args: { _account_id: string }; Returns: boolean }
    }
    Enums: {
      account_role: "owner" | "admin" | "member"
      app_role: "admin" | "user"
      client_approval_status: "pendente" | "aprovado" | "reprovado"
      commercial_activity_kind:
        | "indicacao_recebida"
        | "reuniao_agendada"
        | "reuniao_realizada"
        | "follow_up"
        | "social_selling"
        | "contrato_fechado_indicacao"
        | "reuniao_lead_anuncio"
        | "reuniao_lead_organico"
        | "reuniao_lead_indicacao"
        | "reuniao_lead_social_selling"
      cs_churn_reason:
        | "financeiro"
        | "inadimplencia"
        | "fim_contrato"
        | "internalizou"
        | "sem_resultado"
        | "expectativa"
        | "troca_socios"
        | "empresa_fechou"
        | "pausa_temporaria"
        | "outro"
      playbook_document_type:
        | "playbook"
        | "procedimento"
        | "checklist"
        | "treinamento"
        | "modelo"
        | "referencia"
      post_status:
        | "em_briefing"
        | "roteiro"
        | "em_producao"
        | "aguardando_aprovacao"
        | "pendente"
        | "aprovado"
        | "reprovado"
        | "agendado"
        | "publicado"
        | "ajuste_necessario"
        | "ajuste_realizado"
        | "aprovado_para_publicar"
        | "gravar_video"
        | "editar_video"
        | "criar_arte"
        | "falta_legenda"
      task_area:
        | "trafego_pago"
        | "social_media"
        | "video_maker"
        | "designer"
        | "site"
        | "onboarding"
        | "comercial"
        | "administrativo"
        | "sdr"
        | "design"
        | "outro"
        | "cs_social_selling"
      task_priority: "baixa" | "media" | "alta" | "urgente"
      task_recurrence:
        | "unica"
        | "diaria"
        | "semanal"
        | "quinzenal"
        | "mensal"
        | "trimestral"
      task_status:
        | "a_fazer"
        | "em_andamento"
        | "aguardando_cliente"
        | "em_revisao"
        | "concluido"
        | "atrasado"
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {
      account_role: ["owner", "admin", "member"],
      app_role: ["admin", "user"],
      client_approval_status: ["pendente", "aprovado", "reprovado"],
      commercial_activity_kind: [
        "indicacao_recebida",
        "reuniao_agendada",
        "reuniao_realizada",
        "follow_up",
        "social_selling",
        "contrato_fechado_indicacao",
        "reuniao_lead_anuncio",
        "reuniao_lead_organico",
        "reuniao_lead_indicacao",
        "reuniao_lead_social_selling",
      ],
      cs_churn_reason: [
        "financeiro",
        "inadimplencia",
        "fim_contrato",
        "internalizou",
        "sem_resultado",
        "expectativa",
        "troca_socios",
        "empresa_fechou",
        "pausa_temporaria",
        "outro",
      ],
      playbook_document_type: [
        "playbook",
        "procedimento",
        "checklist",
        "treinamento",
        "modelo",
        "referencia",
      ],
      post_status: [
        "em_briefing",
        "roteiro",
        "em_producao",
        "aguardando_aprovacao",
        "pendente",
        "aprovado",
        "reprovado",
        "agendado",
        "publicado",
        "ajuste_necessario",
        "ajuste_realizado",
        "aprovado_para_publicar",
        "gravar_video",
        "editar_video",
        "criar_arte",
        "falta_legenda",
      ],
      task_area: [
        "trafego_pago",
        "social_media",
        "video_maker",
        "designer",
        "site",
        "onboarding",
        "comercial",
        "administrativo",
        "sdr",
        "design",
        "outro",
        "cs_social_selling",
      ],
      task_priority: ["baixa", "media", "alta", "urgente"],
      task_recurrence: [
        "unica",
        "diaria",
        "semanal",
        "quinzenal",
        "mensal",
        "trimestral",
      ],
      task_status: [
        "a_fazer",
        "em_andamento",
        "aguardando_cliente",
        "em_revisao",
        "concluido",
        "atrasado",
      ],
    },
  },
} as const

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
    PostgrestVersion: "14.17"
  }
  public: {
    Tables: {
      ai_import_jobs: {
        Row: {
          created_at: string
          error_message: string | null
          id: string
          pages: number
          plan: string
          products_created: number
          products_found: number
          status: string
          store_id: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          error_message?: string | null
          id?: string
          pages?: number
          plan?: string
          products_created?: number
          products_found?: number
          status?: string
          store_id: string
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          error_message?: string | null
          id?: string
          pages?: number
          plan?: string
          products_created?: number
          products_found?: number
          status?: string
          store_id?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "ai_import_jobs_store_id_fkey"
            columns: ["store_id"]
            isOneToOne: false
            referencedRelation: "stores"
            referencedColumns: ["id"]
          },
        ]
      }
      ai_page_usage: {
        Row: {
          created_at: string
          id: string
          job_id: string | null
          period: string
          status: string
          store_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          job_id?: string | null
          period: string
          status?: string
          store_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          job_id?: string | null
          period?: string
          status?: string
          store_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "ai_page_usage_job_id_fkey"
            columns: ["job_id"]
            isOneToOne: false
            referencedRelation: "ai_import_jobs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ai_page_usage_store_id_fkey"
            columns: ["store_id"]
            isOneToOne: false
            referencedRelation: "stores"
            referencedColumns: ["id"]
          },
        ]
      }
      app_settings: {
        Row: {
          created_at: string
          key: string
          updated_at: string
          value: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          key: string
          updated_at?: string
          value: string
        }
        Update: {
          created_at?: string
          key?: string
          updated_at?: string
          value?: string
        }
        Relationships: []
      }
      audit_logs: {
        Row: {
          action: string
          created_at: string
          id: string
          metadata: NonNullable<Json>
          reference: string | null
          resource_id: string | null
          resource_type: string | null
          store_id: string | null
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          action: string
          created_at?: string
          id?: string
          metadata?: NonNullable<Json>
          reference?: string | null
          resource_id?: string | null
          resource_type?: string | null
          store_id?: string | null
          user_id?: string | null
        }
        Update: {
          action?: string
          created_at?: string
          id?: string
          metadata?: NonNullable<Json>
          reference?: string | null
          resource_id?: string | null
          resource_type?: string | null
          store_id?: string | null
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "audit_logs_store_id_fkey"
            columns: ["store_id"]
            isOneToOne: false
            referencedRelation: "stores"
            referencedColumns: ["id"]
          },
        ]
      }
      campaign_sends: {
        Row: {
          audience: string
          campaign_type: string
          created_at: string
          created_by: string | null
          id: string
          message: string
          product_id: string | null
          recipient_name: string | null
          recipient_ref: string | null
          recipient_whatsapp: string
          store_id: string | null
        }
        ComputedFields: never
        Insert: {
          audience?: string
          campaign_type?: string
          created_at?: string
          created_by?: string | null
          id?: string
          message: string
          product_id?: string | null
          recipient_name?: string | null
          recipient_ref?: string | null
          recipient_whatsapp: string
          store_id?: string | null
        }
        Update: {
          audience?: string
          campaign_type?: string
          created_at?: string
          created_by?: string | null
          id?: string
          message?: string
          product_id?: string | null
          recipient_name?: string | null
          recipient_ref?: string | null
          recipient_whatsapp?: string
          store_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "campaign_sends_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "campaign_sends_store_id_fkey"
            columns: ["store_id"]
            isOneToOne: false
            referencedRelation: "stores"
            referencedColumns: ["id"]
          },
        ]
      }
      categories: {
        Row: {
          created_at: string
          id: string
          image_url: string | null
          is_active: boolean
          module: string
          name: string
          position: number
          store_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          image_url?: string | null
          is_active?: boolean
          module?: string
          name: string
          position?: number
          store_id: string
        }
        Update: {
          created_at?: string
          id?: string
          image_url?: string | null
          is_active?: boolean
          module?: string
          name?: string
          position?: number
          store_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "categories_store_id_fkey"
            columns: ["store_id"]
            isOneToOne: false
            referencedRelation: "stores"
            referencedColumns: ["id"]
          },
        ]
      }
      clothing_store_settings: {
        Row: {
          custom_collections: string[]
          custom_colors: string[]
          custom_sizes: string[]
          sell_accessories: boolean
          sell_clothing: boolean
          sell_shoes: boolean
          store_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          custom_collections?: string[]
          custom_colors?: string[]
          custom_sizes?: string[]
          sell_accessories?: boolean
          sell_clothing?: boolean
          sell_shoes?: boolean
          store_id: string
          updated_at?: string
        }
        Update: {
          custom_collections?: string[]
          custom_colors?: string[]
          custom_sizes?: string[]
          sell_accessories?: boolean
          sell_clothing?: boolean
          sell_shoes?: boolean
          store_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "clothing_store_settings_store_id_fkey"
            columns: ["store_id"]
            isOneToOne: true
            referencedRelation: "stores"
            referencedColumns: ["id"]
          },
        ]
      }
      customer_payment_allocation_entry_balances: {
        Row: {
          allocation_entry_id: string
          customer_id: string
          original_amount: number
          reversed_amount: number
          store_id: string
        }
        ComputedFields: never
        Insert: {
          allocation_entry_id: string
          customer_id: string
          original_amount: number
          reversed_amount?: number
          store_id: string
        }
        Update: {
          allocation_entry_id?: string
          customer_id?: string
          original_amount?: number
          reversed_amount?: number
          store_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "customer_payment_allocation_entry_fk"
            columns: ["store_id", "customer_id", "allocation_entry_id"]
            isOneToOne: false
            referencedRelation: "customer_payment_allocations"
            referencedColumns: ["store_id", "customer_id", "id"]
          },
        ]
      }
      customer_payment_allocation_receipt_balances: {
        Row: {
          customer_id: string
          net_allocated_amount: number
          payment_entry_id: string
          receipt_amount: number
          reversed_amount: number
          store_id: string
        }
        ComputedFields: never
        Insert: {
          customer_id: string
          net_allocated_amount?: number
          payment_entry_id: string
          receipt_amount: number
          reversed_amount?: number
          store_id: string
        }
        Update: {
          customer_id?: string
          net_allocated_amount?: number
          payment_entry_id?: string
          receipt_amount?: number
          reversed_amount?: number
          store_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "customer_payment_allocation_receipt_fk"
            columns: ["store_id", "customer_id", "payment_entry_id"]
            isOneToOne: false
            referencedRelation: "customer_payment_entries"
            referencedColumns: ["store_id", "customer_id", "id"]
          },
        ]
      }
      customer_payment_allocations: {
        Row: {
          amount: number
          created_at: string
          created_by: string
          customer_id: string
          entry_type: string
          financial_obligation_id: string
          id: string
          payment_entry_id: string
          reverses_allocation_id: string | null
          store_id: string
        }
        ComputedFields: never
        Insert: {
          amount: number
          created_at?: string
          created_by: string
          customer_id: string
          entry_type: string
          financial_obligation_id: string
          id?: string
          payment_entry_id: string
          reverses_allocation_id?: string | null
          store_id: string
        }
        Update: {
          amount?: number
          created_at?: string
          created_by?: string
          customer_id?: string
          entry_type?: string
          financial_obligation_id?: string
          id?: string
          payment_entry_id?: string
          reverses_allocation_id?: string | null
          store_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "customer_payment_allocations_obligation_customer_fk"
            columns: ["store_id", "customer_id", "financial_obligation_id"]
            isOneToOne: false
            referencedRelation: "financial_obligations"
            referencedColumns: ["store_id", "customer_id", "id"]
          },
          {
            foreignKeyName: "customer_payment_allocations_payment_customer_fk"
            columns: ["store_id", "customer_id", "payment_entry_id"]
            isOneToOne: false
            referencedRelation: "customer_payment_entries"
            referencedColumns: ["store_id", "customer_id", "id"]
          },
          {
            foreignKeyName: "customer_payment_allocations_reversal_target_fk"
            columns: ["store_id", "customer_id", "reverses_allocation_id"]
            isOneToOne: false
            referencedRelation: "customer_payment_allocations"
            referencedColumns: ["store_id", "customer_id", "id"]
          },
          {
            foreignKeyName: "customer_payment_allocations_store_fk"
            columns: ["store_id"]
            isOneToOne: false
            referencedRelation: "stores"
            referencedColumns: ["id"]
          },
        ]
      }
      customer_payment_entries: {
        Row: {
          amount: number
          customer_id: string
          effective_at: string
          entry_type: string
          id: string
          idempotency_key: string | null
          payment_method: string
          recorded_at: string
          recorded_by: string
          reference: string | null
          reverses_entry_id: string | null
          store_id: string
        }
        ComputedFields: never
        Insert: {
          amount: number
          customer_id: string
          effective_at: string
          entry_type: string
          id?: string
          idempotency_key?: string | null
          payment_method: string
          recorded_at?: string
          recorded_by: string
          reference?: string | null
          reverses_entry_id?: string | null
          store_id: string
        }
        Update: {
          amount?: number
          customer_id?: string
          effective_at?: string
          entry_type?: string
          id?: string
          idempotency_key?: string | null
          payment_method?: string
          recorded_at?: string
          recorded_by?: string
          reference?: string | null
          reverses_entry_id?: string | null
          store_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "customer_payment_entries_customer_store_fk"
            columns: ["store_id", "customer_id"]
            isOneToOne: false
            referencedRelation: "customers"
            referencedColumns: ["store_id", "id"]
          },
          {
            foreignKeyName: "customer_payment_entries_reversal_target_fk"
            columns: ["store_id", "customer_id", "reverses_entry_id"]
            isOneToOne: false
            referencedRelation: "customer_payment_entries"
            referencedColumns: ["store_id", "customer_id", "id"]
          },
          {
            foreignKeyName: "customer_payment_entries_store_fk"
            columns: ["store_id"]
            isOneToOne: false
            referencedRelation: "stores"
            referencedColumns: ["id"]
          },
        ]
      }
      customer_payment_reversal_balances: {
        Row: {
          customer_id: string
          original_amount: number
          receipt_entry_id: string
          reversed_amount: number
          store_id: string
        }
        ComputedFields: never
        Insert: {
          customer_id: string
          original_amount: number
          receipt_entry_id: string
          reversed_amount?: number
          store_id: string
        }
        Update: {
          customer_id?: string
          original_amount?: number
          receipt_entry_id?: string
          reversed_amount?: number
          store_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "customer_payment_reversal_balances_receipt_fk"
            columns: ["store_id", "customer_id", "receipt_entry_id"]
            isOneToOne: false
            referencedRelation: "customer_payment_entries"
            referencedColumns: ["store_id", "customer_id", "id"]
          },
        ]
      }
      customers: {
        Row: {
          auth_user_id: string | null
          created_at: string
          email: string | null
          id: string
          last_order_at: string | null
          marketing_opt_in: boolean
          marketing_opt_in_at: string | null
          name: string
          notes: string | null
          orders_count: number
          privacy_accepted_at: string | null
          store_id: string
          terms_accepted_at: string | null
          total_spent: number
          updated_at: string
          whatsapp: string
        }
        ComputedFields: never
        Insert: {
          auth_user_id?: string | null
          created_at?: string
          email?: string | null
          id?: string
          last_order_at?: string | null
          marketing_opt_in?: boolean
          marketing_opt_in_at?: string | null
          name?: string
          notes?: string | null
          orders_count?: number
          privacy_accepted_at?: string | null
          store_id: string
          terms_accepted_at?: string | null
          total_spent?: number
          updated_at?: string
          whatsapp?: string
        }
        Update: {
          auth_user_id?: string | null
          created_at?: string
          email?: string | null
          id?: string
          last_order_at?: string | null
          marketing_opt_in?: boolean
          marketing_opt_in_at?: string | null
          name?: string
          notes?: string | null
          orders_count?: number
          privacy_accepted_at?: string | null
          store_id?: string
          terms_accepted_at?: string | null
          total_spent?: number
          updated_at?: string
          whatsapp?: string
        }
        Relationships: [
          {
            foreignKeyName: "customers_store_id_fkey"
            columns: ["store_id"]
            isOneToOne: false
            referencedRelation: "stores"
            referencedColumns: ["id"]
          },
        ]
      }
      digital_product_categories: {
        Row: {
          created_at: string
          id: string
          is_active: boolean
          name: string
          slug: string
          sort_order: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          is_active?: boolean
          name: string
          slug: string
          sort_order?: number
          updated_at?: string
        }
        Update: {
          created_at?: string
          id?: string
          is_active?: boolean
          name?: string
          slug?: string
          sort_order?: number
          updated_at?: string
        }
        Relationships: []
      }
      digital_products: {
        Row: {
          background_color: string
          banner_image_path: string | null
          banner_subtitle: string | null
          banner_title: string | null
          benefits: string[]
          card_clickable: boolean
          category_id: string | null
          category_ids: string[]
          click_count: number
          contract_cta_label: string
          contract_url: string | null
          created_at: string
          created_by: string | null
          cta_label: string
          custom_type_label: string | null
          demo_cta_label: string
          demo_url: string | null
          description: string
          faqs: NonNullable<Json>
          features: string[]
          gallery_image_paths: string[]
          id: string
          is_active: boolean
          is_featured: boolean
          logo_image_path: string | null
          main_image_path: string | null
          name: string
          open_new_tab: boolean
          plans: NonNullable<Json>
          primary_color: string
          product_type: string
          secondary_color: string
          seo_description: string | null
          seo_title: string | null
          share_image_path: string | null
          short_description: string
          slug: string
          sort_order: number
          support_cta_label: string
          support_url: string | null
          updated_at: string
          updated_by: string | null
          url: string
          video_url: string | null
          view_count: number
        }
        ComputedFields: never
        Insert: {
          background_color?: string
          banner_image_path?: string | null
          banner_subtitle?: string | null
          banner_title?: string | null
          benefits?: string[]
          card_clickable?: boolean
          category_id?: string | null
          category_ids?: string[]
          click_count?: number
          contract_cta_label?: string
          contract_url?: string | null
          created_at?: string
          created_by?: string | null
          cta_label?: string
          custom_type_label?: string | null
          demo_cta_label?: string
          demo_url?: string | null
          description?: string
          faqs?: NonNullable<Json>
          features?: string[]
          gallery_image_paths?: string[]
          id?: string
          is_active?: boolean
          is_featured?: boolean
          logo_image_path?: string | null
          main_image_path?: string | null
          name: string
          open_new_tab?: boolean
          plans?: NonNullable<Json>
          primary_color?: string
          product_type?: string
          secondary_color?: string
          seo_description?: string | null
          seo_title?: string | null
          share_image_path?: string | null
          short_description?: string
          slug: string
          sort_order?: number
          support_cta_label?: string
          support_url?: string | null
          updated_at?: string
          updated_by?: string | null
          url: string
          video_url?: string | null
          view_count?: number
        }
        Update: {
          background_color?: string
          banner_image_path?: string | null
          banner_subtitle?: string | null
          banner_title?: string | null
          benefits?: string[]
          card_clickable?: boolean
          category_id?: string | null
          category_ids?: string[]
          click_count?: number
          contract_cta_label?: string
          contract_url?: string | null
          created_at?: string
          created_by?: string | null
          cta_label?: string
          custom_type_label?: string | null
          demo_cta_label?: string
          demo_url?: string | null
          description?: string
          faqs?: NonNullable<Json>
          features?: string[]
          gallery_image_paths?: string[]
          id?: string
          is_active?: boolean
          is_featured?: boolean
          logo_image_path?: string | null
          main_image_path?: string | null
          name?: string
          open_new_tab?: boolean
          plans?: NonNullable<Json>
          primary_color?: string
          product_type?: string
          secondary_color?: string
          seo_description?: string | null
          seo_title?: string | null
          share_image_path?: string | null
          short_description?: string
          slug?: string
          sort_order?: number
          support_cta_label?: string
          support_url?: string | null
          updated_at?: string
          updated_by?: string | null
          url?: string
          video_url?: string | null
          view_count?: number
        }
        Relationships: [
          {
            foreignKeyName: "digital_products_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "digital_product_categories"
            referencedColumns: ["id"]
          },
        ]
      }
      encomendas: {
        Row: {
          created_at: string
          customer_id: string | null
          customer_name: string
          customer_note: string | null
          customer_whatsapp: string
          discount: number
          id: string
          lead_time: string | null
          number: number
          owner_note: string | null
          product_id: string
          quantity: number
          regular_unit_price: number
          status: string
          store_id: string
          total: number
          unit_price: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          customer_id?: string | null
          customer_name?: string
          customer_note?: string | null
          customer_whatsapp?: string
          discount?: number
          id?: string
          lead_time?: string | null
          number?: number
          owner_note?: string | null
          product_id: string
          quantity: number
          regular_unit_price: number
          status?: string
          store_id: string
          total: number
          unit_price: number
          updated_at?: string
        }
        Update: {
          created_at?: string
          customer_id?: string | null
          customer_name?: string
          customer_note?: string | null
          customer_whatsapp?: string
          discount?: number
          id?: string
          lead_time?: string | null
          number?: number
          owner_note?: string | null
          product_id?: string
          quantity?: number
          regular_unit_price?: number
          status?: string
          store_id?: string
          total?: number
          unit_price?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "encomendas_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "customers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "encomendas_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "encomendas_store_id_fkey"
            columns: ["store_id"]
            isOneToOne: false
            referencedRelation: "stores"
            referencedColumns: ["id"]
          },
        ]
      }
      financial_obligation_allocation_balances: {
        Row: {
          customer_id: string
          financial_obligation_id: string
          net_allocated_amount: number
          obligation_amount: number
          store_id: string
        }
        ComputedFields: never
        Insert: {
          customer_id: string
          financial_obligation_id: string
          net_allocated_amount?: number
          obligation_amount: number
          store_id: string
        }
        Update: {
          customer_id?: string
          financial_obligation_id?: string
          net_allocated_amount?: number
          obligation_amount?: number
          store_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "financial_obligation_allocation_obligation_fk"
            columns: ["store_id", "customer_id", "financial_obligation_id"]
            isOneToOne: false
            referencedRelation: "financial_obligations"
            referencedColumns: ["store_id", "customer_id", "id"]
          },
        ]
      }
      financial_obligation_order_models: {
        Row: {
          created_at: string
          model: string
          order_id: string
          store_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          model: string
          order_id: string
          store_id: string
        }
        Update: {
          created_at?: string
          model?: string
          order_id?: string
          store_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "financial_obligation_order_models_order_fk"
            columns: ["store_id", "order_id"]
            isOneToOne: true
            referencedRelation: "orders"
            referencedColumns: ["store_id", "id"]
          },
        ]
      }
      financial_obligations: {
        Row: {
          amount: number
          created_at: string
          created_by: string | null
          customer_id: string
          due_date: string
          id: string
          installment_id: string | null
          order_id: string
          store_id: string
        }
        ComputedFields: never
        Insert: {
          amount: number
          created_at?: string
          created_by?: string | null
          customer_id: string
          due_date: string
          id?: string
          installment_id?: string | null
          order_id: string
          store_id: string
        }
        Update: {
          amount?: number
          created_at?: string
          created_by?: string | null
          customer_id?: string
          due_date?: string
          id?: string
          installment_id?: string | null
          order_id?: string
          store_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "financial_obligations_customer_store_fk"
            columns: ["store_id", "customer_id"]
            isOneToOne: false
            referencedRelation: "customers"
            referencedColumns: ["store_id", "id"]
          },
          {
            foreignKeyName: "financial_obligations_installment_order_fk"
            columns: ["store_id", "order_id", "customer_id", "installment_id"]
            isOneToOne: false
            referencedRelation: "installments"
            referencedColumns: ["store_id", "order_id", "customer_id", "id"]
          },
          {
            foreignKeyName: "financial_obligations_order_customer_fk"
            columns: ["store_id", "order_id", "customer_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["store_id", "id", "customer_id"]
          },
          {
            foreignKeyName: "financial_obligations_order_store_fk"
            columns: ["store_id", "order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["store_id", "id"]
          },
          {
            foreignKeyName: "financial_obligations_store_fk"
            columns: ["store_id"]
            isOneToOne: false
            referencedRelation: "stores"
            referencedColumns: ["id"]
          },
        ]
      }
      financial_operation_idempotency: {
        Row: {
          created_at: string
          created_by: string
          idempotency_key: string
          operation_type: string
          request_payload: NonNullable<Json>
          result_payload: NonNullable<Json>
          store_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by: string
          idempotency_key: string
          operation_type: string
          request_payload: NonNullable<Json>
          result_payload: NonNullable<Json>
          store_id: string
        }
        Update: {
          created_at?: string
          created_by?: string
          idempotency_key?: string
          operation_type?: string
          request_payload?: NonNullable<Json>
          result_payload?: NonNullable<Json>
          store_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "financial_operation_idempotency_store_fk"
            columns: ["store_id"]
            isOneToOne: false
            referencedRelation: "stores"
            referencedColumns: ["id"]
          },
        ]
      }
      installments: {
        Row: {
          amount: number
          created_at: string
          customer_id: string | null
          due_date: string
          id: string
          installment_number: number
          order_id: string
          paid_at: string | null
          paid_by: string | null
          payment_method: string | null
          payment_reference: string | null
          public_token: string
          status: string
          store_id: string
          total_installments: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          amount?: number
          created_at?: string
          customer_id?: string | null
          due_date: string
          id?: string
          installment_number: number
          order_id: string
          paid_at?: string | null
          paid_by?: string | null
          payment_method?: string | null
          payment_reference?: string | null
          public_token?: string
          status?: string
          store_id: string
          total_installments: number
          updated_at?: string
        }
        Update: {
          amount?: number
          created_at?: string
          customer_id?: string | null
          due_date?: string
          id?: string
          installment_number?: number
          order_id?: string
          paid_at?: string | null
          paid_by?: string | null
          payment_method?: string | null
          payment_reference?: string | null
          public_token?: string
          status?: string
          store_id?: string
          total_installments?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "installments_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "customers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "installments_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "installments_store_id_fkey"
            columns: ["store_id"]
            isOneToOne: false
            referencedRelation: "stores"
            referencedColumns: ["id"]
          },
        ]
      }
      landing_settings: {
        Row: {
          badge: string | null
          created_at: string
          cta_href: string | null
          cta_label: string | null
          id: string
          image_url: string | null
          singleton: boolean
          subtitle: string | null
          title: string | null
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          badge?: string | null
          created_at?: string
          cta_href?: string | null
          cta_label?: string | null
          id?: string
          image_url?: string | null
          singleton?: boolean
          subtitle?: string | null
          title?: string | null
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          badge?: string | null
          created_at?: string
          cta_href?: string | null
          cta_label?: string | null
          id?: string
          image_url?: string | null
          singleton?: boolean
          subtitle?: string | null
          title?: string | null
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: []
      }
      manual_sales: {
        Row: {
          amount: number
          created_at: string
          created_by: string | null
          customer_name: string | null
          description: string | null
          id: string
          method: string
          note: string | null
          sold_at: string
          store_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          amount: number
          created_at?: string
          created_by?: string | null
          customer_name?: string | null
          description?: string | null
          id?: string
          method?: string
          note?: string | null
          sold_at?: string
          store_id: string
          updated_at?: string
        }
        Update: {
          amount?: number
          created_at?: string
          created_by?: string | null
          customer_name?: string | null
          description?: string | null
          id?: string
          method?: string
          note?: string | null
          sold_at?: string
          store_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "manual_sales_store_id_fkey"
            columns: ["store_id"]
            isOneToOne: false
            referencedRelation: "stores"
            referencedColumns: ["id"]
          },
        ]
      }
      mercadopago_oauth_states: {
        Row: {
          consumed_at: string | null
          created_at: string
          expires_at: string
          id: string
          owner_id: string
          state_hash: string
          store_id: string
        }
        ComputedFields: never
        Insert: {
          consumed_at?: string | null
          created_at?: string
          expires_at: string
          id?: string
          owner_id: string
          state_hash: string
          store_id: string
        }
        Update: {
          consumed_at?: string | null
          created_at?: string
          expires_at?: string
          id?: string
          owner_id?: string
          state_hash?: string
          store_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "mercadopago_oauth_states_store_id_fkey"
            columns: ["store_id"]
            isOneToOne: false
            referencedRelation: "stores"
            referencedColumns: ["id"]
          },
        ]
      }
      mercadopago_pix_payments: {
        Row: {
          amount: number
          created_at: string
          currency: string
          expires_at: string | null
          external_reference: string
          id: string
          paid_at: string | null
          payer_email: string
          period_end: string | null
          period_start: string | null
          plan: string
          provider: string
          provider_payment_id: string
          qr_code: string | null
          qr_code_base64: string | null
          status: string
          status_detail: string | null
          store_id: string
          ticket_url: string | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          amount: number
          created_at?: string
          currency?: string
          expires_at?: string | null
          external_reference: string
          id?: string
          paid_at?: string | null
          payer_email: string
          period_end?: string | null
          period_start?: string | null
          plan: string
          provider?: string
          provider_payment_id: string
          qr_code?: string | null
          qr_code_base64?: string | null
          status?: string
          status_detail?: string | null
          store_id: string
          ticket_url?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          amount?: number
          created_at?: string
          currency?: string
          expires_at?: string | null
          external_reference?: string
          id?: string
          paid_at?: string | null
          payer_email?: string
          period_end?: string | null
          period_start?: string | null
          plan?: string
          provider?: string
          provider_payment_id?: string
          qr_code?: string | null
          qr_code_base64?: string | null
          status?: string
          status_detail?: string | null
          store_id?: string
          ticket_url?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "mercadopago_pix_payments_store_id_fkey"
            columns: ["store_id"]
            isOneToOne: false
            referencedRelation: "stores"
            referencedColumns: ["id"]
          },
        ]
      }
      mercadopago_store_connections: {
        Row: {
          access_token_ciphertext: string | null
          connection_method: string
          created_at: string
          expires_at: string | null
          id: string
          last_error: string | null
          merchant_nickname: string | null
          merchant_user_id: string
          payments_enabled: boolean
          provider: string
          refresh_token_ciphertext: string | null
          scopes: string | null
          setup_complete: boolean
          status: string
          store_id: string
          updated_at: string
          validated_at: string | null
          webhook_secret_ciphertext: string | null
        }
        ComputedFields: never
        Insert: {
          access_token_ciphertext?: string | null
          connection_method?: string
          created_at?: string
          expires_at?: string | null
          id?: string
          last_error?: string | null
          merchant_nickname?: string | null
          merchant_user_id: string
          payments_enabled?: boolean
          provider?: string
          refresh_token_ciphertext?: string | null
          scopes?: string | null
          setup_complete?: boolean
          status?: string
          store_id: string
          updated_at?: string
          validated_at?: string | null
          webhook_secret_ciphertext?: string | null
        }
        Update: {
          access_token_ciphertext?: string | null
          connection_method?: string
          created_at?: string
          expires_at?: string | null
          id?: string
          last_error?: string | null
          merchant_nickname?: string | null
          merchant_user_id?: string
          payments_enabled?: boolean
          provider?: string
          refresh_token_ciphertext?: string | null
          scopes?: string | null
          setup_complete?: boolean
          status?: string
          store_id?: string
          updated_at?: string
          validated_at?: string | null
          webhook_secret_ciphertext?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "mercadopago_store_connections_store_id_fkey"
            columns: ["store_id"]
            isOneToOne: true
            referencedRelation: "stores"
            referencedColumns: ["id"]
          },
        ]
      }
      mercadopago_storefront_checkouts: {
        Row: {
          amount: number
          approved_at: string | null
          checkout_url: string | null
          created_at: string
          currency: string
          external_reference: string
          id: string
          idempotency_key: string
          order_id: string
          preference_id: string | null
          provider: string
          provider_payment_id: string | null
          refunded_at: string | null
          reserved_until: string | null
          status: string
          store_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          amount: number
          approved_at?: string | null
          checkout_url?: string | null
          created_at?: string
          currency?: string
          external_reference: string
          id?: string
          idempotency_key: string
          order_id: string
          preference_id?: string | null
          provider?: string
          provider_payment_id?: string | null
          refunded_at?: string | null
          reserved_until?: string | null
          status?: string
          store_id: string
          updated_at?: string
        }
        Update: {
          amount?: number
          approved_at?: string | null
          checkout_url?: string | null
          created_at?: string
          currency?: string
          external_reference?: string
          id?: string
          idempotency_key?: string
          order_id?: string
          preference_id?: string | null
          provider?: string
          provider_payment_id?: string | null
          refunded_at?: string | null
          reserved_until?: string | null
          status?: string
          store_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "mercadopago_storefront_checkouts_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "mercadopago_storefront_checkouts_store_id_fkey"
            columns: ["store_id"]
            isOneToOne: false
            referencedRelation: "stores"
            referencedColumns: ["id"]
          },
        ]
      }
      mercadopago_storefront_events: {
        Row: {
          checkout_id: string | null
          error_message: string | null
          event_id: string
          event_type: string
          id: string
          payload_hash: string
          processed_at: string | null
          received_at: string
          resource_id: string
          status: string
        }
        ComputedFields: never
        Insert: {
          checkout_id?: string | null
          error_message?: string | null
          event_id: string
          event_type: string
          id?: string
          payload_hash: string
          processed_at?: string | null
          received_at?: string
          resource_id: string
          status?: string
        }
        Update: {
          checkout_id?: string | null
          error_message?: string | null
          event_id?: string
          event_type?: string
          id?: string
          payload_hash?: string
          processed_at?: string | null
          received_at?: string
          resource_id?: string
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "mercadopago_storefront_events_checkout_id_fkey"
            columns: ["checkout_id"]
            isOneToOne: false
            referencedRelation: "mercadopago_storefront_checkouts"
            referencedColumns: ["id"]
          },
        ]
      }
      order_items: {
        Row: {
          id: string
          order_id: string
          product_id: string | null
          product_name: string
          quantity: number
          subtotal: number
          unit_price: number
          variant_label: string | null
        }
        ComputedFields: never
        Insert: {
          id?: string
          order_id: string
          product_id?: string | null
          product_name: string
          quantity?: number
          subtotal?: number
          unit_price?: number
          variant_label?: string | null
        }
        Update: {
          id?: string
          order_id?: string
          product_id?: string | null
          product_name?: string
          quantity?: number
          subtotal?: number
          unit_price?: number
          variant_label?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "order_items_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "order_items_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
        ]
      }
      orders: {
        Row: {
          created_at: string
          customer_email: string | null
          customer_id: string | null
          customer_name: string
          customer_user_id: string | null
          customer_whatsapp: string
          delivery_address: string | null
          delivery_cep: string | null
          delivery_city: string | null
          delivery_complement: string | null
          delivery_distance_km: number | null
          delivery_fee: number
          delivery_neighborhood: string | null
          delivery_number: string | null
          delivery_state: string | null
          fulfillment_type: string | null
          id: string
          installments_count: number
          note: string | null
          number: number
          payment_confirmed_at: string | null
          payment_declared: boolean
          payment_method: string
          payment_provider: string | null
          payment_reference: string | null
          payment_reserved_until: string | null
          payment_status: string
          receipt_path: string | null
          status: string
          store_id: string
          total: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          customer_email?: string | null
          customer_id?: string | null
          customer_name?: string
          customer_user_id?: string | null
          customer_whatsapp?: string
          delivery_address?: string | null
          delivery_cep?: string | null
          delivery_city?: string | null
          delivery_complement?: string | null
          delivery_distance_km?: number | null
          delivery_fee?: number
          delivery_neighborhood?: string | null
          delivery_number?: string | null
          delivery_state?: string | null
          fulfillment_type?: string | null
          id?: string
          installments_count?: number
          note?: string | null
          number?: number
          payment_confirmed_at?: string | null
          payment_declared?: boolean
          payment_method?: string
          payment_provider?: string | null
          payment_reference?: string | null
          payment_reserved_until?: string | null
          payment_status?: string
          receipt_path?: string | null
          status?: string
          store_id: string
          total?: number
          updated_at?: string
        }
        Update: {
          created_at?: string
          customer_email?: string | null
          customer_id?: string | null
          customer_name?: string
          customer_user_id?: string | null
          customer_whatsapp?: string
          delivery_address?: string | null
          delivery_cep?: string | null
          delivery_city?: string | null
          delivery_complement?: string | null
          delivery_distance_km?: number | null
          delivery_fee?: number
          delivery_neighborhood?: string | null
          delivery_number?: string | null
          delivery_state?: string | null
          fulfillment_type?: string | null
          id?: string
          installments_count?: number
          note?: string | null
          number?: number
          payment_confirmed_at?: string | null
          payment_declared?: boolean
          payment_method?: string
          payment_provider?: string | null
          payment_reference?: string | null
          payment_reserved_until?: string | null
          payment_status?: string
          receipt_path?: string | null
          status?: string
          store_id?: string
          total?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "orders_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "customers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "orders_store_id_fkey"
            columns: ["store_id"]
            isOneToOne: false
            referencedRelation: "stores"
            referencedColumns: ["id"]
          },
        ]
      }
      owner_feedback: {
        Row: {
          admin_note: string
          category: string
          created_at: string
          id: string
          message: string
          owner_id: string
          status: string
          store_id: string
          subject: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          admin_note?: string
          category: string
          created_at?: string
          id?: string
          message: string
          owner_id: string
          status?: string
          store_id: string
          subject: string
          updated_at?: string
        }
        Update: {
          admin_note?: string
          category?: string
          created_at?: string
          id?: string
          message?: string
          owner_id?: string
          status?: string
          store_id?: string
          subject?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "owner_feedback_store_id_fkey"
            columns: ["store_id"]
            isOneToOne: false
            referencedRelation: "stores"
            referencedColumns: ["id"]
          },
        ]
      }
      payment_reminders: {
        Row: {
          channel: string
          created_at: string
          created_by: string | null
          customer_id: string | null
          id: string
          installment_id: string
          link: string | null
          message: string | null
          store_id: string
        }
        ComputedFields: never
        Insert: {
          channel?: string
          created_at?: string
          created_by?: string | null
          customer_id?: string | null
          id?: string
          installment_id: string
          link?: string | null
          message?: string | null
          store_id: string
        }
        Update: {
          channel?: string
          created_at?: string
          created_by?: string | null
          customer_id?: string | null
          id?: string
          installment_id?: string
          link?: string | null
          message?: string | null
          store_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "payment_reminders_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "customers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payment_reminders_installment_id_fkey"
            columns: ["installment_id"]
            isOneToOne: false
            referencedRelation: "installments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payment_reminders_store_id_fkey"
            columns: ["store_id"]
            isOneToOne: false
            referencedRelation: "stores"
            referencedColumns: ["id"]
          },
        ]
      }
      pix_settings: {
        Row: {
          created_at: string
          id: string
          is_active: boolean
          pix_key: string
          pix_key_type: string
          receiver_city: string
          receiver_name: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          is_active?: boolean
          pix_key: string
          pix_key_type?: string
          receiver_city: string
          receiver_name: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          id?: string
          is_active?: boolean
          pix_key?: string
          pix_key_type?: string
          receiver_city?: string
          receiver_name?: string
          updated_at?: string
        }
        Relationships: []
      }
      pizzeria_addons: {
        Row: {
          description: string
          group_key: string
          id: string
          image_credit: string | null
          image_source_url: string | null
          image_url: string | null
          is_active: boolean
          name: string
          price: number
          sort_order: number
          store_id: string
        }
        ComputedFields: never
        Insert: {
          description?: string
          group_key: string
          id?: string
          image_credit?: string | null
          image_source_url?: string | null
          image_url?: string | null
          is_active?: boolean
          name: string
          price?: number
          sort_order?: number
          store_id: string
        }
        Update: {
          description?: string
          group_key?: string
          id?: string
          image_credit?: string | null
          image_source_url?: string | null
          image_url?: string | null
          is_active?: boolean
          name?: string
          price?: number
          sort_order?: number
          store_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "pizzeria_addons_store_id_fkey"
            columns: ["store_id"]
            isOneToOne: false
            referencedRelation: "stores"
            referencedColumns: ["id"]
          },
        ]
      }
      pizzeria_flavor_prices: {
        Row: {
          flavor_id: string
          id: string
          price: number
          size_id: string
          store_id: string
        }
        ComputedFields: never
        Insert: {
          flavor_id: string
          id?: string
          price?: number
          size_id: string
          store_id: string
        }
        Update: {
          flavor_id?: string
          id?: string
          price?: number
          size_id?: string
          store_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "pizzeria_flavor_prices_flavor_id_fkey"
            columns: ["flavor_id"]
            isOneToOne: false
            referencedRelation: "pizzeria_flavors"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pizzeria_flavor_prices_size_id_fkey"
            columns: ["size_id"]
            isOneToOne: false
            referencedRelation: "pizzeria_sizes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pizzeria_flavor_prices_store_id_fkey"
            columns: ["store_id"]
            isOneToOne: false
            referencedRelation: "stores"
            referencedColumns: ["id"]
          },
        ]
      }
      pizzeria_flavors: {
        Row: {
          category: string
          description: string
          id: string
          image_credit: string | null
          image_source_url: string | null
          image_url: string | null
          is_active: boolean
          name: string
          sort_order: number
          store_id: string
        }
        ComputedFields: never
        Insert: {
          category?: string
          description?: string
          id?: string
          image_credit?: string | null
          image_source_url?: string | null
          image_url?: string | null
          is_active?: boolean
          name: string
          sort_order?: number
          store_id: string
        }
        Update: {
          category?: string
          description?: string
          id?: string
          image_credit?: string | null
          image_source_url?: string | null
          image_url?: string | null
          is_active?: boolean
          name?: string
          sort_order?: number
          store_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "pizzeria_flavors_store_id_fkey"
            columns: ["store_id"]
            isOneToOne: false
            referencedRelation: "stores"
            referencedColumns: ["id"]
          },
        ]
      }
      pizzeria_settings: {
        Row: {
          address: string
          allow_half_flavors: boolean
          allow_quarter_flavors: boolean
          delivery_enabled: boolean
          delivery_fee: number
          delivery_origin_cep: string
          delivery_radius_km: number
          display_name: string | null
          order_instructions: string
          require_additional: boolean
          require_border: boolean
          require_drink: boolean
          require_flavors: boolean
          require_sauce: boolean
          require_size: boolean
          store_id: string
          updated_at: string
          whatsapp: string | null
        }
        ComputedFields: never
        Insert: {
          address?: string
          allow_half_flavors?: boolean
          allow_quarter_flavors?: boolean
          delivery_enabled?: boolean
          delivery_fee?: number
          delivery_origin_cep?: string
          delivery_radius_km?: number
          display_name?: string | null
          order_instructions?: string
          require_additional?: boolean
          require_border?: boolean
          require_drink?: boolean
          require_flavors?: boolean
          require_sauce?: boolean
          require_size?: boolean
          store_id: string
          updated_at?: string
          whatsapp?: string | null
        }
        Update: {
          address?: string
          allow_half_flavors?: boolean
          allow_quarter_flavors?: boolean
          delivery_enabled?: boolean
          delivery_fee?: number
          delivery_origin_cep?: string
          delivery_radius_km?: number
          display_name?: string | null
          order_instructions?: string
          require_additional?: boolean
          require_border?: boolean
          require_drink?: boolean
          require_flavors?: boolean
          require_sauce?: boolean
          require_size?: boolean
          store_id?: string
          updated_at?: string
          whatsapp?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "pizzeria_settings_store_id_fkey"
            columns: ["store_id"]
            isOneToOne: true
            referencedRelation: "stores"
            referencedColumns: ["id"]
          },
        ]
      }
      pizzeria_sizes: {
        Row: {
          diameter_cm: number | null
          id: string
          is_active: boolean
          max_flavors: number
          name: string
          sort_order: number
          store_id: string
        }
        ComputedFields: never
        Insert: {
          diameter_cm?: number | null
          id?: string
          is_active?: boolean
          max_flavors?: number
          name: string
          sort_order?: number
          store_id: string
        }
        Update: {
          diameter_cm?: number | null
          id?: string
          is_active?: boolean
          max_flavors?: number
          name?: string
          sort_order?: number
          store_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "pizzeria_sizes_store_id_fkey"
            columns: ["store_id"]
            isOneToOne: false
            referencedRelation: "stores"
            referencedColumns: ["id"]
          },
        ]
      }
      plan_pricing: {
        Row: {
          base_price: number
          created_at: string
          id: string
          plan: string
          promo_active: boolean
          promo_ends_at: string | null
          promo_label: string | null
          promo_price: number | null
          promo_starts_at: string | null
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          base_price?: number
          created_at?: string
          id?: string
          plan?: string
          promo_active?: boolean
          promo_ends_at?: string | null
          promo_label?: string | null
          promo_price?: number | null
          promo_starts_at?: string | null
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          base_price?: number
          created_at?: string
          id?: string
          plan?: string
          promo_active?: boolean
          promo_ends_at?: string | null
          promo_label?: string | null
          promo_price?: number | null
          promo_starts_at?: string | null
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: []
      }
      platform_sales: {
        Row: {
          amount: number
          created_at: string
          created_by: string | null
          description: string | null
          id: string
          method: string
          note: string | null
          sold_at: string
          store_id: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          amount: number
          created_at?: string
          created_by?: string | null
          description?: string | null
          id?: string
          method?: string
          note?: string | null
          sold_at?: string
          store_id?: string | null
          updated_at?: string
        }
        Update: {
          amount?: number
          created_at?: string
          created_by?: string | null
          description?: string | null
          id?: string
          method?: string
          note?: string | null
          sold_at?: string
          store_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "platform_sales_store_id_fkey"
            columns: ["store_id"]
            isOneToOne: false
            referencedRelation: "stores"
            referencedColumns: ["id"]
          },
        ]
      }
      premium_store_modules: {
        Row: {
          active: boolean
          created_at: string
          description: string
          featured: boolean
          icon: string
          id: string
          image: string | null
          name: string
          plan_required: string
          promotional_text: string | null
          route: string
          slug: string
          sort_order: number
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          created_at?: string
          description?: string
          featured?: boolean
          icon?: string
          id?: string
          image?: string | null
          name: string
          plan_required?: string
          promotional_text?: string | null
          route: string
          slug: string
          sort_order?: number
          status?: string
          updated_at?: string
        }
        Update: {
          active?: boolean
          created_at?: string
          description?: string
          featured?: boolean
          icon?: string
          id?: string
          image?: string | null
          name?: string
          plan_required?: string
          promotional_text?: string | null
          route?: string
          slug?: string
          sort_order?: number
          status?: string
          updated_at?: string
        }
        Relationships: []
      }
      pro_pix_requests: {
        Row: {
          amount: number
          approved_at: string | null
          approved_by: string | null
          created_at: string
          id: string
          payment_method: string
          period_end: string | null
          period_start: string | null
          pix_key_snapshot: string | null
          plan: string
          rejected_at: string | null
          rejected_by: string | null
          rejection_reason: string | null
          requested_at: string
          status: string
          store_id: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          amount?: number
          approved_at?: string | null
          approved_by?: string | null
          created_at?: string
          id?: string
          payment_method?: string
          period_end?: string | null
          period_start?: string | null
          pix_key_snapshot?: string | null
          plan?: string
          rejected_at?: string | null
          rejected_by?: string | null
          rejection_reason?: string | null
          requested_at?: string
          status?: string
          store_id: string
          updated_at?: string
          user_id: string
        }
        Update: {
          amount?: number
          approved_at?: string | null
          approved_by?: string | null
          created_at?: string
          id?: string
          payment_method?: string
          period_end?: string | null
          period_start?: string | null
          pix_key_snapshot?: string | null
          plan?: string
          rejected_at?: string | null
          rejected_by?: string | null
          rejection_reason?: string | null
          requested_at?: string
          status?: string
          store_id?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "pro_pix_requests_store_id_fkey"
            columns: ["store_id"]
            isOneToOne: false
            referencedRelation: "stores"
            referencedColumns: ["id"]
          },
        ]
      }
      product_images: {
        Row: {
          created_at: string
          id: string
          image_url: string
          position: number
          product_id: string
          store_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          image_url: string
          position?: number
          product_id: string
          store_id: string
        }
        Update: {
          created_at?: string
          id?: string
          image_url?: string
          position?: number
          product_id?: string
          store_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "product_images_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "product_images_store_id_fkey"
            columns: ["store_id"]
            isOneToOne: false
            referencedRelation: "stores"
            referencedColumns: ["id"]
          },
        ]
      }
      product_option_values: {
        Row: {
          id: string
          option_id: string
          position: number
          value: string
        }
        ComputedFields: never
        Insert: {
          id?: string
          option_id: string
          position?: number
          value: string
        }
        Update: {
          id?: string
          option_id?: string
          position?: number
          value?: string
        }
        Relationships: [
          {
            foreignKeyName: "product_option_values_option_id_fkey"
            columns: ["option_id"]
            isOneToOne: false
            referencedRelation: "product_options"
            referencedColumns: ["id"]
          },
        ]
      }
      product_options: {
        Row: {
          id: string
          name: string
          position: number
          product_id: string
        }
        ComputedFields: never
        Insert: {
          id?: string
          name: string
          position?: number
          product_id: string
        }
        Update: {
          id?: string
          name?: string
          position?: number
          product_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "product_options_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
        ]
      }
      product_order_tiers: {
        Row: {
          created_at: string
          id: string
          min_quantity: number
          product_id: string
          unit_price: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          min_quantity: number
          product_id: string
          unit_price: number
        }
        Update: {
          created_at?: string
          id?: string
          min_quantity?: number
          product_id?: string
          unit_price?: number
        }
        Relationships: [
          {
            foreignKeyName: "product_order_tiers_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
        ]
      }
      product_sports: {
        Row: {
          created_at: string
          is_primary: boolean
          node_id: string
          product_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          is_primary?: boolean
          node_id: string
          product_id: string
        }
        Update: {
          created_at?: string
          is_primary?: boolean
          node_id?: string
          product_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "product_sports_node_id_fkey"
            columns: ["node_id"]
            isOneToOne: false
            referencedRelation: "sports_nodes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "product_sports_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
        ]
      }
      product_variants: {
        Row: {
          id: string
          image_url: string | null
          is_available: boolean
          label: string
          price: number | null
          product_id: string
          sku: string | null
          stock: number
        }
        ComputedFields: never
        Insert: {
          id?: string
          image_url?: string | null
          is_available?: boolean
          label: string
          price?: number | null
          product_id: string
          sku?: string | null
          stock?: number
        }
        Update: {
          id?: string
          image_url?: string | null
          is_available?: boolean
          label?: string
          price?: number | null
          product_id?: string
          sku?: string | null
          stock?: number
        }
        Relationships: [
          {
            foreignKeyName: "product_variants_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
        ]
      }
      products: {
        Row: {
          brand: string | null
          category_id: string | null
          clothing_collection: string | null
          clothing_model: string | null
          coupon_enabled: boolean
          created_at: string
          created_via: string
          delivery_enabled: boolean
          description: string
          discovery_imported_at: string | null
          discovery_imported_fields: NonNullable<Json>
          discovery_source_name: string | null
          discovery_source_url: string | null
          exclude_from_storewide_coupons: boolean
          has_variants: boolean
          id: string
          image_url: string | null
          is_available: boolean
          is_customized: boolean
          is_featured: boolean
          is_hidden: boolean
          jewelry_color: string | null
          jewelry_is_new_release: boolean
          jewelry_material: string | null
          jewelry_offer_active: boolean
          jewelry_offer_expires_at: string | null
          jewelry_offer_percent: number | null
          jewelry_offer_price: number | null
          jewelry_original_price: number | null
          jewelry_plating: string | null
          jewelry_stone: string | null
          max_installments: number
          meal_period: string
          manual_sold_out: boolean
          module: string
          name: string
          order_enabled: boolean
          order_lead_time: string | null
          order_max_quantity: number | null
          order_min_quantity: number
          order_notes: string | null
          order_progressive_pricing: boolean
          order_unit_price: number | null
          original_price: number | null
          position: number
          price: number
          price_visible: boolean
          purchase_enabled: boolean
          quantity_enabled: boolean
          quote_enabled: boolean
          service_estimated_time: string | null
          shoe_authenticity: string
          shoe_brand_id: string | null
          shoe_brand_manual: string | null
          shoe_color: string | null
          shoe_gender: string | null
          shoe_model_id: string | null
          shoe_model_manual: string | null
          shoe_size: string | null
          show_price_from: boolean
          sku: string | null
          sports_audience: string | null
          sports_is_customized: boolean
          sports_is_new_release: boolean
          sports_is_retro: boolean
          sports_offer_active: boolean
          sports_offer_percent: number | null
          sports_offer_price: number | null
          sports_original_price: number | null
          sports_product_type: string | null
          sports_sort_order: number
          stock: number
          store_id: string
          track_stock: boolean
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          brand?: string | null
          category_id?: string | null
          clothing_collection?: string | null
          clothing_model?: string | null
          coupon_enabled?: boolean
          created_at?: string
          created_via?: string
          delivery_enabled?: boolean
          description?: string
          discovery_imported_at?: string | null
          discovery_imported_fields?: NonNullable<Json>
          discovery_source_name?: string | null
          discovery_source_url?: string | null
          exclude_from_storewide_coupons?: boolean
          has_variants?: boolean
          id?: string
          image_url?: string | null
          is_available?: boolean
          is_customized?: boolean
          is_featured?: boolean
          is_hidden?: boolean
          jewelry_color?: string | null
          jewelry_is_new_release?: boolean
          jewelry_material?: string | null
          jewelry_offer_active?: boolean
          jewelry_offer_expires_at?: string | null
          jewelry_offer_percent?: number | null
          jewelry_offer_price?: number | null
          jewelry_original_price?: number | null
          jewelry_plating?: string | null
          jewelry_stone?: string | null
          max_installments?: number
          meal_period?: string
          module?: string
          name: string
          manual_sold_out?: boolean
          order_enabled?: boolean
          order_lead_time?: string | null
          order_max_quantity?: number | null
          order_min_quantity?: number
          order_notes?: string | null
          order_progressive_pricing?: boolean
          order_unit_price?: number | null
          original_price?: number | null
          position?: number
          price?: number
          price_visible?: boolean
          purchase_enabled?: boolean
          quantity_enabled?: boolean
          quote_enabled?: boolean
          service_estimated_time?: string | null
          shoe_authenticity?: string
          shoe_brand_id?: string | null
          shoe_brand_manual?: string | null
          shoe_color?: string | null
          shoe_gender?: string | null
          shoe_model_id?: string | null
          shoe_model_manual?: string | null
          shoe_size?: string | null
          show_price_from?: boolean
          sku?: string | null
          sports_audience?: string | null
          sports_is_customized?: boolean
          sports_is_new_release?: boolean
          sports_is_retro?: boolean
          sports_offer_active?: boolean
          sports_offer_percent?: number | null
          sports_offer_price?: number | null
          sports_original_price?: number | null
          sports_product_type?: string | null
          sports_sort_order?: number
          stock?: number
          store_id: string
          track_stock?: boolean
          updated_at?: string
        }
        Update: {
          brand?: string | null
          category_id?: string | null
          clothing_collection?: string | null
          clothing_model?: string | null
          coupon_enabled?: boolean
          created_at?: string
          created_via?: string
          delivery_enabled?: boolean
          description?: string
          discovery_imported_at?: string | null
          discovery_imported_fields?: NonNullable<Json>
          discovery_source_name?: string | null
          discovery_source_url?: string | null
          exclude_from_storewide_coupons?: boolean
          has_variants?: boolean
          id?: string
          image_url?: string | null
          is_available?: boolean
          is_customized?: boolean
          is_featured?: boolean
          is_hidden?: boolean
          jewelry_color?: string | null
          jewelry_is_new_release?: boolean
          jewelry_material?: string | null
          jewelry_offer_active?: boolean
          jewelry_offer_expires_at?: string | null
          jewelry_offer_percent?: number | null
          jewelry_offer_price?: number | null
          jewelry_original_price?: number | null
          jewelry_plating?: string | null
          jewelry_stone?: string | null
          max_installments?: number
          meal_period?: string
          module?: string
          name?: string
          manual_sold_out?: boolean
          order_enabled?: boolean
          order_lead_time?: string | null
          order_max_quantity?: number | null
          order_min_quantity?: number
          order_notes?: string | null
          order_progressive_pricing?: boolean
          order_unit_price?: number | null
          original_price?: number | null
          position?: number
          price?: number
          price_visible?: boolean
          purchase_enabled?: boolean
          quantity_enabled?: boolean
          quote_enabled?: boolean
          service_estimated_time?: string | null
          shoe_authenticity?: string
          shoe_brand_id?: string | null
          shoe_brand_manual?: string | null
          shoe_color?: string | null
          shoe_gender?: string | null
          shoe_model_id?: string | null
          shoe_model_manual?: string | null
          shoe_size?: string | null
          show_price_from?: boolean
          sku?: string | null
          sports_audience?: string | null
          sports_is_customized?: boolean
          sports_is_new_release?: boolean
          sports_is_retro?: boolean
          sports_offer_active?: boolean
          sports_offer_percent?: number | null
          sports_offer_price?: number | null
          sports_original_price?: number | null
          sports_product_type?: string | null
          sports_sort_order?: number
          stock?: number
          store_id?: string
          track_stock?: boolean
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "products_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "categories"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "products_shoe_brand_fk"
            columns: ["shoe_brand_id"]
            isOneToOne: false
            referencedRelation: "shoe_brands"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "products_shoe_model_fk"
            columns: ["shoe_model_id"]
            isOneToOne: false
            referencedRelation: "shoe_models"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "products_store_id_fkey"
            columns: ["store_id"]
            isOneToOne: false
            referencedRelation: "stores"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          created_at: string
          email: string | null
          id: string
          name: string
          whatsapp: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          email?: string | null
          id: string
          name?: string
          whatsapp?: string | null
        }
        Update: {
          created_at?: string
          email?: string | null
          id?: string
          name?: string
          whatsapp?: string | null
        }
        Relationships: []
      }
      push_subscriptions: {
        Row: {
          auth: string
          created_at: string
          endpoint: string
          id: string
          p256dh: string
          store_id: string
          updated_at: string
          user_agent: string | null
        }
        ComputedFields: never
        Insert: {
          auth: string
          created_at?: string
          endpoint: string
          id?: string
          p256dh: string
          store_id: string
          updated_at?: string
          user_agent?: string | null
        }
        Update: {
          auth?: string
          created_at?: string
          endpoint?: string
          id?: string
          p256dh?: string
          store_id?: string
          updated_at?: string
          user_agent?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "push_subscriptions_store_id_fkey"
            columns: ["store_id"]
            isOneToOne: false
            referencedRelation: "stores"
            referencedColumns: ["id"]
          },
        ]
      }
      shoe_brands: {
        Row: {
          created_at: string
          id: string
          is_active: boolean
          is_suggested: boolean
          name: string
          position: number
          store_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          is_active?: boolean
          is_suggested?: boolean
          name: string
          position?: number
          store_id: string
        }
        Update: {
          created_at?: string
          id?: string
          is_active?: boolean
          is_suggested?: boolean
          name?: string
          position?: number
          store_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "shoe_brands_store_id_fkey"
            columns: ["store_id"]
            isOneToOne: false
            referencedRelation: "stores"
            referencedColumns: ["id"]
          },
        ]
      }
      shoe_models: {
        Row: {
          brand_id: string
          created_at: string
          id: string
          is_active: boolean
          is_suggested: boolean
          name: string
          position: number
          store_id: string
        }
        ComputedFields: never
        Insert: {
          brand_id: string
          created_at?: string
          id?: string
          is_active?: boolean
          is_suggested?: boolean
          name: string
          position?: number
          store_id: string
        }
        Update: {
          brand_id?: string
          created_at?: string
          id?: string
          is_active?: boolean
          is_suggested?: boolean
          name?: string
          position?: number
          store_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "shoe_models_brand_id_fkey"
            columns: ["brand_id"]
            isOneToOne: false
            referencedRelation: "shoe_brands"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "shoe_models_store_id_fkey"
            columns: ["store_id"]
            isOneToOne: false
            referencedRelation: "stores"
            referencedColumns: ["id"]
          },
        ]
      }
      sports_collection_products: {
        Row: {
          collection_id: string
          created_at: string
          product_id: string
          sort_order: number
        }
        ComputedFields: never
        Insert: {
          collection_id: string
          created_at?: string
          product_id: string
          sort_order?: number
        }
        Update: {
          collection_id?: string
          created_at?: string
          product_id?: string
          sort_order?: number
        }
        Relationships: [
          {
            foreignKeyName: "sports_collection_products_collection_id_fkey"
            columns: ["collection_id"]
            isOneToOne: false
            referencedRelation: "sports_collections"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sports_collection_products_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
        ]
      }
      sports_collections: {
        Row: {
          banner_url: string | null
          created_at: string
          description: string
          id: string
          image_url: string | null
          is_active: boolean
          is_featured: boolean
          name: string
          sort_order: number
          store_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          banner_url?: string | null
          created_at?: string
          description?: string
          id?: string
          image_url?: string | null
          is_active?: boolean
          is_featured?: boolean
          name: string
          sort_order?: number
          store_id: string
          updated_at?: string
        }
        Update: {
          banner_url?: string | null
          created_at?: string
          description?: string
          id?: string
          image_url?: string | null
          is_active?: boolean
          is_featured?: boolean
          name?: string
          sort_order?: number
          store_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "sports_collections_store_id_fkey"
            columns: ["store_id"]
            isOneToOne: false
            referencedRelation: "stores"
            referencedColumns: ["id"]
          },
        ]
      }
      sports_node_competitions: {
        Row: {
          competition_id: string
          created_at: string
          node_id: string
          season: string
          status: string
        }
        ComputedFields: never
        Insert: {
          competition_id: string
          created_at?: string
          node_id: string
          season?: string
          status?: string
        }
        Update: {
          competition_id?: string
          created_at?: string
          node_id?: string
          season?: string
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "sports_node_competitions_competition_id_fkey"
            columns: ["competition_id"]
            isOneToOne: false
            referencedRelation: "sports_nodes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sports_node_competitions_node_id_fkey"
            columns: ["node_id"]
            isOneToOne: false
            referencedRelation: "sports_nodes"
            referencedColumns: ["id"]
          },
        ]
      }
      sports_nodes: {
        Row: {
          banner_url: string | null
          created_at: string
          description: string
          id: string
          is_active: boolean
          logo_url: string | null
          name: string
          node_type: string
          parent_id: string | null
          primary_color: string | null
          secondary_color: string | null
          short_name: string | null
          slug: string | null
          sort_order: number
          store_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          banner_url?: string | null
          created_at?: string
          description?: string
          id?: string
          is_active?: boolean
          logo_url?: string | null
          name: string
          node_type?: string
          parent_id?: string | null
          primary_color?: string | null
          secondary_color?: string | null
          short_name?: string | null
          slug?: string | null
          sort_order?: number
          store_id: string
          updated_at?: string
        }
        Update: {
          banner_url?: string | null
          created_at?: string
          description?: string
          id?: string
          is_active?: boolean
          logo_url?: string | null
          name?: string
          node_type?: string
          parent_id?: string | null
          primary_color?: string | null
          secondary_color?: string | null
          short_name?: string | null
          slug?: string | null
          sort_order?: number
          store_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "sports_nodes_parent_id_fkey"
            columns: ["parent_id"]
            isOneToOne: false
            referencedRelation: "sports_nodes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sports_nodes_store_id_fkey"
            columns: ["store_id"]
            isOneToOne: false
            referencedRelation: "stores"
            referencedColumns: ["id"]
          },
        ]
      }
      sports_settings: {
        Row: {
          background_color: string
          banner_url: string | null
          blocks_order: NonNullable<Json>
          created_at: string
          description: string
          enabled: boolean
          logo_url: string | null
          name: string
          primary_color: string
          primary_node_id: string | null
          secondary_color: string
          show_clubs: boolean
          show_collections: boolean
          show_customized: boolean
          show_featured: boolean
          show_new_releases: boolean
          show_offers: boolean
          show_retro: boolean
          show_selections: boolean
          store_id: string
          text_color: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          background_color?: string
          banner_url?: string | null
          blocks_order?: NonNullable<Json>
          created_at?: string
          description?: string
          enabled?: boolean
          logo_url?: string | null
          name?: string
          primary_color?: string
          primary_node_id?: string | null
          secondary_color?: string
          show_clubs?: boolean
          show_collections?: boolean
          show_customized?: boolean
          show_featured?: boolean
          show_new_releases?: boolean
          show_offers?: boolean
          show_retro?: boolean
          show_selections?: boolean
          store_id: string
          text_color?: string
          updated_at?: string
        }
        Update: {
          background_color?: string
          banner_url?: string | null
          blocks_order?: NonNullable<Json>
          created_at?: string
          description?: string
          enabled?: boolean
          logo_url?: string | null
          name?: string
          primary_color?: string
          primary_node_id?: string | null
          secondary_color?: string
          show_clubs?: boolean
          show_collections?: boolean
          show_customized?: boolean
          show_featured?: boolean
          show_new_releases?: boolean
          show_offers?: boolean
          show_retro?: boolean
          show_selections?: boolean
          store_id?: string
          text_color?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "sports_settings_primary_node_id_fkey"
            columns: ["primary_node_id"]
            isOneToOne: false
            referencedRelation: "sports_nodes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sports_settings_store_id_fkey"
            columns: ["store_id"]
            isOneToOne: true
            referencedRelation: "stores"
            referencedColumns: ["id"]
          },
        ]
      }
      store_coupons: {
        Row: {
          applies_to_all_products: boolean
          code: string
          created_at: string
          discount_percent: number
          id: string
          is_active: boolean
          store_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          applies_to_all_products?: boolean
          code: string
          created_at?: string
          discount_percent: number
          id?: string
          is_active?: boolean
          store_id: string
          updated_at?: string
        }
        Update: {
          applies_to_all_products?: boolean
          code?: string
          created_at?: string
          discount_percent?: number
          id?: string
          is_active?: boolean
          store_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "store_coupons_store_id_fkey"
            columns: ["store_id"]
            isOneToOne: false
            referencedRelation: "stores"
            referencedColumns: ["id"]
          },
        ]
      }
      store_delivery_settings: {
        Row: {
          created_at: string
          delivery_fee: number
          enabled: boolean
          origin_cep: string
          radius_km: number
          store_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          delivery_fee?: number
          enabled?: boolean
          origin_cep?: string
          radius_km?: number
          store_id: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          delivery_fee?: number
          enabled?: boolean
          origin_cep?: string
          radius_km?: number
          store_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "store_delivery_settings_store_id_fkey"
            columns: ["store_id"]
            isOneToOne: true
            referencedRelation: "stores"
            referencedColumns: ["id"]
          },
        ]
      }
      store_events: {
        Row: {
          created_at: string
          id: string
          product_id: string | null
          store_id: string
          type: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          product_id?: string | null
          store_id: string
          type: string
        }
        Update: {
          created_at?: string
          id?: string
          product_id?: string | null
          store_id?: string
          type?: string
        }
        Relationships: [
          {
            foreignKeyName: "store_events_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "store_events_store_id_fkey"
            columns: ["store_id"]
            isOneToOne: false
            referencedRelation: "stores"
            referencedColumns: ["id"]
          },
        ]
      }
      store_expenses: {
        Row: {
          color: string | null
          created_at: string
          created_by: string
          id: string
          item_name: string | null
          note: string | null
          purchased_at: string
          quantity: number
          size: string | null
          store_id: string
          total_amount: number
          unit_amount: number
        }
        ComputedFields: never
        Insert: {
          color?: string | null
          created_at?: string
          created_by: string
          id?: string
          item_name?: string | null
          note?: string | null
          purchased_at?: string
          quantity?: number
          size?: string | null
          store_id: string
          total_amount: number
          unit_amount: number
        }
        Update: {
          color?: string | null
          created_at?: string
          created_by?: string
          id?: string
          item_name?: string | null
          note?: string | null
          purchased_at?: string
          quantity?: number
          size?: string | null
          store_id?: string
          total_amount?: number
          unit_amount?: number
        }
        Relationships: [
          {
            foreignKeyName: "store_expenses_store_id_fkey"
            columns: ["store_id"]
            isOneToOne: false
            referencedRelation: "stores"
            referencedColumns: ["id"]
          },
        ]
      }
      store_modules: {
        Row: {
          created_at: string
          id: string
          is_active: boolean
          is_primary: boolean
          module: string
          name: string
          sort_order: number
          store_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          is_active?: boolean
          is_primary?: boolean
          module: string
          name: string
          sort_order?: number
          store_id: string
        }
        Update: {
          created_at?: string
          id?: string
          is_active?: boolean
          is_primary?: boolean
          module?: string
          name?: string
          sort_order?: number
          store_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "store_modules_store_id_fkey"
            columns: ["store_id"]
            isOneToOne: false
            referencedRelation: "stores"
            referencedColumns: ["id"]
          },
        ]
      }
      storefront_banners: {
        Row: {
          content_visible: boolean
          created_at: string
          cta_href: string
          cta_label: string
          cta_visible: boolean
          duration_seconds: number
          ends_at: string | null
          id: string
          image_url: string | null
          is_active: boolean
          position: number
          starts_at: string | null
          store_id: string
          subtitle: string
          template_key: string
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          content_visible?: boolean
          created_at?: string
          cta_href?: string
          cta_label?: string
          cta_visible?: boolean
          duration_seconds?: number
          ends_at?: string | null
          id?: string
          image_url?: string | null
          is_active?: boolean
          position?: number
          starts_at?: string | null
          store_id: string
          subtitle?: string
          template_key?: string
          title?: string
          updated_at?: string
        }
        Update: {
          content_visible?: boolean
          created_at?: string
          cta_href?: string
          cta_label?: string
          cta_visible?: boolean
          duration_seconds?: number
          ends_at?: string | null
          id?: string
          image_url?: string | null
          is_active?: boolean
          position?: number
          starts_at?: string | null
          store_id?: string
          subtitle?: string
          template_key?: string
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "storefront_banners_store_id_fkey"
            columns: ["store_id"]
            isOneToOne: false
            referencedRelation: "stores"
            referencedColumns: ["id"]
          },
        ]
      }
      storefront_sections: {
        Row: {
          content: NonNullable<Json>
          created_at: string
          enabled: boolean
          id: string
          section_key: string
          sort_order: number
          store_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          content?: NonNullable<Json>
          created_at?: string
          enabled?: boolean
          id?: string
          section_key: string
          sort_order?: number
          store_id: string
          updated_at?: string
        }
        Update: {
          content?: NonNullable<Json>
          created_at?: string
          enabled?: boolean
          id?: string
          section_key?: string
          sort_order?: number
          store_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "storefront_sections_store_id_fkey"
            columns: ["store_id"]
            isOneToOne: false
            referencedRelation: "stores"
            referencedColumns: ["id"]
          },
        ]
      }
      stores: {
        Row: {
          accent_color: string
          accept_pix: boolean
          allow_installments: boolean
          background_color: string
          banner_url: string | null
          button_color: string
          category: string
          created_at: string
          default_ddd: string
          description: string
          diamond_access: boolean
          id: string
          instagram: string | null
          is_active: boolean
          logo_url: string | null
          max_installments: number
          min_installment_amount: number
          name: string
          onboarding_done: boolean
          owner_id: string | null
          pix_key: string
          pix_key_type: string
          plan: string
          primary_color: string
          pro_trial_ends_at: string | null
          pro_trial_used: boolean
          secondary_color: string
          seller_name: string
          share_message: string | null
          stock_low_threshold: number
          slug: string
          text_color: string
          theme_palette: NonNullable<Json>
          updated_at: string
          welcome_message: string
          whatsapp: string
        }
        ComputedFields: never
        Insert: {
          accent_color?: string
          accept_pix?: boolean
          allow_installments?: boolean
          background_color?: string
          banner_url?: string | null
          button_color?: string
          category?: string
          created_at?: string
          default_ddd?: string
          description?: string
          diamond_access?: boolean
          id?: string
          instagram?: string | null
          is_active?: boolean
          logo_url?: string | null
          max_installments?: number
          min_installment_amount?: number
          name: string
          onboarding_done?: boolean
          owner_id?: string | null
          pix_key?: string
          pix_key_type?: string
          plan?: string
          primary_color?: string
          pro_trial_ends_at?: string | null
          pro_trial_used?: boolean
          secondary_color?: string
          seller_name?: string
          share_message?: string | null
          stock_low_threshold?: number
          slug: string
          text_color?: string
          theme_palette?: NonNullable<Json>
          updated_at?: string
          welcome_message?: string
          whatsapp?: string
        }
        Update: {
          accent_color?: string
          accept_pix?: boolean
          allow_installments?: boolean
          background_color?: string
          banner_url?: string | null
          button_color?: string
          category?: string
          created_at?: string
          default_ddd?: string
          description?: string
          diamond_access?: boolean
          id?: string
          instagram?: string | null
          is_active?: boolean
          logo_url?: string | null
          max_installments?: number
          min_installment_amount?: number
          name?: string
          onboarding_done?: boolean
          owner_id?: string | null
          pix_key?: string
          pix_key_type?: string
          plan?: string
          primary_color?: string
          pro_trial_ends_at?: string | null
          pro_trial_used?: boolean
          secondary_color?: string
          seller_name?: string
          share_message?: string | null
          stock_low_threshold?: number
          slug?: string
          text_color?: string
          theme_palette?: NonNullable<Json>
          updated_at?: string
          welcome_message?: string
          whatsapp?: string
        }
        Relationships: []
      }
      subscription_events: {
        Row: {
          error_message: string | null
          event_id: string
          event_type: string
          id: string
          payload_hash: string | null
          processed_at: string | null
          provider: string
          received_at: string
          resource_id: string | null
          status: string
          store_id: string | null
        }
        ComputedFields: never
        Insert: {
          error_message?: string | null
          event_id: string
          event_type: string
          id?: string
          payload_hash?: string | null
          processed_at?: string | null
          provider?: string
          received_at?: string
          resource_id?: string | null
          status?: string
          store_id?: string | null
        }
        Update: {
          error_message?: string | null
          event_id?: string
          event_type?: string
          id?: string
          payload_hash?: string | null
          processed_at?: string | null
          provider?: string
          received_at?: string
          resource_id?: string | null
          status?: string
          store_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "subscription_events_store_id_fkey"
            columns: ["store_id"]
            isOneToOne: false
            referencedRelation: "stores"
            referencedColumns: ["id"]
          },
        ]
      }
      subscription_payments: {
        Row: {
          amount: number
          created_at: string
          currency: string
          due_at: string | null
          external_status: string | null
          id: string
          paid_at: string | null
          provider: string
          provider_payment_id: string
          status: string
          store_id: string
          subscription_id: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          amount?: number
          created_at?: string
          currency?: string
          due_at?: string | null
          external_status?: string | null
          id?: string
          paid_at?: string | null
          provider?: string
          provider_payment_id: string
          status?: string
          store_id: string
          subscription_id?: string | null
          updated_at?: string
        }
        Update: {
          amount?: number
          created_at?: string
          currency?: string
          due_at?: string | null
          external_status?: string | null
          id?: string
          paid_at?: string | null
          provider?: string
          provider_payment_id?: string
          status?: string
          store_id?: string
          subscription_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "subscription_payments_store_id_fkey"
            columns: ["store_id"]
            isOneToOne: false
            referencedRelation: "stores"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "subscription_payments_subscription_id_fkey"
            columns: ["subscription_id"]
            isOneToOne: false
            referencedRelation: "subscriptions"
            referencedColumns: ["id"]
          },
        ]
      }
      subscriptions: {
        Row: {
          amount: number
          canceled_at: string | null
          created_at: string
          currency: string
          current_period_end: string | null
          external_reference: string | null
          external_status: string | null
          grace_until: string | null
          id: string
          init_point: string | null
          last_payment_at: string | null
          next_billing_date: string | null
          past_due_since: string | null
          paused_at: string | null
          plan: string
          provider: string | null
          provider_plan_id: string | null
          provider_ref: string | null
          provider_subscription_id: string | null
          started_at: string | null
          status: string
          store_id: string
          updated_at: string
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          amount?: number
          canceled_at?: string | null
          created_at?: string
          currency?: string
          current_period_end?: string | null
          external_reference?: string | null
          external_status?: string | null
          grace_until?: string | null
          id?: string
          init_point?: string | null
          last_payment_at?: string | null
          next_billing_date?: string | null
          past_due_since?: string | null
          paused_at?: string | null
          plan?: string
          provider?: string | null
          provider_plan_id?: string | null
          provider_ref?: string | null
          provider_subscription_id?: string | null
          started_at?: string | null
          status?: string
          store_id: string
          updated_at?: string
          user_id?: string | null
        }
        Update: {
          amount?: number
          canceled_at?: string | null
          created_at?: string
          currency?: string
          current_period_end?: string | null
          external_reference?: string | null
          external_status?: string | null
          grace_until?: string | null
          id?: string
          init_point?: string | null
          last_payment_at?: string | null
          next_billing_date?: string | null
          past_due_since?: string | null
          paused_at?: string | null
          plan?: string
          provider?: string | null
          provider_plan_id?: string | null
          provider_ref?: string | null
          provider_subscription_id?: string | null
          started_at?: string | null
          status?: string
          store_id?: string
          updated_at?: string
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "subscriptions_store_id_fkey"
            columns: ["store_id"]
            isOneToOne: false
            referencedRelation: "stores"
            referencedColumns: ["id"]
          },
        ]
      }
      training_settings: {
        Row: {
          banner_url: string | null
          created_at: string
          description: string
          enabled: boolean
          name: string
          primary_color: string
          secondary_color: string
          store_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          banner_url?: string | null
          created_at?: string
          description?: string
          enabled?: boolean
          name?: string
          primary_color?: string
          secondary_color?: string
          store_id: string
          updated_at?: string
        }
        Update: {
          banner_url?: string | null
          created_at?: string
          description?: string
          enabled?: boolean
          name?: string
          primary_color?: string
          secondary_color?: string
          store_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "training_settings_store_id_fkey"
            columns: ["store_id"]
            isOneToOne: true
            referencedRelation: "stores"
            referencedColumns: ["id"]
          },
        ]
      }
      user_roles: {
        Row: {
          id: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        ComputedFields: never
        Insert: {
          id?: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Update: {
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id?: string
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      add_clothing_catalog_option: {
        Args: { p_option_type: string; p_store_id: string; p_value: string }
        Returns: {
          option_values: string[]
          was_added: boolean
        }[]
      }
      allocate_customer_payment_receipt: {
        Args: {
          p_allocations: Json
          p_idempotency_key: string
          p_payment_entry_id: string
          p_store_id: string
        }
        Returns: Json
      }
      assert_financial_event_input: {
        Args: {
          p_amount: number
          p_effective_at: string
          p_idempotency_key: string
        }
        Returns: string
      }
      assert_financial_store_owner: {
        Args: { p_store_id: string }
        Returns: string
      }
      claim_financial_operation: {
        Args: {
          p_actor_id: string
          p_idempotency_key: string
          p_operation_type: string
          p_request_payload: Json
          p_result_payload: Json
          p_store_id: string
        }
        Returns: {
          is_duplicate: boolean
          result_payload: Json
        }[]
      }
      claim_my_storefront_orders: {
        Args: { p_store_id: string }
        Returns: number
      }
      create_storefront_order_atomic: {
        Args: {
          p_customer_name: string
          p_customer_whatsapp: string
          p_installments: Json
          p_items: Json
          p_order: Json
          p_stock_adjustments: Json
        }
        Returns: {
          customer_id: string
          id: string
          number: number
        }[]
      }
      default_store_module: {
        Args: { store_category: string }
        Returns: string
      }
      enforce_subscription_grace: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      get_my_storefront_orders: {
        Args: { p_store_id: string }
        Returns: {
          created_at: string
          customer_name: string
          customer_whatsapp: string
          id: string
          number: number
          status: string
          total: number
        }[]
      }
      get_public_store: {
        Args: { _slug: string }
        Returns: {
          accent_color: string
          accept_pix: boolean
          allow_installments: boolean
          background_color: string
          banner_url: string
          button_color: string
          category: string
          description: string
          id: string
          instagram: string
          logo_url: string
          max_installments: number
          min_installment_amount: number
          name: string
          pix_key: string
          pix_key_type: string
          primary_color: string
          secondary_color: string
          seller_name: string
          slug: string
          text_color: string
          theme_palette: Json
          welcome_message: string
          whatsapp: string
        }[]
      }
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      mark_overdue_installments: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      master_set_diamond_access: {
        Args: { _enabled: boolean; _store_id: string }
        Returns: Json
      }
      normalize_financial_allocation_requests: {
        Args: { p_requests: Json }
        Returns: Json
      }
      normalize_financial_allocation_reversals: {
        Args: { p_requests: Json }
        Returns: Json
      }
      record_customer_payment_receipt: {
        Args: {
          p_allocations?: Json
          p_amount: number
          p_customer_id: string
          p_effective_at: string
          p_idempotency_key: string
          p_payment_method: string
          p_reference?: string
          p_store_id: string
        }
        Returns: Json
      }
      repair_champions_2026_27: {
        Args: { target_store_id: string }
        Returns: undefined
      }
      repair_football_competitions: {
        Args: { target_store_id: string }
        Returns: undefined
      }
      reverse_customer_payment_allocation: {
        Args: {
          p_allocation_entry_id: string
          p_amount: number
          p_idempotency_key: string
          p_store_id: string
        }
        Returns: Json
      }
      reverse_customer_payment_receipt: {
        Args: {
          p_allocation_reversals?: Json
          p_amount: number
          p_effective_at: string
          p_idempotency_key: string
          p_payment_entry_id: string
          p_reference?: string
          p_store_id: string
        }
        Returns: Json
      }
      seed_all_football_catalog: {
        Args: { target_store_id: string }
        Returns: undefined
      }
      seed_international_football: {
        Args: { target_store_id: string }
        Returns: undefined
      }
      seed_international_node: {
        Args: {
          target_description?: string
          target_name: string
          target_parent_id: string
          target_sort?: number
          target_store_id: string
          target_type: string
        }
        Returns: string
      }
      seed_jewelry_categories: {
        Args: { target_store_id: string }
        Returns: undefined
      }
      seed_national_football: {
        Args: { target_store_id: string }
        Returns: undefined
      }
      seed_pizzeria_catalog: {
        Args: { target_store_id: string }
        Returns: undefined
      }
      seed_shoes_catalog: {
        Args: { target_store_id: string }
        Returns: undefined
      }
      seed_sports_for_store: {
        Args: { target_store_id: string }
        Returns: undefined
      }
      seed_store_modules: {
        Args: { target_store_id: string }
        Returns: undefined
      }
      store_has_pro_access: {
        Args: { target_store_id: string }
        Returns: boolean
      }
      upsert_storefront_customer: {
        Args: {
          p_marketing_opt_in: boolean
          p_name: string
          p_privacy_accepted?: boolean
          p_store_id: string
          p_terms_accepted?: boolean
          p_whatsapp: string
        }
        Returns: {
          auth_user_id: string | null
          created_at: string
          email: string | null
          id: string
          last_order_at: string | null
          marketing_opt_in: boolean
          marketing_opt_in_at: string | null
          name: string
          notes: string | null
          orders_count: number
          privacy_accepted_at: string | null
          store_id: string
          terms_accepted_at: string | null
          total_spent: number
          updated_at: string
          whatsapp: string
        }
        SetofOptions: {
          from: "*"
          to: "customers"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      write_audit_log: {
        Args: {
          _action: string
          _after?: Json
          _before?: Json
          _entity?: string
          _entity_id?: string
          _meta?: Json
          _organization_id: string
          _severity?: string
        }
        Returns: {
          action: string
          created_at: string
          id: string
          metadata: NonNullable<Json>
          reference: string | null
          resource_id: string | null
          resource_type: string | null
          store_id: string | null
          user_id: string | null
        }
        SetofOptions: {
          from: "*"
          to: "audit_logs"
          isOneToOne: true
          isSetofReturn: false
        }
      }
    }
    Enums: {
      app_role: "admin" | "seller"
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
      app_role: ["admin", "seller"],
    },
  },
} as const

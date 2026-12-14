// Generado desde el esquema de Supabase de QA (pnpm db:qa:types). No editar a mano.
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
    PostgrestVersion: "14.18"
  }
  graphql_public: {
    Tables: {
      [_ in never]: never
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      graphql: {
        Args: {
          extensions?: Json
          operationName?: string
          query?: string
          variables?: Json
        }
        Returns: Json
      }
    }
    Enums: {
      [_ in never]: never
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
  public: {
    Tables: {
      activity_log: {
        Row: {
          action: string
          actor_email: string | null
          actor_id: string | null
          actor_name: string | null
          actor_role: string | null
          changes: Json | null
          entity: string
          entity_id: string | null
          id: number
          ip: string | null
          label: string | null
          occurred_at: string
          op_id: string | null
          received_at: string
          refs: Json | null
          tx_id: number | null
          user_agent: string | null
        }
        ComputedFields: never
        Insert: {
          action: string
          actor_email?: string | null
          actor_id?: string | null
          actor_name?: string | null
          actor_role?: string | null
          changes?: Json | null
          entity: string
          entity_id?: string | null
          id?: never
          ip?: string | null
          label?: string | null
          occurred_at?: string
          op_id?: string | null
          received_at?: string
          refs?: Json | null
          tx_id?: number | null
          user_agent?: string | null
        }
        Update: {
          action?: string
          actor_email?: string | null
          actor_id?: string | null
          actor_name?: string | null
          actor_role?: string | null
          changes?: Json | null
          entity?: string
          entity_id?: string | null
          id?: never
          ip?: string | null
          label?: string | null
          occurred_at?: string
          op_id?: string | null
          received_at?: string
          refs?: Json | null
          tx_id?: number | null
          user_agent?: string | null
        }
        Relationships: []
      }
      admin_notifications: {
        Row: {
          body: string
          created_at: string
          id: number
          kind: string
          pushed_at: string | null
          read_at: string | null
          reservation_code: string | null
          title: string
        }
        ComputedFields: never
        Insert: {
          body?: string
          created_at?: string
          id?: never
          kind: string
          pushed_at?: string | null
          read_at?: string | null
          reservation_code?: string | null
          title: string
        }
        Update: {
          body?: string
          created_at?: string
          id?: never
          kind?: string
          pushed_at?: string | null
          read_at?: string | null
          reservation_code?: string | null
          title?: string
        }
        Relationships: [
          {
            foreignKeyName: "admin_notifications_reservation_code_fkey"
            columns: ["reservation_code"]
            isOneToOne: false
            referencedRelation: "reservations"
            referencedColumns: ["code"]
          },
        ]
      }
      bathroom_blocks: {
        Row: {
          bathroom_id: string
          created_at: string
          from_date: string
          id: string
          notes: string
          reason: string
          to_date: string
          version: number
        }
        ComputedFields: never
        Insert: {
          bathroom_id: string
          created_at?: string
          from_date: string
          id?: string
          notes?: string
          reason: string
          to_date: string
          version?: number
        }
        Update: {
          bathroom_id?: string
          created_at?: string
          from_date?: string
          id?: string
          notes?: string
          reason?: string
          to_date?: string
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: "bathroom_blocks_bathroom_id_fkey"
            columns: ["bathroom_id"]
            isOneToOne: false
            referencedRelation: "bathrooms"
            referencedColumns: ["id"]
          },
        ]
      }
      bathrooms: {
        Row: {
          cabin_type_id: string | null
          created_at: string
          id: string
          name: string
          notes: string
          status: string
          status_updated_at: string
          unit: number | null
          updated_at: string
          version: number
        }
        ComputedFields: never
        Insert: {
          cabin_type_id?: string | null
          created_at?: string
          id?: string
          name: string
          notes?: string
          status?: string
          status_updated_at?: string
          unit?: number | null
          updated_at?: string
          version?: number
        }
        Update: {
          cabin_type_id?: string | null
          created_at?: string
          id?: string
          name?: string
          notes?: string
          status?: string
          status_updated_at?: string
          unit?: number | null
          updated_at?: string
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: "bathrooms_cabin_type_id_fkey"
            columns: ["cabin_type_id"]
            isOneToOne: false
            referencedRelation: "cabin_types"
            referencedColumns: ["id"]
          },
        ]
      }
      blocks: {
        Row: {
          cabin_type_id: string
          created_at: string
          created_by: string | null
          from_date: string
          id: string
          notes: string
          reason: string
          to_date: string
          unit: number
          updated_at: string
          version: number
        }
        ComputedFields: never
        Insert: {
          cabin_type_id: string
          created_at?: string
          created_by?: string | null
          from_date: string
          id?: string
          notes?: string
          reason: string
          to_date: string
          unit: number
          updated_at?: string
          version?: number
        }
        Update: {
          cabin_type_id?: string
          created_at?: string
          created_by?: string | null
          from_date?: string
          id?: string
          notes?: string
          reason?: string
          to_date?: string
          unit?: number
          updated_at?: string
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: "blocks_cabin_type_id_fkey"
            columns: ["cabin_type_id"]
            isOneToOne: false
            referencedRelation: "cabin_types"
            referencedColumns: ["id"]
          },
        ]
      }
      booking_emails: {
        Row: {
          created_at: string
          detail: string
          kind: string | null
          message_id: string
          received_at: string
          ref: string | null
          result: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          detail?: string
          kind?: string | null
          message_id: string
          received_at: string
          ref?: string | null
          result: string
        }
        Update: {
          created_at?: string
          detail?: string
          kind?: string | null
          message_id?: string
          received_at?: string
          ref?: string | null
          result?: string
        }
        Relationships: []
      }
      booking_inbox: {
        Row: {
          check_in: string
          check_out: string
          created_at: string
          guest_email: string
          guest_full_name: string
          guest_phone: string
          last_email_at: string
          ref: string
          reservation_code: string | null
          status: string
          total: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          check_in: string
          check_out: string
          created_at?: string
          guest_email?: string
          guest_full_name: string
          guest_phone?: string
          last_email_at: string
          ref: string
          reservation_code?: string | null
          status?: string
          total: number
          updated_at?: string
        }
        Update: {
          check_in?: string
          check_out?: string
          created_at?: string
          guest_email?: string
          guest_full_name?: string
          guest_phone?: string
          last_email_at?: string
          ref?: string
          reservation_code?: string | null
          status?: string
          total?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "booking_inbox_reservation_code_fkey"
            columns: ["reservation_code"]
            isOneToOne: true
            referencedRelation: "reservations"
            referencedColumns: ["code"]
          },
        ]
      }
      cabin_types: {
        Row: {
          activa: boolean
          badge: string
          caracteristicas: string[]
          created_at: string
          day_rates: NonNullable<Json>
          descripcion: string
          fotos: string[]
          id: string
          max_personas: number
          nombre: string
          persona_adicional: number
          precio_pareja: number
          precios_personas: NonNullable<Json>
          sort: number
          unit_labels: string[]
          units: number
          updated_at: string
          version: number
        }
        ComputedFields: never
        Insert: {
          activa?: boolean
          badge?: string
          caracteristicas?: string[]
          created_at?: string
          day_rates?: NonNullable<Json>
          descripcion?: string
          fotos?: string[]
          id: string
          max_personas: number
          nombre: string
          persona_adicional: number
          precio_pareja: number
          precios_personas?: NonNullable<Json>
          sort?: number
          unit_labels?: string[]
          units: number
          updated_at?: string
          version?: number
        }
        Update: {
          activa?: boolean
          badge?: string
          caracteristicas?: string[]
          created_at?: string
          day_rates?: NonNullable<Json>
          descripcion?: string
          fotos?: string[]
          id?: string
          max_personas?: number
          nombre?: string
          persona_adicional?: number
          precio_pareja?: number
          precios_personas?: NonNullable<Json>
          sort?: number
          unit_labels?: string[]
          units?: number
          updated_at?: string
          version?: number
        }
        Relationships: []
      }
      channel_calendars: {
        Row: {
          cabin_type_id: string
          created_at: string
          export_token: string
          id: string
          import_url: string | null
          label: string
          last_error: string
          last_event_count: number
          last_events_key: string | null
          last_fetched_at: string | null
          last_status: string | null
          last_synced_at: string | null
          sync_started_at: string | null
          unit: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          cabin_type_id: string
          created_at?: string
          export_token?: string
          id?: string
          import_url?: string | null
          label?: string
          last_error?: string
          last_event_count?: number
          last_events_key?: string | null
          last_fetched_at?: string | null
          last_status?: string | null
          last_synced_at?: string | null
          sync_started_at?: string | null
          unit: number
          updated_at?: string
        }
        Update: {
          cabin_type_id?: string
          created_at?: string
          export_token?: string
          id?: string
          import_url?: string | null
          label?: string
          last_error?: string
          last_event_count?: number
          last_events_key?: string | null
          last_fetched_at?: string | null
          last_status?: string | null
          last_synced_at?: string | null
          sync_started_at?: string | null
          unit?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "channel_calendars_cabin_type_id_fkey"
            columns: ["cabin_type_id"]
            isOneToOne: false
            referencedRelation: "cabin_types"
            referencedColumns: ["id"]
          },
        ]
      }
      channel_stays: {
        Row: {
          cabin_type_id: string
          calendar_id: string
          check_in: string
          check_out: string
          echo: boolean
          external_uid: string
          first_seen_at: string
          id: string
          removed_at: string | null
          reservation_code: string | null
          review_kind: string | null
          review_note: string
          reviewed_at: string | null
          summary: string
          unit: number
        }
        ComputedFields: never
        Insert: {
          cabin_type_id: string
          calendar_id: string
          check_in: string
          check_out: string
          echo?: boolean
          external_uid: string
          first_seen_at?: string
          id?: string
          removed_at?: string | null
          reservation_code?: string | null
          review_kind?: string | null
          review_note?: string
          reviewed_at?: string | null
          summary?: string
          unit: number
        }
        Update: {
          cabin_type_id?: string
          calendar_id?: string
          check_in?: string
          check_out?: string
          echo?: boolean
          external_uid?: string
          first_seen_at?: string
          id?: string
          removed_at?: string | null
          reservation_code?: string | null
          review_kind?: string | null
          review_note?: string
          reviewed_at?: string | null
          summary?: string
          unit?: number
        }
        Relationships: [
          {
            foreignKeyName: "channel_stays_cabin_type_id_fkey"
            columns: ["cabin_type_id"]
            isOneToOne: false
            referencedRelation: "cabin_types"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "channel_stays_calendar_id_fkey"
            columns: ["calendar_id"]
            isOneToOne: false
            referencedRelation: "channel_calendars"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "channel_stays_reservation_code_fkey"
            columns: ["reservation_code"]
            isOneToOne: false
            referencedRelation: "reservations"
            referencedColumns: ["code"]
          },
        ]
      }
      channel_sync_runs: {
        Row: {
          added: number
          calendar_id: string
          discarded: number
          error: string
          events: NonNullable<Json>
          id: number
          linked: number
          ok: boolean
          ran_at: string
          received: number
          removed: number
          reviews: number
        }
        ComputedFields: never
        Insert: {
          added?: number
          calendar_id: string
          discarded?: number
          error?: string
          events?: NonNullable<Json>
          id?: never
          linked?: number
          ok: boolean
          ran_at?: string
          received?: number
          removed?: number
          reviews?: number
        }
        Update: {
          added?: number
          calendar_id?: string
          discarded?: number
          error?: string
          events?: NonNullable<Json>
          id?: never
          linked?: number
          ok?: boolean
          ran_at?: string
          received?: number
          removed?: number
          reviews?: number
        }
        Relationships: [
          {
            foreignKeyName: "channel_sync_runs_calendar_id_fkey"
            columns: ["calendar_id"]
            isOneToOne: false
            referencedRelation: "channel_calendars"
            referencedColumns: ["id"]
          },
        ]
      }
      client_entries: {
        Row: {
          client_key: string
          client_op_id: string | null
          created_at: string
          created_by: string | null
          id: number
          kind: string
          reservation_code: string | null
          severity: string | null
          text: string
        }
        ComputedFields: never
        Insert: {
          client_key: string
          client_op_id?: string | null
          created_at?: string
          created_by?: string | null
          id?: never
          kind: string
          reservation_code?: string | null
          severity?: string | null
          text: string
        }
        Update: {
          client_key?: string
          client_op_id?: string | null
          created_at?: string
          created_by?: string | null
          id?: never
          kind?: string
          reservation_code?: string | null
          severity?: string | null
          text?: string
        }
        Relationships: [
          {
            foreignKeyName: "client_entries_client_key_fkey"
            columns: ["client_key"]
            isOneToOne: false
            referencedRelation: "client_profiles"
            referencedColumns: ["client_key"]
          },
          {
            foreignKeyName: "client_entries_reservation_code_fkey"
            columns: ["reservation_code"]
            isOneToOne: false
            referencedRelation: "reservations"
            referencedColumns: ["code"]
          },
        ]
      }
      client_profiles: {
        Row: {
          client_key: string
          created_at: string
          preferences: string
          rating: number | null
          summary: string
          tags: string[]
          trust: string
          updated_at: string
          version: number
        }
        ComputedFields: never
        Insert: {
          client_key: string
          created_at?: string
          preferences?: string
          rating?: number | null
          summary?: string
          tags?: string[]
          trust?: string
          updated_at?: string
          version?: number
        }
        Update: {
          client_key?: string
          created_at?: string
          preferences?: string
          rating?: number | null
          summary?: string
          tags?: string[]
          trust?: string
          updated_at?: string
          version?: number
        }
        Relationships: []
      }
      email_outbox: {
        Row: {
          attempts: number
          created_at: string
          created_by: string | null
          dedupe_key: string
          id: string
          kind: string
          last_error: string
          next_attempt_at: string
          payload: NonNullable<Json>
          provider_id: string | null
          reservation_code: string | null
          sent_at: string | null
          status: string
          subject: string
          to_email: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          attempts?: number
          created_at?: string
          created_by?: string | null
          dedupe_key: string
          id?: string
          kind: string
          last_error?: string
          next_attempt_at?: string
          payload?: NonNullable<Json>
          provider_id?: string | null
          reservation_code?: string | null
          sent_at?: string | null
          status?: string
          subject?: string
          to_email: string
          updated_at?: string
        }
        Update: {
          attempts?: number
          created_at?: string
          created_by?: string | null
          dedupe_key?: string
          id?: string
          kind?: string
          last_error?: string
          next_attempt_at?: string
          payload?: NonNullable<Json>
          provider_id?: string | null
          reservation_code?: string | null
          sent_at?: string | null
          status?: string
          subject?: string
          to_email?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "email_outbox_reservation_code_fkey"
            columns: ["reservation_code"]
            isOneToOne: false
            referencedRelation: "reservations"
            referencedColumns: ["code"]
          },
        ]
      }
      payment_proofs: {
        Row: {
          created_at: string
          file_name: string
          id: string
          mime: string
          note: string
          path: string
          reservation_code: string
          review_note: string
          reviewed_at: string | null
          reviewed_by: string | null
          size: number
          status: string
          version: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          file_name: string
          id?: string
          mime: string
          note?: string
          path: string
          reservation_code: string
          review_note?: string
          reviewed_at?: string | null
          reviewed_by?: string | null
          size: number
          status?: string
          version?: number
        }
        Update: {
          created_at?: string
          file_name?: string
          id?: string
          mime?: string
          note?: string
          path?: string
          reservation_code?: string
          review_note?: string
          reviewed_at?: string | null
          reviewed_by?: string | null
          size?: number
          status?: string
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: "payment_proofs_reservation_code_fkey"
            columns: ["reservation_code"]
            isOneToOne: false
            referencedRelation: "reservations"
            referencedColumns: ["code"]
          },
        ]
      }
      payments: {
        Row: {
          amount: number
          approved_at: string | null
          client_op_id: string | null
          created_at: string
          created_by: string | null
          currency: string
          expires_at: string | null
          id: string
          kind: Database["public"]["Enums"]["payment_kind"]
          method: string
          provider: string
          reference: string
          reservation_code: string
          status: Database["public"]["Enums"]["payment_status"]
          status_detail: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          amount: number
          approved_at?: string | null
          client_op_id?: string | null
          created_at?: string
          created_by?: string | null
          currency?: string
          expires_at?: string | null
          id?: string
          kind: Database["public"]["Enums"]["payment_kind"]
          method?: string
          provider: string
          reference: string
          reservation_code: string
          status?: Database["public"]["Enums"]["payment_status"]
          status_detail?: string
          updated_at?: string
        }
        Update: {
          amount?: number
          approved_at?: string | null
          client_op_id?: string | null
          created_at?: string
          created_by?: string | null
          currency?: string
          expires_at?: string | null
          id?: string
          kind?: Database["public"]["Enums"]["payment_kind"]
          method?: string
          provider?: string
          reference?: string
          reservation_code?: string
          status?: Database["public"]["Enums"]["payment_status"]
          status_detail?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "payments_reservation_code_fkey"
            columns: ["reservation_code"]
            isOneToOne: false
            referencedRelation: "reservations"
            referencedColumns: ["code"]
          },
        ]
      }
      push_subscriptions: {
        Row: {
          auth: string
          created_at: string
          device: string
          endpoint: string
          groups: string[]
          id: string
          last_success_at: string | null
          p256dh: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          auth: string
          created_at?: string
          device?: string
          endpoint: string
          groups?: string[]
          id?: string
          last_success_at?: string | null
          p256dh: string
          user_id: string
        }
        Update: {
          auth?: string
          created_at?: string
          device?: string
          endpoint?: string
          groups?: string[]
          id?: string
          last_success_at?: string | null
          p256dh?: string
          user_id?: string
        }
        Relationships: []
      }
      rate_seasons: {
        Row: {
          activa: boolean
          cabin_type_id: string
          created_at: string
          day_rates: NonNullable<Json>
          from_date: string
          id: string
          nombre: string
          persona_adicional: number
          precio_pareja: number
          precios_personas: NonNullable<Json>
          to_date: string
          updated_at: string
          version: number
        }
        ComputedFields: never
        Insert: {
          activa?: boolean
          cabin_type_id: string
          created_at?: string
          day_rates?: NonNullable<Json>
          from_date: string
          id?: string
          nombre: string
          persona_adicional: number
          precio_pareja: number
          precios_personas?: NonNullable<Json>
          to_date: string
          updated_at?: string
          version?: number
        }
        Update: {
          activa?: boolean
          cabin_type_id?: string
          created_at?: string
          day_rates?: NonNullable<Json>
          from_date?: string
          id?: string
          nombre?: string
          persona_adicional?: number
          precio_pareja?: number
          precios_personas?: NonNullable<Json>
          to_date?: string
          updated_at?: string
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: "rate_seasons_cabin_type_id_fkey"
            columns: ["cabin_type_id"]
            isOneToOne: false
            referencedRelation: "cabin_types"
            referencedColumns: ["id"]
          },
        ]
      }
      reservation_notes: {
        Row: {
          client_op_id: string | null
          created_at: string
          created_by: string | null
          id: number
          reservation_code: string
          text: string
        }
        ComputedFields: never
        Insert: {
          client_op_id?: string | null
          created_at?: string
          created_by?: string | null
          id?: never
          reservation_code: string
          text: string
        }
        Update: {
          client_op_id?: string | null
          created_at?: string
          created_by?: string | null
          id?: never
          reservation_code?: string
          text?: string
        }
        Relationships: [
          {
            foreignKeyName: "reservation_notes_reservation_code_fkey"
            columns: ["reservation_code"]
            isOneToOne: false
            referencedRelation: "reservations"
            referencedColumns: ["code"]
          },
        ]
      }
      reservations: {
        Row: {
          adults: number
          balance_paid_at: string | null
          cabin_type_id: string
          channel: string
          check_in: string
          check_out: string
          checked_in_at: string | null
          children: number
          client_key: string | null
          code: string
          commission: number
          companions: NonNullable<Json>
          consents: NonNullable<Json>
          created_at: string
          decoration: NonNullable<Json>
          deposit_due_at: string
          deposit_paid_at: string | null
          estimated_arrival: string
          external_ref: string | null
          group_code: string | null
          guest_city: string
          guest_doc_number: string
          guest_doc_type: string
          guest_email: string
          guest_full_name: string
          guest_phone: string
          idempotency_key: string | null
          live_key: string
          paid_amount: number
          pet: NonNullable<Json>
          quote: NonNullable<Json>
          source: string
          special_requests: string
          status: Database["public"]["Enums"]["reservation_status"]
          unit: number
          updated_at: string
          version: number
        }
        ComputedFields: never
        Insert: {
          adults: number
          balance_paid_at?: string | null
          cabin_type_id: string
          channel?: string
          check_in: string
          check_out: string
          checked_in_at?: string | null
          children?: number
          client_key?: never
          code: string
          commission?: number
          companions?: NonNullable<Json>
          consents: NonNullable<Json>
          created_at?: string
          decoration?: NonNullable<Json>
          deposit_due_at: string
          deposit_paid_at?: string | null
          estimated_arrival: string
          external_ref?: string | null
          group_code?: string | null
          guest_city: string
          guest_doc_number: string
          guest_doc_type: string
          guest_email: string
          guest_full_name: string
          guest_phone: string
          idempotency_key?: string | null
          live_key?: string
          paid_amount?: number
          pet?: NonNullable<Json>
          quote: NonNullable<Json>
          source?: string
          special_requests?: string
          status?: Database["public"]["Enums"]["reservation_status"]
          unit: number
          updated_at?: string
          version?: number
        }
        Update: {
          adults?: number
          balance_paid_at?: string | null
          cabin_type_id?: string
          channel?: string
          check_in?: string
          check_out?: string
          checked_in_at?: string | null
          children?: number
          client_key?: never
          code?: string
          commission?: number
          companions?: NonNullable<Json>
          consents?: NonNullable<Json>
          created_at?: string
          decoration?: NonNullable<Json>
          deposit_due_at?: string
          deposit_paid_at?: string | null
          estimated_arrival?: string
          external_ref?: string | null
          group_code?: string | null
          guest_city?: string
          guest_doc_number?: string
          guest_doc_type?: string
          guest_email?: string
          guest_full_name?: string
          guest_phone?: string
          idempotency_key?: string | null
          live_key?: string
          paid_amount?: number
          pet?: NonNullable<Json>
          quote?: NonNullable<Json>
          source?: string
          special_requests?: string
          status?: Database["public"]["Enums"]["reservation_status"]
          unit?: number
          updated_at?: string
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: "reservations_cabin_type_id_fkey"
            columns: ["cabin_type_id"]
            isOneToOne: false
            referencedRelation: "cabin_types"
            referencedColumns: ["id"]
          },
        ]
      }
      site_faqs: {
        Row: {
          answer: string
          created_at: string
          id: string
          question: string
          sort: number
          updated_at: string
          visible: boolean
        }
        ComputedFields: never
        Insert: {
          answer?: string
          created_at?: string
          id?: string
          question: string
          sort?: number
          updated_at?: string
          visible?: boolean
        }
        Update: {
          answer?: string
          created_at?: string
          id?: string
          question?: string
          sort?: number
          updated_at?: string
          visible?: boolean
        }
        Relationships: []
      }
      site_gallery: {
        Row: {
          alt: string
          created_at: string
          id: string
          path: string
          sort: number
          updated_at: string
          visible: boolean
        }
        ComputedFields: never
        Insert: {
          alt?: string
          created_at?: string
          id?: string
          path: string
          sort?: number
          updated_at?: string
          visible?: boolean
        }
        Update: {
          alt?: string
          created_at?: string
          id?: string
          path?: string
          sort?: number
          updated_at?: string
          visible?: boolean
        }
        Relationships: []
      }
      site_highlights: {
        Row: {
          created_at: string
          description: string
          id: string
          photo: string | null
          photo_alt: string
          section: string
          sort: number
          title: string
          updated_at: string
          visible: boolean
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          description?: string
          id?: string
          photo?: string | null
          photo_alt?: string
          section: string
          sort?: number
          title: string
          updated_at?: string
          visible?: boolean
        }
        Update: {
          created_at?: string
          description?: string
          id?: string
          photo?: string | null
          photo_alt?: string
          section?: string
          sort?: number
          title?: string
          updated_at?: string
          visible?: boolean
        }
        Relationships: []
      }
      site_menu_categories: {
        Row: {
          created_at: string
          description: string
          id: string
          name: string
          sort: number
          updated_at: string
          visible: boolean
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          description?: string
          id?: string
          name: string
          sort?: number
          updated_at?: string
          visible?: boolean
        }
        Update: {
          created_at?: string
          description?: string
          id?: string
          name?: string
          sort?: number
          updated_at?: string
          visible?: boolean
        }
        Relationships: []
      }
      site_menu_items: {
        Row: {
          category_id: string
          created_at: string
          description: string
          id: string
          name: string
          photo: string | null
          price: number
          sort: number
          updated_at: string
          visible: boolean
        }
        ComputedFields: never
        Insert: {
          category_id: string
          created_at?: string
          description?: string
          id?: string
          name: string
          photo?: string | null
          price: number
          sort?: number
          updated_at?: string
          visible?: boolean
        }
        Update: {
          category_id?: string
          created_at?: string
          description?: string
          id?: string
          name?: string
          photo?: string | null
          price?: number
          sort?: number
          updated_at?: string
          visible?: boolean
        }
        Relationships: [
          {
            foreignKeyName: "site_menu_items_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "site_menu_categories"
            referencedColumns: ["id"]
          },
        ]
      }
      site_photos: {
        Row: {
          path: string
          slot: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          path: string
          slot: string
          updated_at?: string
        }
        Update: {
          path?: string
          slot?: string
          updated_at?: string
        }
        Relationships: []
      }
      site_policies: {
        Row: {
          answer: string
          id: string
          question: string
          sort: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          answer: string
          id?: string
          question: string
          sort?: number
          updated_at?: string
        }
        Update: {
          answer?: string
          id?: string
          question?: string
          sort?: number
          updated_at?: string
        }
        Relationships: []
      }
      site_services: {
        Row: {
          created_at: string
          description: string
          icon: string
          id: string
          note: string
          sort: number
          title: string
          updated_at: string
          version: number
          visible: boolean
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          description?: string
          icon?: string
          id?: string
          note?: string
          sort?: number
          title: string
          updated_at?: string
          version?: number
          visible?: boolean
        }
        Update: {
          created_at?: string
          description?: string
          icon?: string
          id?: string
          note?: string
          sort?: number
          title?: string
          updated_at?: string
          version?: number
          visible?: boolean
        }
        Relationships: []
      }
      site_settings: {
        Row: {
          check_in_end: string
          check_in_start: string
          check_out_time: string
          content: NonNullable<Json>
          deposit_pct: number
          id: boolean
          phones: string[]
          rnt: string
          theme: NonNullable<Json>
          updated_at: string
          version: number
          whatsapp: string
        }
        ComputedFields: never
        Insert: {
          check_in_end: string
          check_in_start: string
          check_out_time: string
          content?: NonNullable<Json>
          deposit_pct?: number
          id?: boolean
          phones: string[]
          rnt?: string
          theme?: NonNullable<Json>
          updated_at?: string
          version?: number
          whatsapp: string
        }
        Update: {
          check_in_end?: string
          check_in_start?: string
          check_out_time?: string
          content?: NonNullable<Json>
          deposit_pct?: number
          id?: boolean
          phones?: string[]
          rnt?: string
          theme?: NonNullable<Json>
          updated_at?: string
          version?: number
          whatsapp?: string
        }
        Relationships: []
      }
      sync_changes: {
        Row: {
          changed_at: string
          collection: string
          op: string
          row_key: string
          seq: number
          tx: unknown
        }
        ComputedFields: never
        Insert: {
          changed_at?: string
          collection: string
          op: string
          row_key: string
          seq?: never
          tx?: unknown
        }
        Update: {
          changed_at?: string
          collection?: string
          op?: string
          row_key?: string
          seq?: never
          tx?: unknown
        }
        Relationships: []
      }
      sync_ops: {
        Row: {
          finished_at: string | null
          http_status: number | null
          op_id: string
          op_type: string
          started_at: string
          status: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          finished_at?: string | null
          http_status?: number | null
          op_id: string
          op_type?: string
          started_at?: string
          status?: string
          user_id: string
        }
        Update: {
          finished_at?: string | null
          http_status?: number | null
          op_id?: string
          op_type?: string
          started_at?: string
          status?: string
          user_id?: string
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      activity_diff: { Args: { p_new: Json; p_old: Json }; Returns: Json }
      activity_value: { Args: { p_key: string; p_value: Json }; Returns: Json }
      apply_approved_payment: {
        Args: { p_payment_id: string }
        Returns: string
      }
      apply_booking_email: {
        Args: {
          p_check_in?: string
          p_check_out?: string
          p_email?: string
          p_error?: string
          p_guest?: string
          p_kind?: string
          p_message_id: string
          p_phone?: string
          p_quiet: boolean
          p_received_at: string
          p_ref?: string
          p_total?: number
        }
        Returns: string
      }
      bump_unpaid: {
        Args: { p_from: string; p_to: string; p_type: string }
        Returns: undefined
      }
      complete_channel_stay: {
        Args: {
          p_adults: number
          p_arrival: string
          p_check_in?: string
          p_check_out?: string
          p_children: number
          p_code: string
          p_guest: Json
          p_notes: string
          p_quote: Json
          p_ref: string
          p_stay: string
        }
        Returns: string
      }
      enqueue_arrival_reminders: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      free_unit: {
        Args: {
          p_ci: string
          p_co: string
          p_ignore?: string
          p_prefer?: number
          p_taken?: string[]
          p_type: string
        }
        Returns: number
      }
      is_admin: { Args: Record<PropertyKey, never>; Returns: boolean }
      is_staff: { Args: Record<PropertyKey, never>; Returns: boolean }
      is_superadmin: { Args: Record<PropertyKey, never>; Returns: boolean }
      panel_role: { Args: Record<PropertyKey, never>; Returns: string }
      place_unpaid: {
        Args: {
          p_members: Database["public"]["Tables"]["reservations"]["Row"][]
          p_shift: number
        }
        Returns: number[]
      }
      purge_channel_sync_runs: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      purge_sync_log: { Args: Record<PropertyKey, never>; Returns: undefined }
      register_manual_payment: {
        Args: {
          p_amount?: number
          p_code: string
          p_kind: Database["public"]["Enums"]["payment_kind"]
          p_method?: string
          p_note?: string
          p_occurred_at?: string
          p_op_id?: string
        }
        Returns: Json
      }
      request_booking_mail_sync: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      request_channel_sync: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      request_email_dispatch: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      run_auto_checkouts: { Args: Record<PropertyKey, never>; Returns: number }
      run_payment_deadlines: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      sync_cursor: { Args: Record<PropertyKey, never>; Returns: string }
      sync_pull: { Args: { p_cursor: string; p_limit?: number }; Returns: Json }
    }
    Enums: {
      payment_kind: "deposit" | "balance" | "full"
      payment_status:
        | "initiated"
        | "pending"
        | "approved"
        | "declined"
        | "error"
        | "expired"
      reservation_status:
        | "pending_deposit"
        | "confirmed"
        | "cancelled"
        | "expired"
        | "rescheduled"
        | "checked_in"
        | "completed"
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
  graphql_public: {
    Enums: {},
  },
  public: {
    Enums: {
      payment_kind: ["deposit", "balance", "full"],
      payment_status: [
        "initiated",
        "pending",
        "approved",
        "declined",
        "error",
        "expired",
      ],
      reservation_status: [
        "pending_deposit",
        "confirmed",
        "cancelled",
        "expired",
        "rescheduled",
        "checked_in",
        "completed",
      ],
    },
  },
} as const

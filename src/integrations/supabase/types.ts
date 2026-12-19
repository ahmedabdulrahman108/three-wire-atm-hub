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
    PostgrestVersion: "17.1"
  }
  public: {
    Tables: {
      clients: {
        Row: {
          code: string
          contact_email: string
          created_at: string
          id: number
          name: string
          status: string
        }
        ComputedFields: never
        Insert: {
          code?: string
          contact_email?: string
          created_at?: string
          id?: number
          name: string
          status?: string
        }
        Update: {
          code?: string
          contact_email?: string
          created_at?: string
          id?: number
          name?: string
          status?: string
        }
        Relationships: []
      }
      locations: {
        Row: {
          created_at: string
          id: number
          inspectors: number
          main_area: string
          name: string
          status: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: number
          inspectors?: number
          main_area?: string
          name: string
          status?: string
        }
        Update: {
          created_at?: string
          id?: number
          inspectors?: number
          main_area?: string
          name?: string
          status?: string
        }
        Relationships: []
      }
      machine_absence_reasons: {
        Row: {
          cleared_on: string | null
          effective_date: string
          machine_id: number
          note: string
          reason: string
          updated_at: string
          updated_by: string | null
          updated_by_name: string
        }
        ComputedFields: never
        Insert: {
          cleared_on?: string | null
          effective_date?: string
          machine_id: number
          note?: string
          reason: string
          updated_at?: string
          updated_by?: string | null
          updated_by_name?: string
        }
        Update: {
          cleared_on?: string | null
          effective_date?: string
          machine_id?: number
          note?: string
          reason?: string
          updated_at?: string
          updated_by?: string | null
          updated_by_name?: string
        }
        Relationships: [
          {
            foreignKeyName: "machine_absence_reasons_machine_id_fkey"
            columns: ["machine_id"]
            isOneToOne: true
            referencedRelation: "machines"
            referencedColumns: ["id"]
          },
        ]
      }
      machines: {
        Row: {
          category: string
          client_id: number
          comments: string
          created_at: string
          id: number
          location_id: number
          name: string
          send_mail: boolean
          serial: string
          type: string
        }
        ComputedFields: never
        Insert: {
          category?: string
          client_id: number
          comments?: string
          created_at?: string
          id?: number
          location_id: number
          name: string
          send_mail?: boolean
          serial: string
          type?: string
        }
        Update: {
          category?: string
          client_id?: number
          comments?: string
          created_at?: string
          id?: number
          location_id?: number
          name?: string
          send_mail?: boolean
          serial?: string
          type?: string
        }
        Relationships: [
          {
            foreignKeyName: "machines_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "machines_location_id_fkey"
            columns: ["location_id"]
            isOneToOne: false
            referencedRelation: "locations"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          client_id: number | null
          created_at: string
          email: string
          email_notify: boolean
          full_name: string
          id: string
          status: string
          username: string
        }
        ComputedFields: never
        Insert: {
          client_id?: number | null
          created_at?: string
          email?: string
          email_notify?: boolean
          full_name?: string
          id: string
          status?: string
          username: string
        }
        Update: {
          client_id?: number | null
          created_at?: string
          email?: string
          email_notify?: boolean
          full_name?: string
          id?: string
          status?: string
          username?: string
        }
        Relationships: [
          {
            foreignKeyName: "profiles_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
        ]
      }
      user_bank_locations: {
        Row: {
          client_id: number
          location_id: number
          user_id: string
        }
        ComputedFields: never
        Insert: {
          client_id: number
          location_id: number
          user_id: string
        }
        Update: {
          client_id?: number
          location_id?: number
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_bank_locations_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "user_bank_locations_location_id_fkey"
            columns: ["location_id"]
            isOneToOne: false
            referencedRelation: "locations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "user_bank_locations_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      user_locations: {
        Row: {
          location_id: number
          user_id: string
        }
        ComputedFields: never
        Insert: {
          location_id: number
          user_id: string
        }
        Update: {
          location_id?: number
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_locations_location_id_fkey"
            columns: ["location_id"]
            isOneToOne: false
            referencedRelation: "locations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "user_locations_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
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
      visit_photos: {
        Row: {
          created_at: string
          id: string
          kind: string
          note: string
          slot: number | null
          storage_path: string
          uploaded_by: string | null
          visit_id: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          kind?: string
          note?: string
          slot?: number | null
          storage_path: string
          uploaded_by?: string | null
          visit_id: number
        }
        Update: {
          created_at?: string
          id?: string
          kind?: string
          note?: string
          slot?: number | null
          storage_path?: string
          uploaded_by?: string | null
          visit_id?: number
        }
        Relationships: [
          {
            foreignKeyName: "visit_photos_visit_id_fkey"
            columns: ["visit_id"]
            isOneToOne: false
            referencedRelation: "visits"
            referencedColumns: ["id"]
          },
        ]
      }
      visits: {
        Row: {
          category: Database["public"]["Enums"]["visit_category"]
          client_id: number
          confirmed_at: string | null
          created_at: string
          created_by: string | null
          created_by_name: string
          follow_up_comment: string
          id: number
          inspector: string
          location_id: number
          machine_id: number
          notes: string
          status: string
          verification_code: string
          verified_at: string | null
          visit_date: string
          visit_type: string
        }
        ComputedFields: never
        Insert: {
          category: Database["public"]["Enums"]["visit_category"]
          client_id: number
          confirmed_at?: string | null
          created_at?: string
          created_by?: string | null
          created_by_name?: string
          follow_up_comment?: string
          id?: number
          inspector?: string
          location_id: number
          machine_id: number
          notes?: string
          status?: string
          verification_code?: string
          verified_at?: string | null
          visit_date?: string
          visit_type?: string
        }
        Update: {
          category?: Database["public"]["Enums"]["visit_category"]
          client_id?: number
          confirmed_at?: string | null
          created_at?: string
          created_by?: string | null
          created_by_name?: string
          follow_up_comment?: string
          id?: number
          inspector?: string
          location_id?: number
          machine_id?: number
          notes?: string
          status?: string
          verification_code?: string
          verified_at?: string | null
          visit_date?: string
          visit_type?: string
        }
        Relationships: [
          {
            foreignKeyName: "visits_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "visits_location_id_fkey"
            columns: ["location_id"]
            isOneToOne: false
            referencedRelation: "locations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "visits_machine_id_fkey"
            columns: ["machine_id"]
            isOneToOne: false
            referencedRelation: "machines"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      can_access_bank: {
        Args: { _client_id: number; _user_id: string }
        Returns: boolean
      }
      can_access_bank_location: {
        Args: { _client_id: number; _location_id: number; _user_id: string }
        Returns: boolean
      }
      can_access_location: {
        Args: { _location_id: number; _user_id: string }
        Returns: boolean
      }
      can_manage: { Args: { _user_id: string }; Returns: boolean }
      can_view_photo_path: {
        Args: { _name: string; _user_id: string }
        Returns: boolean
      }
      can_view_visit: {
        Args: { _user_id: string; _visit_id: number }
        Returns: boolean
      }
      has_any_manager: { Args: Record<PropertyKey, never>; Returns: boolean }
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      is_reviewer: { Args: { _user_id: string }; Returns: boolean }
      is_staff: { Args: { _user_id: string }; Returns: boolean }
      set_user_bank_locations: {
        Args: { _assignments: Json; _user_id: string }
        Returns: undefined
      }
      user_client_id: { Args: { _user_id: string }; Returns: number }
      verify_visit: { Args: { _visit_id: number }; Returns: undefined }
      visits_monthly: {
        Args: { _year: number }
        Returns: {
          month: number
          visits: number
        }[]
      }
    }
    Enums: {
      app_role:
        | "operations_manager"
        | "team_leader"
        | "admin"
        | "bank"
        | "reviewer"
      visit_category: "cleaning" | "maintenance" | "rooms"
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
      app_role: [
        "operations_manager",
        "team_leader",
        "admin",
        "bank",
        "reviewer",
      ],
      visit_category: ["cleaning", "maintenance", "rooms"],
    },
  },
} as const

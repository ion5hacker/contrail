
export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: '17.1'
  }
  "public": {
          Tables: {
            "bookings": {
                  Row: {
                    "booked_at": string | null,"created_at": string,"document_id": string | null,"id": string,"issuing_airline": string | null,"owner_id": string,"pnr": string | null,"ticket_numbers": (string)[],"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "booked_at"?: string | null,"created_at"?: string,"document_id"?: string | null,"id"?: string,"issuing_airline"?: string | null,"owner_id"?: string,"pnr"?: string | null,"ticket_numbers"?: (string)[],"updated_at"?: string
                  }
                  Update: {
                    "booked_at"?: string | null,"created_at"?: string,"document_id"?: string | null,"id"?: string,"issuing_airline"?: string | null,"owner_id"?: string,"pnr"?: string | null,"ticket_numbers"?: (string)[],"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "bookings_document_id_fkey"
      columns: ["document_id"]
isOneToOne: false
      referencedRelation: "documents"
      referencedColumns: ["id"]
    }
                  ]
                },"companions": {
                  Row: {
                    "created_at": string,"id": string,"name": string,"name_normalized": string,"note": string | null,"owner_id": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"id"?: string,"name": string,"name_normalized": string,"note"?: string | null,"owner_id"?: string,"updated_at"?: string
                  }
                  Update: {
                    "created_at"?: string,"id"?: string,"name"?: string,"name_normalized"?: string,"note"?: string | null,"owner_id"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    
                  ]
                },"documents": {
                  Row: {
                    "created_at": string,"id": string,"original_name": string | null,"owner_id": string,"parser": string,"raw_json": Json | null,"sha256": string,"storage_path": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"id"?: string,"original_name"?: string | null,"owner_id"?: string,"parser"?: string,"raw_json"?: Json | null,"sha256": string,"storage_path": string
                  }
                  Update: {
                    "created_at"?: string,"id"?: string,"original_name"?: string | null,"owner_id"?: string,"parser"?: string,"raw_json"?: Json | null,"sha256"?: string,"storage_path"?: string
                  }
                  Relationships: [
                    
                  ]
                },"flight_companions": {
                  Row: {
                    "companion_id": string,"flight_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "companion_id": string,"flight_id": string
                  }
                  Update: {
                    "companion_id"?: string,"flight_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "flight_companions_companion_id_fkey"
      columns: ["companion_id"]
isOneToOne: false
      referencedRelation: "companions"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "flight_companions_flight_id_fkey"
      columns: ["flight_id"]
isOneToOne: false
      referencedRelation: "flights"
      referencedColumns: ["id"]
    }
                  ]
                },"flights": {
                  Row: {
                    "aircraft": string | null,"arr_iata": string,"arr_local": string | null,"arr_tz": string | null,"booking_id": string | null,"cabin": string,"created_at": string,"dep_iata": string,"dep_local": string,"dep_tz": string | null,"distance_km": number | null,"duration_min": number | null,"fare_class": string | null,"id": string,"loyalty_program_id": string | null,"marketing_airline": string,"marketing_flight_no": string,"miles_amount": number | null,"miles_status": string,"notes": string | null,"operating_airline": string | null,"operating_flight_no": string | null,"owner_id": string,"seat": string | null,"status": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "aircraft"?: string | null,"arr_iata": string,"arr_local"?: string | null,"arr_tz"?: string | null,"booking_id"?: string | null,"cabin"?: string,"created_at"?: string,"dep_iata": string,"dep_local": string,"dep_tz"?: string | null,"distance_km"?: number | null,"duration_min"?: number | null,"fare_class"?: string | null,"id"?: string,"loyalty_program_id"?: string | null,"marketing_airline": string,"marketing_flight_no": string,"miles_amount"?: number | null,"miles_status"?: string,"notes"?: string | null,"operating_airline"?: string | null,"operating_flight_no"?: string | null,"owner_id"?: string,"seat"?: string | null,"status"?: string,"updated_at"?: string
                  }
                  Update: {
                    "aircraft"?: string | null,"arr_iata"?: string,"arr_local"?: string | null,"arr_tz"?: string | null,"booking_id"?: string | null,"cabin"?: string,"created_at"?: string,"dep_iata"?: string,"dep_local"?: string,"dep_tz"?: string | null,"distance_km"?: number | null,"duration_min"?: number | null,"fare_class"?: string | null,"id"?: string,"loyalty_program_id"?: string | null,"marketing_airline"?: string,"marketing_flight_no"?: string,"miles_amount"?: number | null,"miles_status"?: string,"notes"?: string | null,"operating_airline"?: string | null,"operating_flight_no"?: string | null,"owner_id"?: string,"seat"?: string | null,"status"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "flights_booking_id_fkey"
      columns: ["booking_id"]
isOneToOne: false
      referencedRelation: "bookings"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "flights_loyalty_program_id_fkey"
      columns: ["loyalty_program_id"]
isOneToOne: false
      referencedRelation: "loyalty_programs"
      referencedColumns: ["id"]
    }
                  ]
                },"loyalty_programs": {
                  Row: {
                    "airline_iata": string | null,"alliance": string | null,"claim_window_days": number,"color": string | null,"created_at": string,"id": string,"name": string,"owner_id": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "airline_iata"?: string | null,"alliance"?: string | null,"claim_window_days"?: number,"color"?: string | null,"created_at"?: string,"id"?: string,"name": string,"owner_id"?: string,"updated_at"?: string
                  }
                  Update: {
                    "airline_iata"?: string | null,"alliance"?: string | null,"claim_window_days"?: number,"color"?: string | null,"created_at"?: string,"id"?: string,"name"?: string,"owner_id"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    
                  ]
                },"parse_usage": {
                  Row: {
                    "count": number,"day": string,"owner_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "count"?: number,"day"?: string,"owner_id": string
                  }
                  Update: {
                    "count"?: number,"day"?: string,"owner_id"?: string
                  }
                  Relationships: [
                    
                  ]
                },"profiles": {
                  Row: {
                    "ai_parsing_enabled": boolean,"created_at": string,"display_name": string,"distance_unit": string,"home_airport": string | null,"id": string,"locale": string,"passport_name_latin": string | null,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "ai_parsing_enabled"?: boolean,"created_at"?: string,"display_name"?: string,"distance_unit"?: string,"home_airport"?: string | null,"id": string,"locale"?: string,"passport_name_latin"?: string | null,"updated_at"?: string
                  }
                  Update: {
                    "ai_parsing_enabled"?: boolean,"created_at"?: string,"display_name"?: string,"distance_unit"?: string,"home_airport"?: string | null,"id"?: string,"locale"?: string,"passport_name_latin"?: string | null,"updated_at"?: string
                  }
                  Relationships: [
                    
                  ]
                }
          }
          Views: {
            [_ in never]: never
          }
          Functions: {
            "bump_parse_usage":
{ Args: { "max_per_day": number }; Returns: boolean
                           },
"import_booking":
{ Args: { "p": Json }; Returns: (string)[]
                           },
"ping":
{ Args: Record<PropertyKey, never>; Returns: string
                           }
          }
          Enums: {
            [_ in never]: never
          }
          CompositeTypes: {
            [_ in never]: never
          }
        }
}

type DatabaseWithoutInternals = Omit<Database, '__InternalSupabase'>

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
  ? (DefaultSchema["Tables"] & DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
      Row: infer R
    }
    ? R
    : never
  : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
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
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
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
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never = never
> = DefaultSchemaEnumNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
  ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
  : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never = never
> = PublicCompositeTypeNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
  ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
  : never

export const Constants = {
  "public": {
          Enums: {
            
          }
        }
} as const

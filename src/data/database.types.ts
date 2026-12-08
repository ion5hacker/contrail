// Временно написано вручную по миграциям; supabase.yml перезапишет сгенерированной версией.
export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

type Table<Row, Required extends keyof Row> = {
  Row: Row;
  Insert: Pick<Row, Required> & Partial<Omit<Row, Required>>;
  Update: Partial<Row>;
  Relationships: [];
};

export type Database = {
  public: {
    Tables: {
      profiles: Table<
        {
          id: string;
          display_name: string;
          passport_name_latin: string | null;
          locale: "ru" | "en" | "ja";
          home_airport: string | null;
          distance_unit: "km" | "mi";
          ai_parsing_enabled: boolean;
          created_at: string;
          updated_at: string;
        },
        "id"
      >;
      loyalty_programs: Table<
        {
          id: string;
          owner_id: string;
          name: string;
          airline_iata: string | null;
          alliance: string | null;
          claim_window_days: number;
          color: string | null;
          created_at: string;
          updated_at: string;
        },
        "name"
      >;
      companions: Table<
        {
          id: string;
          owner_id: string;
          name: string;
          name_normalized: string;
          note: string | null;
          created_at: string;
          updated_at: string;
        },
        "name" | "name_normalized"
      >;
      documents: Table<
        {
          id: string;
          owner_id: string;
          storage_path: string;
          original_name: string | null;
          sha256: string;
          parser: "ai" | "heuristic" | "manual";
          raw_json: Json | null;
          created_at: string;
        },
        "storage_path" | "sha256"
      >;
      bookings: Table<
        {
          id: string;
          owner_id: string;
          document_id: string | null;
          pnr: string | null;
          ticket_numbers: string[];
          issuing_airline: string | null;
          booked_at: string | null;
          created_at: string;
          updated_at: string;
        },
        never
      >;
      flights: Table<
        {
          id: string;
          owner_id: string;
          booking_id: string | null;
          dep_iata: string;
          arr_iata: string;
          dep_local: string;
          arr_local: string | null;
          dep_tz: string | null;
          arr_tz: string | null;
          marketing_airline: string;
          marketing_flight_no: string;
          operating_airline: string | null;
          operating_flight_no: string | null;
          cabin: "economy" | "premium" | "business" | "first";
          fare_class: string | null;
          seat: string | null;
          aircraft: string | null;
          status: "planned" | "flown" | "cancelled";
          distance_km: number | null;
          duration_min: number | null;
          notes: string | null;
          miles_status: "none" | "not_claimed" | "claimed" | "credited";
          miles_amount: number | null;
          loyalty_program_id: string | null;
          created_at: string;
          updated_at: string;
        },
        "dep_iata" | "arr_iata" | "dep_local" | "marketing_airline" | "marketing_flight_no"
      >;
      flight_companions: Table<
        { flight_id: string; companion_id: string },
        "flight_id" | "companion_id"
      >;
    };
    Views: Record<string, never>;
    Functions: { ping: { Args: Record<string, never>; Returns: string } };
    Enums: Record<string, never>;
    CompositeTypes: Record<string, never>;
  };
};

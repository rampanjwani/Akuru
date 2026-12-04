import { NextResponse } from "next/server";
import { getSupabaseClient } from "@/backend/config/db";
import { getEnvDiagnostics } from "@/backend/config/env";

export async function GET() {
  const env = getEnvDiagnostics();
  const supabaseClient = getSupabaseClient();

  let supabase: "connected" | "not_configured" | "error" = "not_configured";
  let supabaseError: string | undefined;

  if (supabaseClient) {
    try {
      const { error } = await supabaseClient
        .from("sessions")
        .select("id")
        .limit(1);
      if (error && error.code !== "PGRST116") {
        // PGRST205 / relation missing means connected to Postgres, schema not yet applied
        if (
          error.code === "PGRST205" ||
          error.message.includes("Could not find the table")
        ) {
          supabase = "connected";
          supabaseError = "Schema not applied yet (run supabase/schema.sql)";
        } else {
          supabase = "error";
          supabaseError = error.message;
        }
      } else {
        supabase = "connected";
      }
    } catch (err) {
      supabase = "error";
      supabaseError = err instanceof Error ? err.message : "Unknown error";
    }
  }

  return NextResponse.json({
    status: "ok",
    timestamp: new Date().toISOString(),
    env,
    supabase,
    ...(supabaseError ? { supabaseError } : {}),
  });
}

import { z } from "zod";

const envSchema = z.object({
  DATABASE_URL: z.string().optional().default(""),
  NEXT_PUBLIC_SUPABASE_URL: z.string().optional().default(""),
  NEXT_PUBLIC_SUPABASE_ANON_KEY: z.string().optional().default(""),
  SUPABASE_SERVICE_ROLE_KEY: z.string().optional().default(""),
  SUPABASE_STORAGE_BUCKET: z.string().optional().default("Akuro"),

  TRIGGER_PROJECT_REF: z.string().optional().default(""),
  TRIGGER_SECRET_KEY: z.string().optional().default(""),

  GEMINI_API_KEY: z.string().optional().default(""),
  GEMINI_MODEL: z.string().optional().default("gemini-3.5-flash"),
  GROQ_API_KEY: z.string().optional().default(""),

  CARTESIA_API_KEY: z.string().optional().default(""),
  CARTESIA_VOICE_ID: z.string().optional().default(""),
  CARTESIA_MODEL_ID: z.string().optional().default("sonic-3.6"),

  LORDICON_API_TOKEN: z.string().optional().default(""),
  RECRAFT_API_KEY: z.string().optional().default(""),
});

export type AppEnv = z.infer<typeof envSchema>;

/**
 * Loads and parses environment variables without throwing when optional keys are blank.
 */
export function getEnv(): AppEnv {
  const parsed = envSchema.safeParse(process.env);
  if (!parsed.success) {
    return envSchema.parse({});
  }
  return parsed.data;
}

/**
 * Returns boolean presence flags for key services (safe to expose in /api/health).
 */
export function getEnvDiagnostics() {
  const env = getEnv();
  return {
    supabaseUrl: Boolean(env.NEXT_PUBLIC_SUPABASE_URL),
    supabaseAnonKey: Boolean(env.NEXT_PUBLIC_SUPABASE_ANON_KEY),
    supabaseServiceRoleKey: Boolean(env.SUPABASE_SERVICE_ROLE_KEY),
    databaseUrl: Boolean(env.DATABASE_URL),
    triggerProjectRef: Boolean(env.TRIGGER_PROJECT_REF),
    triggerSecretKey: Boolean(env.TRIGGER_SECRET_KEY),
    geminiApiKey: Boolean(env.GEMINI_API_KEY),
    groqApiKey: Boolean(env.GROQ_API_KEY),
    cartesiaApiKey: Boolean(env.CARTESIA_API_KEY),
    lordiconApiToken: Boolean(env.LORDICON_API_TOKEN),
    recraftApiKey: Boolean(env.RECRAFT_API_KEY),
  };
}

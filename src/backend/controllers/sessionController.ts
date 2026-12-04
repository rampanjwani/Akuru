import { tasks } from "@trigger.dev/sdk";
import { getSupabaseAdminClient } from "@/backend/config/db";
import { getEnv } from "@/backend/config/env";

const MAX_PDF_BYTES = 25 * 1024 * 1024; // 25 MB

export class ControllerError extends Error {
  constructor(
    message: string,
    public statusCode = 400,
    public details?: unknown,
  ) {
    super(message);
    this.name = "ControllerError";
  }
}

export async function createSessionFromPdf(file: File) {
  if (!file) {
    throw new ControllerError("No PDF file provided", 400);
  }
  const isPdf =
    file.type === "application/pdf" ||
    file.name.toLowerCase().endsWith(".pdf");
  if (!isPdf) {
    throw new ControllerError("Only PDF files are supported in V0.1", 400);
  }
  if (file.size <= 0) {
    throw new ControllerError("Uploaded PDF is empty", 400);
  }
  if (file.size > MAX_PDF_BYTES) {
    throw new ControllerError("PDF exceeds 25 MB prototype limit", 413);
  }

  const supabase = getSupabaseAdminClient();
  if (!supabase) {
    throw new ControllerError(
      "Supabase admin client is not configured",
      500,
    );
  }

  const env = getEnv();
  const bucket = env.SUPABASE_STORAGE_BUCKET || "Akuro";

  // 1. Create initial session row
  const { data: created, error: insertErr } = await supabase
    .from("sessions")
    .insert({
      pdf_filename: file.name,
      pdf_storage_path: "",
      status: "uploading",
    })
    .select("id")
    .single();

  if (insertErr || !created) {
    throw new ControllerError(
      "Failed to create session record",
      500,
      insertErr?.message,
    );
  }

  const sessionId = created.id as string;
  const storagePath = `sessions/${sessionId}/source.pdf`;

  try {
    const arrayBuffer = await file.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);

    const { error: uploadErr } = await supabase.storage
      .from(bucket)
      .upload(storagePath, buffer, {
        contentType: "application/pdf",
        upsert: true,
      });

    if (uploadErr) {
      await supabase
        .from("sessions")
        .update({ status: "failed", error_message: uploadErr.message })
        .eq("id", sessionId);
      throw new ControllerError(
        "Failed to upload PDF to Supabase Storage",
        500,
        uploadErr.message,
      );
    }

    const { error: updateErr } = await supabase
      .from("sessions")
      .update({
        pdf_storage_path: storagePath,
        status: "queued",
        updated_at: new Date().toISOString(),
      })
      .eq("id", sessionId);

    if (updateErr) {
      throw new ControllerError(
        "Failed to update session status",
        500,
        updateErr.message,
      );
    }

    await tasks.trigger("process-pdf", { sessionId });

    return { sessionId, status: "queued" as const };
  } catch (err) {
    if (err instanceof ControllerError) throw err;
    const msg = err instanceof Error ? err.message : "Unknown error";
    await supabase
      .from("sessions")
      .update({ status: "failed", error_message: msg })
      .eq("id", sessionId);
    throw new ControllerError("Failed to start PDF processing", 500, msg);
  }
}

export async function getSessionDetail(sessionId: string) {
  const supabase = getSupabaseAdminClient();
  if (!supabase) {
    throw new ControllerError("Supabase admin client is not configured", 500);
  }

  const { data: session, error: sessErr } = await supabase
    .from("sessions")
    .select("*")
    .eq("id", sessionId)
    .single();

  if (sessErr || !session) {
    throw new ControllerError("Session not found", 404);
  }

  const { data: akus, error: akuErr } = await supabase
    .from("akus")
    .select("*")
    .eq("session_id", sessionId)
    .order("aku_index", { ascending: true });

  if (akuErr) {
    throw new ControllerError("Failed to fetch AKUs", 500, akuErr.message);
  }

  const { data: videos, error: vidErr } = await supabase
    .from("videos")
    .select("*")
    .eq("session_id", sessionId)
    .order("video_index", { ascending: true });

  if (vidErr) {
    throw new ControllerError("Failed to fetch videos", 500, vidErr.message);
  }

  const totalAkus = akus?.length ?? 0;
  const coveredSet = new Set<number>();
  for (const video of videos ?? []) {
    const indices = Array.isArray(video.aku_indices) ? video.aku_indices : [];
    for (const idx of indices) {
      if (typeof idx === "number") coveredSet.add(idx);
    }
  }

  const mappedAkus = coveredSet.size;
  const coveragePercent =
    totalAkus > 0 ? Math.round((mappedAkus / totalAkus) * 100) : 0;

  return {
    session,
    akus: akus ?? [],
    videos: videos ?? [],
    coverage: {
      totalAkus,
      mappedAkus,
      coveragePercent,
    },
  };
}

export async function retryVideoGeneration(videoId: string) {
  const supabase = getSupabaseAdminClient();
  if (!supabase) {
    throw new ControllerError("Supabase admin client is not configured", 500);
  }

  const { data: video, error: findErr } = await supabase
    .from("videos")
    .select("id, session_id")
    .eq("id", videoId)
    .single();

  if (findErr || !video) {
    throw new ControllerError("Video not found", 404);
  }

  const { error: updErr } = await supabase
    .from("videos")
    .update({
      status: "queued",
      error_message: null,
      updated_at: new Date().toISOString(),
    })
    .eq("id", videoId);

  if (updErr) {
    throw new ControllerError("Failed to reset video status", 500, updErr.message);
  }

  await tasks.trigger("generate-video", {
    videoId: video.id,
    sessionId: video.session_id,
  });

  return { videoId: video.id, status: "queued" as const };
}

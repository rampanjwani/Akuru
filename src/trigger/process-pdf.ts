import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { task } from "@trigger.dev/sdk";
import { getSupabaseAdminClient } from "@/backend/config/db";
import { getEnv } from "@/backend/config/env";
import { extractAkusFromPdf, planCurriculum } from "@/backend/services/gemini";
import { generateVideoTask } from "@/trigger/generate-video";

export const processPdfTask = task({
  id: "process-pdf",
  maxDuration: 300,
  run: async (payload: { sessionId: string }) => {
    const { sessionId } = payload;
    const supabase = getSupabaseAdminClient();
    if (!supabase) {
      throw new Error("Supabase admin client is not configured");
    }

    const bucket = getEnv().SUPABASE_STORAGE_BUCKET || "Akuro";
    const tmpDir = path.join(os.tmpdir(), `akuru-pdf-${sessionId}`);
    const localPdfPath = path.join(tmpDir, "source.pdf");

    try {
      await supabase
        .from("sessions")
        .update({ status: "extracting", updated_at: new Date().toISOString() })
        .eq("id", sessionId);

      const { data: session, error: sessErr } = await supabase
        .from("sessions")
        .select("*")
        .eq("id", sessionId)
        .single();

      if (sessErr || !session) {
        throw new Error(`Session ${sessionId} not found`);
      }

      const { data: fileBlob, error: dlErr } = await supabase.storage
        .from(bucket)
        .download(session.pdf_storage_path as string);

      if (dlErr || !fileBlob) {
        throw new Error(
          `Failed to download PDF from storage: ${dlErr?.message ?? "empty"}`,
        );
      }

      await fs.mkdir(tmpDir, { recursive: true });
      const pdfBuf = Buffer.from(await fileBlob.arrayBuffer());
      await fs.writeFile(localPdfPath, pdfBuf);

      // Pass 1: Lossless Native PDF Extraction
      const extraction = await extractAkusFromPdf(localPdfPath);

      await supabase
        .from("sessions")
        .update({
          document_title: extraction.document_title,
          terminology_registry: extraction.terminology_registry,
          terminology_json: extraction.terminology_registry,
          status: "planning",
          updated_at: new Date().toISOString(),
        })
        .eq("id", sessionId);

      // Insert AKUs
      const akuRows = extraction.akus.map((aku) => ({
        session_id: sessionId,
        aku_index: aku.aku_index,
        aku_code: `AKU-${String(aku.aku_index).padStart(2, "0")}`,
        title: aku.title,
        category: aku.concept_type,
        concept_type: aku.concept_type,
        core_explanation: aku.core_explanation,
        verbatim_terms: aku.verbatim_terms,
        source_pages: aku.source_pages,
        source_pages_json: aku.source_pages,
        has_diagram_blueprint: aku.has_diagram_blueprint,
        diagram_description: aku.diagram_description ?? null,
        content_json: {
          core_explanation: aku.core_explanation,
          verbatim_terms: aku.verbatim_terms,
          diagram_description: aku.diagram_description ?? null,
        },
      }));

      const { error: akuInsertErr } = await supabase
        .from("akus")
        .insert(akuRows);

      if (akuInsertErr) {
        throw new Error(`Failed to insert AKUs: ${akuInsertErr.message}`);
      }

      // Pass 2: Curriculum & Reel Planner (with 100% coverage gate)
      const plan = await planCurriculum(extraction);

      const videoRows = plan.videos.map((v) => ({
        session_id: sessionId,
        video_index: v.video_index,
        order_index: v.video_index,
        title: v.title,
        hook_idea: v.hook_idea,
        hook_text: v.hook_idea,
        target_duration_sec: v.target_duration_sec,
        aku_indices: v.aku_indices,
        visual_blueprint: v.visual_blueprint,
        status: "planned",
      }));

      const { data: insertedVideos, error: vidInsertErr } = await supabase
        .from("videos")
        .insert(videoRows)
        .select("id, video_index")
        .order("video_index", { ascending: true });

      if (vidInsertErr || !insertedVideos || insertedVideos.length === 0) {
        throw new Error(
          `Failed to insert planned videos: ${vidInsertErr?.message ?? "empty"}`,
        );
      }

      await supabase
        .from("sessions")
        .update({
          total_videos: insertedVideos.length,
          status: "generating",
          updated_at: new Date().toISOString(),
        })
        .eq("id", sessionId);

      // Progressive Fan-Out: Trigger Video #1 first, then batch-trigger Videos #2..N
      const [firstVideo, ...restVideos] = insertedVideos;
      if (firstVideo) {
        await generateVideoTask.trigger({
          videoId: firstVideo.id as string,
          sessionId,
        });
      }

      if (restVideos.length > 0) {
        await generateVideoTask.batchTrigger(
          restVideos.map((v) => ({
            payload: {
              videoId: v.id as string,
              sessionId,
            },
          })),
        );
      }

      return {
        sessionId,
        documentTitle: extraction.document_title,
        totalAkus: extraction.akus.length,
        totalVideos: insertedVideos.length,
      };
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      await supabase
        .from("sessions")
        .update({
          status: "failed",
          error_message: msg,
          updated_at: new Date().toISOString(),
        })
        .eq("id", sessionId);
      throw err;
    } finally {
      await fs.rm(tmpDir, { recursive: true, force: true }).catch(() => undefined);
    }
  },
});

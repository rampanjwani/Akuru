import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { task } from "@trigger.dev/sdk";
import { getSupabaseAdminClient } from "@/backend/config/db";
import { getEnv } from "@/backend/config/env";
import type {
  AkuExtraction,
  PlannedVideo,
  TerminologyItem,
} from "@/backend/models/schemas";
import { resolveAssetManifest } from "@/backend/services/assetResolver";
import { synthesizeNarration } from "@/backend/services/cartesia";
import {
  generateHyperframesScene,
  generateReelScript,
} from "@/backend/services/gemini";
import { qaAndRenderHyperframes } from "@/backend/services/hyperframesRenderer";

async function updateSessionCompletionStatus(sessionId: string) {
  const supabase = getSupabaseAdminClient();
  if (!supabase) return;

  const { data: videos } = await supabase
    .from("videos")
    .select("status")
    .eq("session_id", sessionId);

  if (!videos || videos.length === 0) return;

  const terminal = new Set(["ready", "failed"]);
  const allDone = videos.every((v) => terminal.has(v.status as string));
  if (!allDone) return;

  const anyFailed = videos.some((v) => v.status === "failed");
  const anyReady = videos.some((v) => v.status === "ready");
  const nextStatus = anyReady ? (anyFailed ? "partial" : "completed") : "failed";

  await supabase
    .from("sessions")
    .update({ status: nextStatus, updated_at: new Date().toISOString() })
    .eq("id", sessionId);
}

export const generateVideoTask = task({
  id: "generate-video",
  maxDuration: 900,
  queue: {
    name: "video-render-queue",
    concurrencyLimit: 2,
  },
  run: async (payload: { videoId: string; sessionId: string }) => {
    const { videoId, sessionId } = payload;
    const supabase = getSupabaseAdminClient();
    if (!supabase) {
      throw new Error("Supabase admin client is not configured");
    }

    const bucket = getEnv().SUPABASE_STORAGE_BUCKET || "Akuro";
    const workDir = path.join(os.tmpdir(), `akuru-render-${videoId}-${Date.now()}`);

    try {
      await fs.mkdir(workDir, { recursive: true });

      const { data: videoRow, error: vidErr } = await supabase
        .from("videos")
        .select("*")
        .eq("id", videoId)
        .single();

      if (vidErr || !videoRow) {
        throw new Error(`Video ${videoId} not found`);
      }

      const { data: sessionRow, error: sessErr } = await supabase
        .from("sessions")
        .select("terminology_registry")
        .eq("id", sessionId)
        .single();

      if (sessErr || !sessionRow) {
        throw new Error(`Session ${sessionId} not found`);
      }

      const { data: akuRows } = await supabase
        .from("akus")
        .select("*")
        .eq("session_id", sessionId)
        .order("aku_index", { ascending: true });

      const videoAkuIndices: number[] = Array.isArray(videoRow.aku_indices)
        ? videoRow.aku_indices
        : [];

      const relevantAkus: AkuExtraction[] = (akuRows ?? [])
        .filter((a) => videoAkuIndices.includes(a.aku_index as number))
        .map((a) => ({
          aku_index: a.aku_index as number,
          title: a.title as string,
          concept_type: (a.concept_type ?? "definition") as AkuExtraction["concept_type"],
          core_explanation: (a.core_explanation ?? "") as string,
          verbatim_terms: Array.isArray(a.verbatim_terms) ? a.verbatim_terms : [],
          source_pages: Array.isArray(a.source_pages) ? a.source_pages : [],
          has_diagram_blueprint: Boolean(a.has_diagram_blueprint),
          diagram_description: (a.diagram_description as string | null) ?? null,
        }));

      const plannedVideo: PlannedVideo = {
        video_index: (videoRow.video_index ?? videoRow.order_index ?? 1) as number,
        title: videoRow.title as string,
        hook_idea: (videoRow.hook_idea ?? videoRow.hook_text ?? "") as string,
        target_duration_sec: (videoRow.target_duration_sec ?? 40) as number,
        aku_indices: videoAkuIndices.length > 0 ? videoAkuIndices : [1],
        visual_blueprint: (videoRow.visual_blueprint ?? "") as string,
      };

      const terminology = (
        Array.isArray(sessionRow.terminology_registry)
          ? sessionRow.terminology_registry
          : []
      ) as TerminologyItem[];

      // Pass 3: Script & Choreography
      await supabase
        .from("videos")
        .update({ status: "scripting", updated_at: new Date().toISOString() })
        .eq("id", videoId);

      const script = await generateReelScript({
        video: plannedVideo,
        akus: relevantAkus,
        terminology,
      });

      // Pass 4: Cartesia Narration & Word Timestamps
      await supabase
        .from("videos")
        .update({
          status: "voicing",
          script_json: script,
          updated_at: new Date().toISOString(),
        })
        .eq("id", videoId);

      const narration = await synthesizeNarration(script.narration, workDir);

      // Upload narration MP3 to Supabase Storage
      const audioStoragePath = `sessions/${sessionId}/videos/${plannedVideo.video_index}/audio.mp3`;
      const audioBuf = await fs.readFile(narration.audioPath);
      await supabase.storage.from(bucket).upload(audioStoragePath, audioBuf, {
        contentType: "audio/mpeg",
        upsert: true,
      });
      const { data: audioPub } = supabase.storage
        .from(bucket)
        .getPublicUrl(audioStoragePath);

      await supabase
        .from("videos")
        .update({
          audio_url: audioPub.publicUrl,
          word_timestamps: narration.wordTimestamps,
          duration_sec: narration.durationSec,
          duration_seconds: narration.durationSec,
          updated_at: new Date().toISOString(),
        })
        .eq("id", videoId);

      // Pass 5: Ephemeral Asset Resolution
      const resolvedAssets = await resolveAssetManifest(script.asset_manifest);

      // Pass 6: HyperFrames HTML/GSAP/Lottie Scene Authoring
      await supabase
        .from("videos")
        .update({ status: "rendering", updated_at: new Date().toISOString() })
        .eq("id", videoId);

      const initialHtml = await generateHyperframesScene({
        videoTitle: plannedVideo.title,
        script,
        durationSec: narration.durationSec,
        wordTimestamps: narration.wordTimestamps,
        resolvedAssets,
      });

      // Pass 7 & 8: QA Loop + Final MP4 Render
      await supabase
        .from("videos")
        .update({ status: "qa", updated_at: new Date().toISOString() })
        .eq("id", videoId);

      const render = await qaAndRenderHyperframes({
        workDir,
        initialHtml,
        audioPath: narration.audioPath,
        durationSec: narration.durationSec,
        videoTitle: plannedVideo.title,
      });

      // Upload final MP4 to Supabase Storage
      const mp4StoragePath = `sessions/${sessionId}/videos/${plannedVideo.video_index}.mp4`;
      const mp4Buf = await fs.readFile(render.mp4Path);
      const { error: mp4UpErr } = await supabase.storage
        .from(bucket)
        .upload(mp4StoragePath, mp4Buf, {
          contentType: "video/mp4",
          upsert: true,
        });

      if (mp4UpErr) {
        throw new Error(`Failed to upload MP4: ${mp4UpErr.message}`);
      }

      const { data: mp4Pub } = supabase.storage
        .from(bucket)
        .getPublicUrl(mp4StoragePath);

      await supabase
        .from("videos")
        .update({
          status: "ready",
          video_url: mp4Pub.publicUrl,
          duration_sec: render.durationSec,
          duration_seconds: render.durationSec,
          qa_notes: render.qaNotes,
          qa_report_json: render.qaNotes,
          updated_at: new Date().toISOString(),
        })
        .eq("id", videoId);

      await updateSessionCompletionStatus(sessionId);

      return {
        videoId,
        videoUrl: mp4Pub.publicUrl,
        durationSec: render.durationSec,
        qaNotes: render.qaNotes,
      };
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      await supabase
        .from("videos")
        .update({
          status: "failed",
          error_message: msg,
          updated_at: new Date().toISOString(),
        })
        .eq("id", videoId);
      await updateSessionCompletionStatus(sessionId);
      throw err;
    } finally {
      await fs.rm(workDir, { recursive: true, force: true }).catch(() => undefined);
    }
  },
});

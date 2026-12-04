import { execFile } from "node:child_process";
import fs from "node:fs/promises";
import path from "node:path";
import { promisify } from "node:util";
import { Cartesia } from "@cartesia/cartesia-js";
import { getEnv } from "@/backend/config/env";
import type { WordTimestamp } from "@/backend/models/schemas";

const execFileAsync = promisify(execFile);

export interface NarrationResult {
  audioPath: string;
  durationSec: number;
  wordTimestamps: WordTimestamp[];
}

/**
 * Probes an audio/video file duration in seconds using ffprobe.
 */
export async function probeDurationSec(filePath: string): Promise<number> {
  const { stdout } = await execFileAsync("ffprobe", [
    "-v",
    "error",
    "-show_entries",
    "format=duration",
    "-of",
    "default=noprint_wrappers=1:nokey=1",
    filePath,
  ]);
  const parsed = Number.parseFloat(stdout.trim());
  if (!Number.isFinite(parsed) || parsed <= 0) {
    throw new Error(`Invalid duration from ffprobe: ${stdout}`);
  }
  return parsed;
}

/**
 * Synthesizes narration MP3 + millisecond word timestamps via Cartesia Sonic.
 */
export async function synthesizeNarration(
  transcript: string,
  workDir: string,
): Promise<NarrationResult> {
  const env = getEnv();
  if (!env.CARTESIA_API_KEY) {
    throw new Error("CARTESIA_API_KEY is not configured");
  }
  const voiceId =
    env.CARTESIA_VOICE_ID || "47c38ca4-5f35-497b-b1a3-415245fb35e1";

  const client = new Cartesia({ apiKey: env.CARTESIA_API_KEY });

  const pcmChunks: Buffer[] = [];
  const wordTimestamps: WordTimestamp[] = [];

  const modelCandidates = [
    env.CARTESIA_MODEL_ID || "sonic-3",
    "sonic-3",
  ].filter((v, idx, arr) => arr.indexOf(v) === idx);

  let lastErr: unknown = null;
  let succeeded = false;

  for (const modelId of modelCandidates) {
    pcmChunks.length = 0;
    wordTimestamps.length = 0;
    try {
      const stream = await client.tts.generateSSE({
        model_id: modelId,
        transcript,
        voice: { mode: "id", id: voiceId },
        output_format: {
          container: "raw",
          encoding: "pcm_s16le",
          sample_rate: 44100,
        },
        add_timestamps: true,
        language: "en",
      });

      for await (const ev of stream) {
        if (ev.type === "chunk" && ev.data) {
          pcmChunks.push(Buffer.from(ev.data, "base64"));
        } else if (ev.type === "timestamps" && ev.word_timestamps) {
          const { words, start, end } = ev.word_timestamps;
          for (let i = 0; i < words.length; i++) {
            wordTimestamps.push({
              word: words[i],
              startMs: Math.round((start[i] ?? 0) * 1000),
              endMs: Math.round((end[i] ?? 0) * 1000),
            });
          }
        } else if (ev.type === "error") {
          throw new Error(`Cartesia SSE error: ${JSON.stringify(ev)}`);
        }
      }
      succeeded = true;
      break;
    } catch (err) {
      lastErr = err;
    }
  }

  if (!succeeded || pcmChunks.length === 0) {
    throw new Error(
      `Cartesia narration failed: ${lastErr instanceof Error ? lastErr.message : String(lastErr)}`,
    );
  }

  const pcmPath = path.join(workDir, "narration.pcm");
  const audioPath = path.join(workDir, "narration.mp3");
  await fs.writeFile(pcmPath, Buffer.concat(pcmChunks));

  await execFileAsync("ffmpeg", [
    "-y",
    "-f",
    "s16le",
    "-ar",
    "44100",
    "-ac",
    "1",
    "-i",
    pcmPath,
    "-codec:a",
    "libmp3lame",
    "-q:a",
    "2",
    audioPath,
  ]);

  await fs.unlink(pcmPath).catch(() => undefined);

  const durationSec = await probeDurationSec(audioPath);
  return { audioPath, durationSec, wordTimestamps };
}

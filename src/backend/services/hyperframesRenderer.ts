import { execFile } from "node:child_process";
import fs from "node:fs/promises";
import path from "node:path";
import { promisify } from "node:util";
import { probeDurationSec } from "@/backend/services/cartesia";
import {
  inspectKeyframesWithVision,
  patchHyperframesHtml,
} from "@/backend/services/gemini";

const execFileAsync = promisify(execFile);

export interface RenderResult {
  mp4Path: string;
  durationSec: number;
  width: number;
  height: number;
  qaNotes: {
    lintPassed: boolean;
    visionPassed: boolean;
    repairPasses: number;
    issues: string[];
  };
}

async function copyDirAssets(workDir: string, audioPath: string) {
  const assetsDir = path.join(workDir, "assets");
  const fontsDir = path.join(assetsDir, "fonts");
  const vendorDir = path.join(assetsDir, "vendor");

  await fs.mkdir(fontsDir, { recursive: true });
  await fs.mkdir(vendorDir, { recursive: true });

  // Copy narration MP3
  await fs.copyFile(audioPath, path.join(assetsDir, "narration.mp3"));

  // Copy local vendor JS
  const cwd = process.cwd();
  await fs.copyFile(
    path.join(cwd, "node_modules/gsap/dist/gsap.min.js"),
    path.join(vendorDir, "gsap.min.js"),
  );
  await fs.copyFile(
    path.join(cwd, "node_modules/lottie-web/build/player/lottie.min.js"),
    path.join(vendorDir, "lottie.min.js"),
  );

  // Copy local bundled fonts
  await fs.copyFile(
    path.join(
      cwd,
      "node_modules/@fontsource/plus-jakarta-sans/files/plus-jakarta-sans-latin-400-normal.woff2",
    ),
    path.join(fontsDir, "plus-jakarta-sans-latin-400-normal.woff2"),
  );
  await fs.copyFile(
    path.join(
      cwd,
      "node_modules/@fontsource/plus-jakarta-sans/files/plus-jakarta-sans-latin-700-normal.woff2",
    ),
    path.join(fontsDir, "plus-jakarta-sans-latin-700-normal.woff2"),
  );
  await fs.copyFile(
    path.join(
      cwd,
      "node_modules/@fontsource/jetbrains-mono/files/jetbrains-mono-latin-400-normal.woff2",
    ),
    path.join(fontsDir, "jetbrains-mono-latin-400-normal.woff2"),
  );
}

function getHyperframesBin() {
  return path.join(process.cwd(), "node_modules/.bin/hyperframes");
}

async function runHyperframesCheck(
  workDir: string,
): Promise<{ ok: boolean; issues: string[] }> {
  try {
    const { stdout } = await execFileAsync(
      getHyperframesBin(),
      ["lint", "--json", "."],
      { cwd: workDir, timeout: 60000 },
    );
    const parsed = JSON.parse(stdout || "{}") as {
      errors?: Array<{ message?: string }>;
    };
    const errors = (parsed.errors ?? [])
      .map((e) => e.message || "Lint error")
      .filter(Boolean);
    return { ok: errors.length === 0, issues: errors };
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    return { ok: false, issues: [msg] };
  }
}

async function captureKeyframes(
  workDir: string,
  durationSec: number,
): Promise<string[]> {
  const framesDir = path.join(workDir, "_qa_frames");
  await fs.mkdir(framesDir, { recursive: true });

  const timestamps = [
    1.5,
    Math.max(3.0, durationSec * 0.35),
    Math.max(5.0, durationSec * 0.68),
    Math.max(7.0, durationSec - 2.0),
  ].map((t) => t.toFixed(1));

  try {
    await execFileAsync(
      getHyperframesBin(),
      [
        "snapshot",
        "--at",
        timestamps.join(","),
        "--output",
        framesDir,
        ".",
      ],
      { cwd: workDir, timeout: 90000 },
    );
  } catch {
    // Fallback: try snapshot with default options
    await execFileAsync(
      getHyperframesBin(),
      ["snapshot", "--output", framesDir, "."],
      { cwd: workDir, timeout: 90000 },
    ).catch(() => undefined);
  }

  const files = await fs.readdir(framesDir).catch(() => []);
  return files
    .filter((f) => f.endsWith(".png"))
    .sort()
    .slice(0, 5)
    .map((f) => path.join(framesDir, f));
}

/**
 * Probes video stream dimensions & codec using ffprobe.
 */
async function verifyMp4Streams(mp4Path: string): Promise<{
  width: number;
  height: number;
  durationSec: number;
}> {
  const { stdout } = await execFileAsync("ffprobe", [
    "-v",
    "error",
    "-select_streams",
    "v:0",
    "-show_entries",
    "stream=width,height,codec_name",
    "-of",
    "json",
    mp4Path,
  ]);
  const parsed = JSON.parse(stdout || "{}") as {
    streams?: Array<{ width?: number; height?: number; codec_name?: string }>;
  };
  const stream = parsed.streams?.[0];
  if (!stream || !stream.width || !stream.height) {
    throw new Error("Rendered MP4 has no valid video stream");
  }
  const durationSec = await probeDurationSec(mp4Path);
  return {
    width: stream.width,
    height: stream.height,
    durationSec,
  };
}

/**
 * Runs HyperFrames QA (lint + Vision Critic up to 2 repair passes) and renders final faststart MP4.
 */
export async function qaAndRenderHyperframes(params: {
  workDir: string;
  initialHtml: string;
  audioPath: string;
  durationSec: number;
  videoTitle: string;
}): Promise<RenderResult> {
  await copyDirAssets(params.workDir, params.audioPath);

  let html = params.initialHtml;
  const indexPath = path.join(params.workDir, "index.html");
  await fs.writeFile(indexPath, html, "utf8");

  let lintPassed = false;
  let visionPassed = false;
  let repairPasses = 0;
  let allIssues: string[] = [];

  for (let pass = 0; pass <= 1; pass++) {
    const lint = await runHyperframesCheck(params.workDir);
    lintPassed = lint.ok;
    allIssues = [...lint.issues];

    const frames = await captureKeyframes(params.workDir, params.durationSec);
    let visionOk = true;
    let patchInstr = "";

    if (frames.length > 0) {
      const vision = await inspectKeyframesWithVision(
        frames,
        params.videoTitle,
      );
      visionOk = vision.passed;
      if (!vision.passed) {
        allIssues.push(...vision.issues);
        patchInstr = vision.patchInstructions;
      }
    }
    visionPassed = visionOk;

    if ((lintPassed && visionPassed) || pass === 1) {
      break;
    }

    repairPasses++;
    html = await patchHyperframesHtml(
      html,
      allIssues,
      patchInstr || "Fix the lint/layout issues and keep all content in 9:16 safe zones.",
    );
    await fs.writeFile(indexPath, html, "utf8");
  }

  const rawMp4 = path.join(params.workDir, "raw-output.mp4");
  const finalMp4 = path.join(params.workDir, "final-output.mp4");

  await execFileAsync(
    getHyperframesBin(),
    ["render", ".", "-o", rawMp4],
    { cwd: params.workDir, timeout: 360000 },
  );

  // Ensure faststart + H.264 + AAC for instant mobile/browser playback
  await execFileAsync("ffmpeg", [
    "-y",
    "-i",
    rawMp4,
    "-c:v",
    "copy",
    "-c:a",
    "aac",
    "-movflags",
    "+faststart",
    finalMp4,
  ]);

  const info = await verifyMp4Streams(finalMp4);

  return {
    mp4Path: finalMp4,
    durationSec: info.durationSec,
    width: info.width,
    height: info.height,
    qaNotes: {
      lintPassed,
      visionPassed,
      repairPasses,
      issues: allIssues,
    },
  };
}

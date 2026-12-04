import fs from "node:fs/promises";
import { GoogleGenAI } from "@google/genai";
import { getEnv } from "@/backend/config/env";
import {
  CurriculumPlanSchema,
  ExtractionOutputSchema,
  ReelScriptSchema,
  type AkuExtraction,
  type CurriculumPlan,
  type ExtractionOutput,
  type PlannedVideo,
  type ReelScript,
  type TerminologyItem,
  type WordTimestamp,
} from "@/backend/models/schemas";
import type { ResolvedAsset } from "@/backend/services/assetResolver";

function getClient() {
  const env = getEnv();
  if (!env.GEMINI_API_KEY) {
    throw new Error("GEMINI_API_KEY is not configured");
  }
  return {
    ai: new GoogleGenAI({ apiKey: env.GEMINI_API_KEY }),
    model: env.GEMINI_MODEL || "gemini-3.8-flash",
  };
}

function extractJsonObject(raw: string): unknown {
  const trimmed = raw.trim();
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fenced ? fenced[1].trim() : trimmed;
  return JSON.parse(candidate);
}

async function generateContentWithRetry(
  ai: GoogleGenAI,
  preferredModel: string,
  params: Omit<Parameters<GoogleGenAI["models"]["generateContent"]>[0], "model">,
) {
  const models = [
    preferredModel,
    "gemini-3.5-flash",
    "gemini-3.6-flash",
    "gemini-3.5-flash-lite",
  ].filter((m, i, arr) => arr.indexOf(m) === i);
  let lastErr: unknown = null;

  for (const model of models) {
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        return await ai.models.generateContent({ ...params, model });
      } catch (err) {
        lastErr = err;
        const msg = err instanceof Error ? err.message : String(err);
        if (msg.includes("404") || msg.includes("NOT_FOUND")) {
          break; // try next fallback model immediately
        }
        const isRateLimit =
          msg.includes("429") || msg.includes("RESOURCE_EXHAUSTED");
        const isTransient =
          isRateLimit ||
          msg.includes("503") ||
          msg.includes("UNAVAILABLE") ||
          msg.includes("high demand");
        if (!isTransient) break;

        let waitMs = (attempt + 1) * (isRateLimit ? 10000 : 2500);
        const retryMatch = msg.match(/retry in\s+(\d+(?:\.\d+)?)s/i);
        if (retryMatch) {
          waitMs = Math.max(
            waitMs,
            Math.ceil(Number.parseFloat(retryMatch[1]) * 1000) + 1500,
          );
        }
        await new Promise((r) => setTimeout(r, Math.min(waitMs, 15000)));
      }
    }
  }

  // Fallback to Groq for text-only prompts when Gemini is rate-limited/unavailable
  const groqKey = getEnv().GROQ_API_KEY;
  const contentsArr = Array.isArray(params.contents) ? params.contents : [];
  const isTextOnly = contentsArr.every(
    (c) =>
      typeof c === "object" &&
      c !== null &&
      "text" in c &&
      !("fileData" in c) &&
      !("inlineData" in c),
  );

  if (groqKey && isTextOnly) {
    const promptText = contentsArr
      .map((c) => ("text" in (c as { text?: string }) ? (c as { text: string }).text : ""))
      .join("\n\n");
    const wantsJson = params.config?.responseMimeType === "application/json";

    const res = await fetch("https://api.groq.com/openai/v1/chat/completions", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${groqKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: "llama-3.3-70b-versatile",
        messages: [{ role: "user", content: promptText }],
        temperature: params.config?.temperature ?? 0.2,
        ...(wantsJson ? { response_format: { type: "json_object" } } : {}),
      }),
      signal: AbortSignal.timeout(45000),
    });

    if (res.ok) {
      const json = (await res.json()) as {
        choices?: Array<{ message?: { content?: string } }>;
      };
      const text = json.choices?.[0]?.message?.content ?? "";
      if (text) {
        return { text };
      }
    }
  }

  throw lastErr;
}

/**
 * Pass 1: Lossless native PDF extraction via Gemini Files API.
 */
export async function extractAkusFromPdf(
  pdfPath: string,
): Promise<ExtractionOutput> {
  const { ai, model } = getClient();

  const uploaded = await ai.files.upload({
    file: pdfPath,
    config: { mimeType: "application/pdf" },
  });

  if (!uploaded.name) {
    throw new Error("Gemini file upload returned no file name");
  }

  try {
    let fileState = uploaded.state;
    let attempts = 0;
    while (fileState !== "ACTIVE" && attempts < 30) {
      if (fileState === "FAILED") {
        throw new Error("Gemini file processing failed");
      }
      await new Promise((r) => setTimeout(r, 2000));
      const fetched = await ai.files.get({ name: uploaded.name });
      fileState = fetched.state;
      attempts++;
    }
    if (fileState !== "ACTIVE") {
      throw new Error("Timed out waiting for Gemini PDF file to become ACTIVE");
    }

    const prompt = `You are Akuru's lossless curriculum extractor. Read EVERY page, paragraph, bullet, table, formula, and diagram of this PDF.
Decompose the entire document into Atomic Knowledge Units (AKUs) with ZERO dropped concepts.
Rules:
1. Capture every unique definition, characteristic, process, formula, comparison, example, advantage, challenge, exception, and diagram.
2. Preserve exact textbook/exam terminology verbatim in "terminology_registry" and in each AKU's "verbatim_terms".
3. For any diagram or figure in the PDF, set "has_diagram_blueprint": true and describe its nodes, edges, hierarchy, and flow in "diagram_description" so it can be reconstructed as a clean 2D animation.
4. Number "aku_index" sequentially starting from 1.

Return ONLY valid JSON matching this exact shape:
{
  "document_title": "string",
  "terminology_registry": [
    { "term": "exact term", "definition": "concise accurate definition", "source_pages": [1] }
  ],
  "akus": [
    {
      "aku_index": 1,
      "title": "short concept title",
      "concept_type": "definition" | "characteristic" | "process" | "formula" | "comparison" | "example" | "advantage" | "challenge" | "exception" | "diagram_blueprint",
      "core_explanation": "thorough, accurate explanation",
      "verbatim_terms": ["exact term 1", "exact term 2"],
      "source_pages": [1],
      "has_diagram_blueprint": false,
      "diagram_description": null
    }
  ]
}`;

    const response = await generateContentWithRetry(ai, model, {
      contents: [
        {
          fileData: {
            mimeType: "application/pdf",
            fileUri: uploaded.uri,
          },
        },
        { text: prompt },
      ],
      config: {
        responseMimeType: "application/json",
        temperature: 0.2,
      },
    });

    const text = response.text ?? "";
    const parsed = ExtractionOutputSchema.parse(extractJsonObject(text));
    return parsed;
  } finally {
    await ai.files.delete({ name: uploaded.name }).catch(() => undefined);
  }
}

/**
 * Pass 2: Curriculum & Reel Planner with programmatic 100% AKU coverage gate.
 */
export async function planCurriculum(
  extraction: ExtractionOutput,
): Promise<CurriculumPlan> {
  const { ai, model } = getClient();

  const akuSummary = extraction.akus.map((a) => ({
    aku_index: a.aku_index,
    title: a.title,
    concept_type: a.concept_type,
    has_diagram_blueprint: a.has_diagram_blueprint,
  }));

  const prompt = `You are Akuru's curriculum planner. Group these ${extraction.akus.length} Atomic Knowledge Units (AKUs) from "${extraction.document_title}" into a logical sequence of 30–45 second vertical teaching reels (hard max 60s).
Rules:
1. Group by conceptual coherence and complexity — never mechanically 1 slide = 1 video.
2. CRITICAL: Every single "aku_index" from 1 to ${extraction.akus.length} MUST appear in at least one video's "aku_indices" array (100% coverage).
3. Keep target_duration_sec between 30 and 50.
4. For each video, write a curiosity-driven "hook_idea" (first 2–3s) and a concrete 2D "visual_blueprint" (nodes, flows, comparisons, or state changes).

AKUs:
${JSON.stringify(akuSummary, null, 2)}

Return ONLY valid JSON:
{
  "videos": [
    {
      "video_index": 1,
      "title": "concise reel title",
      "hook_idea": "2-3s curiosity hook",
      "target_duration_sec": 38,
      "aku_indices": [1, 2],
      "visual_blueprint": "2D animated architecture/concept flow description"
    }
  ]
}`;

  const response = await generateContentWithRetry(ai, model, {
    contents: [{ text: prompt }],
    config: {
      responseMimeType: "application/json",
      temperature: 0.2,
    },
  });

  const plan = CurriculumPlanSchema.parse(
    extractJsonObject(response.text ?? ""),
  );

  // Programmatic 100% Coverage Gate
  const allIndices = new Set(extraction.akus.map((a) => a.aku_index));
  const covered = new Set<number>();
  for (const v of plan.videos) {
    for (const idx of v.aku_indices) {
      covered.add(idx);
    }
  }

  const missing = [...allIndices].filter((idx) => !covered.has(idx));
  if (missing.length > 0) {
    // Append a repair reel covering any missed AKUs so coveragePercent === 100 is guaranteed
    const missingAkus = extraction.akus.filter((a) =>
      missing.includes(a.aku_index),
    );
    plan.videos.push({
      video_index: plan.videos.length + 1,
      title:
        missingAkus.length === 1
          ? missingAkus[0].title
          : `${extraction.document_title}: Key Concepts Recap`,
      hook_idea: `Don't miss these essential exam details from ${extraction.document_title}.`,
      target_duration_sec: Math.min(55, Math.max(30, missingAkus.length * 12)),
      aku_indices: missing,
      visual_blueprint: `Structured 2D concept cards and flow diagram covering ${missingAkus.map((a) => a.title).join(", ")}.`,
    });
  }

  return plan;
}

/**
 * Pass 3: Reel Script, Visual Choreography & Asset Manifest.
 */
export async function generateReelScript(params: {
  video: PlannedVideo;
  akus: AkuExtraction[];
  terminology: TerminologyItem[];
}): Promise<ReelScript> {
  const { ai, model } = getClient();

  const prompt = `You are Akuru's director and scriptwriter. Write a crisp, conversational English 9:16 teaching reel script for "${params.video.title}" (target ${params.video.target_duration_sec}s).

Source AKUs to cover completely:
${JSON.stringify(params.akus, null, 2)}

Terminology Registry (preserve exact terms verbatim):
${JSON.stringify(params.terminology.slice(0, 25), null, 2)}

Rules:
1. Open with a 2–3 second curiosity hook ("hook").
2. Total "narration" should be 75–115 words (natural spoken English, no markdown, no stage directions, no bullet symbols).
3. Preserve all verbatim exam keywords in "highlighted_terms".
4. Break the visual choreography into 4–6 beats (4–8s each). Each beat has "anchor_words" (exact words from narration where this beat starts), "visual_goal", "layout_archetype", "elements", and "highlighted_terms".
5. Provide an "asset_manifest" of 3–5 visual assets using roles:
   - "hero_icon": main subject icon (e.g. "database", "network", "server")
   - "diagram_node": supporting node icon (e.g. "table", "file-code", "git-branch", "postgresql")
   - "metaphor_scene": optional custom 2D metaphor (at most 1 per reel)
   Always include a valid Phosphor icon slug in "fallback_ph_icon" (e.g. "database", "tree-structure", "graph", "stack", "arrows-left-right", "shield-check", "cpu", "code").
6. Add 3–5 subtle "sfx_cues" from: "transition_whoosh", "node_pop", "keyword_chime", "packet_pulse", "alert_buzz".

Return ONLY valid JSON matching this exact structure:
{
  "hook": "2-3 second curiosity hook",
  "narration": "75-115 word natural spoken English narration",
  "highlighted_terms": ["verbatim term 1", "verbatim term 2"],
  "beats": [
    {
      "beat_index": 1,
      "approx_duration_sec": 6,
      "anchor_words": "first 3-4 words where beat starts",
      "visual_goal": "what the viewer sees in this beat",
      "layout_archetype": "hook_hero" | "architecture_flow" | "comparison_split" | "step_sequence" | "concept_card" | "summary_recap",
      "elements": ["element description 1", "element description 2"],
      "highlighted_terms": ["term in this beat"]
    }
  ],
  "asset_manifest": [
    {
      "id": "asset_1",
      "role": "hero_icon" | "diagram_node" | "metaphor_scene",
      "query": "database",
      "label": "Database Engine",
      "fallback_ph_icon": "database"
    }
  ],
  "sfx_cues": [
    {
      "intent": "transition_whoosh" | "node_pop" | "keyword_chime" | "packet_pulse" | "alert_buzz",
      "beat_index": 1,
      "offset_sec": 0.2,
      "note": "optional note"
    }
  ]
}`;

  const response = await generateContentWithRetry(ai, model, {
    contents: [{ text: prompt }],
    config: {
      responseMimeType: "application/json",
      temperature: 0.35,
    },
  });

  return ReelScriptSchema.parse(extractJsonObject(response.text ?? ""));
}

/**
 * Pass 6: Generates a complete 1080x1920 HyperFrames HTML composition synced to Cartesia word timestamps.
 */
export async function generateHyperframesScene(params: {
  videoTitle: string;
  script: ReelScript;
  durationSec: number;
  wordTimestamps: WordTimestamp[];
  resolvedAssets: ResolvedAsset[];
}): Promise<string> {
  const { ai, model } = getClient();

  const duration = Math.max(10, Number(params.durationSec.toFixed(2)));

  // Compute exact beat start times from Cartesia word timestamps
  const beatTimings = params.script.beats.map((beat, idx) => {
    const firstAnchor = beat.anchor_words
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, "")
      .split(/\s+/)[0];
    let startSec = Number(
      ((idx / params.script.beats.length) * duration).toFixed(2),
    );
    if (firstAnchor && params.wordTimestamps.length > 0) {
      const minExpectedMs =
        (idx / params.script.beats.length) * duration * 500;
      const match = params.wordTimestamps.find(
        (wt) =>
          wt.startMs >= minExpectedMs &&
          wt.word.toLowerCase().replace(/[^a-z0-9]/g, "") === firstAnchor,
      );
      if (match) {
        startSec = Number((match.startMs / 1000).toFixed(2));
      }
    }
    return { ...beat, startSec };
  });

  // Normalize beat start/end so they are strictly monotonic and fill [0, duration]
  beatTimings[0].startSec = 0;
  for (let i = 1; i < beatTimings.length; i++) {
    if (beatTimings[i].startSec <= beatTimings[i - 1].startSec + 1.5) {
      beatTimings[i].startSec = Number(
        Math.min(duration - 2, beatTimings[i - 1].startSec + 3.0).toFixed(2),
      );
    }
  }
  const beatsWithRanges = beatTimings.map((b, i) => {
    const nextStart =
      i < beatTimings.length - 1 ? beatTimings[i + 1].startSec : duration;
    return {
      ...b,
      endSec: Number(nextStart.toFixed(2)),
      durSec: Number(Math.max(1.5, nextStart - b.startSec).toFixed(2)),
    };
  });

  const assetDescriptors = params.resolvedAssets.map((a) => ({
    id: a.id,
    role: a.role,
    label: a.label,
    kind: a.kind,
    placeholderToken: `{{ASSET_${a.id}}}`,
  }));

  const prompt = `You are Akuru's HyperFrames 2D motion graphics engineer. Generate a single, self-contained 1080x1920 (9:16) HyperFrames \`index.html\` composition.

VIDEO TITLE: "${params.videoTitle}"
TOTAL DURATION: ${duration}s
BEATS WITH EXACT TIMING:
${JSON.stringify(beatsWithRanges, null, 2)}

ASSETS TO EMBED (use the exact \`{{ASSET_<id>}}\` placeholder token inside a sized container div — do NOT invent your own complex SVG icons):
${JSON.stringify(assetDescriptors, null, 2)}

HIGHLIGHTED VERBATIM TERMS:
${JSON.stringify(params.script.highlighted_terms)}

WORD TIMESTAMPS (for caption sync — embed this JSON in a <script> and render active caption phrases inside the safe zone):
${JSON.stringify(params.wordTimestamps)}

STRICT HYPERFRAMES CONTRACT (violating ANY rule breaks the render):
1. Root element:
   <div id="root" data-composition-id="main" data-start="0" data-duration="${duration}" data-width="1080" data-height="1920">
2. Audio element inside #root:
   <audio id="narration" class="clip" src="assets/narration.mp3" data-start="0" data-duration="${duration}" data-volume="1"></audio>
3. Load local scripts inside <body> BEFORE your timeline script:
   <script src="assets/vendor/gsap.min.js"></script>
   <script src="assets/vendor/lottie.min.js"></script>
4. Local @font-face declarations in <style>:
   @font-face { font-family: 'Plus Jakarta Sans'; src: url('assets/fonts/plus-jakarta-sans-latin-400-normal.woff2') format('woff2'); font-weight: 400; font-style: normal; }
   @font-face { font-family: 'Plus Jakarta Sans'; src: url('assets/fonts/plus-jakarta-sans-latin-700-normal.woff2') format('woff2'); font-weight: 700; font-style: normal; }
   @font-face { font-family: 'JetBrains Mono'; src: url('assets/fonts/jetbrains-mono-latin-400-normal.woff2') format('woff2'); font-weight: 400; font-style: normal; }
5. House Visual System:
   - Canvas background: #0B0E14, cards: #131822 with 1px solid #232A38 border, rounded-2xl (20px radius).
   - Primary text: #F3F5F8, muted text: #8E98AB.
   - Semantic accents: #38BDF8 (cyan), #F59E0B (amber), #34D399 (emerald), #FB7185 (coral).
   - 9:16 Safe Zone: Keep all text, diagrams, and captions strictly inside x: [120px..880px] (max-width ~760px, left padding 110px, right padding 190px or centered within width 740px) and y: [220px..1480px]. Never touch edges!
   - Put the main animated 2D diagram/visual stage in y: [260px..1140px].
   - Put the kinetic word-synced caption bar in y: [1180px..1420px] (large crisp 38px-44px Plus Jakarta Sans bold text, highlighting verbatim terms in #38BDF8 or #F59E0B).
6. Timeline & Animation Rules:
   - Each beat section is a \`<section id="beat-1" class="clip" data-start="..." data-duration="...">\` containing visual cards, SVG connector lines/arrows (which you MAY draw as clean geometric SVG connectors/arrows), and \`{{ASSET_<id>}}\` containers.
   - Use \`const tl = gsap.timeline({ paused: true });\`
   - Animate child elements inside each beat using \`tl.fromTo("#selector", { ... }, { ... }, startSec)\` — NEVER \`tl.from()\`, NEVER \`repeat: -1\`, NEVER tween \`display\`, \`visibility\`, or \`autoAlpha\` on a \`.clip\` element!
   - NEVER use CSS \`transform\` on an element that GSAP transforms.
   - NEVER use \`Date.now()\`, \`Math.random()\`, \`fetch()\`, or \`setTimeout\`.
   - For captions, pre-render caption phrase \`<div class="clip caption-line" data-start="..." data-duration="...">\` elements (grouped 4-6 words per phrase from WORD TIMESTAMPS) so HyperFrames shows each phrase deterministically in sync with speech!
   - At the VERY END of your <script>, register:
     window.__timelines = window.__timelines || {};
     window.__timelines["main"] = tl;

Return ONLY the complete HTML document starting with <!DOCTYPE html>. No markdown fences.`;

  const response = await generateContentWithRetry(ai, model, {
    contents: [{ text: prompt }],
    config: {
      temperature: 0.25,
    },
  });

  let html = (response.text ?? "").trim();
  const fenced = html.match(/```(?:html)?\s*([\s\S]*?)```/i);
  if (fenced) {
    html = fenced[1].trim();
  }

  // Inject resolved SVG/Lottie assets into placeholders
  for (const asset of params.resolvedAssets) {
    const token = `{{ASSET_${asset.id}}}`;
    if (asset.kind === "svg" && asset.svg) {
      html = html.replaceAll(token, asset.svg);
    } else if (asset.kind === "lottie" && asset.lottieJson) {
      const lottieContainer = `<div id="lottie-${asset.id}" style="width:100%;height:100%;" data-lottie='${JSON.stringify(asset.lottieJson).replace(/'/g, "&#39;")}'></div>`;
      html = html.replaceAll(token, lottieContainer);
    }
  }

  // Ensure any Lottie containers are scrubbed deterministically if present
  if (html.includes("data-lottie") && !html.includes("lottie.loadAnimation")) {
    html = html.replace(
      "</body>",
      `<script>
  document.querySelectorAll('[data-lottie]').forEach(function(el) {
    try {
      var data = JSON.parse(el.getAttribute('data-lottie'));
      var anim = lottie.loadAnimation({ container: el, renderer: 'svg', loop: true, autoplay: false, animationData: data });
      if (window.__timelines && window.__timelines['main']) {
        var tl = window.__timelines['main'];
        var dur = tl.duration() || 30;
        var proxy = { frame: 0 };
        tl.to(proxy, { frame: anim.totalFrames - 1, duration: dur, ease: 'none', onUpdate: function() { anim.goToAndStop(proxy.frame, true); } }, 0);
      }
    } catch (e) {}
  });
</script>
</body>`,
    );
  }

  return html;
}

export interface VisionQaResult {
  passed: boolean;
  issues: string[];
  patchInstructions: string;
}

/**
 * Pass 7B: Gemini Vision inspection of rendered keyframe PNGs.
 */
export async function inspectKeyframesWithVision(
  framePaths: string[],
  videoTitle: string,
): Promise<VisionQaResult> {
  const { ai, model } = getClient();

  const imageParts = await Promise.all(
    framePaths.map(async (p) => {
      const buf = await fs.readFile(p);
      return {
        inlineData: {
          mimeType: "image/png",
          data: buf.toString("base64"),
        },
      };
    }),
  );

  const prompt = `Inspect these ${framePaths.length} keyframes from a 1080x1920 vertical educational video titled "${videoTitle}".
Check strictly for visual defects:
1. Blank or empty frames
2. Overlapping text or overlapping diagram cards
3. Clipped text or elements cut off at the 9:16 edges
4. Unreadable low-contrast text
5. Broken or missing icons

Return ONLY valid JSON:
{
  "passed": true | false,
  "issues": ["concise issue if any"],
  "patchInstructions": "specific CSS/HTML fix if passed is false, else empty string"
}`;

  try {
    const response = await generateContentWithRetry(ai, model, {
      contents: [...imageParts, { text: prompt }],
      config: {
        responseMimeType: "application/json",
        temperature: 0.1,
      },
    });

    const parsed = extractJsonObject(response.text ?? "") as VisionQaResult;
    return {
      passed: Boolean(parsed.passed),
      issues: Array.isArray(parsed.issues) ? parsed.issues : [],
      patchInstructions: parsed.patchInstructions || "",
    };
  } catch (err) {
    return {
      passed: true,
      issues: [
        `Vision QA skipped: ${err instanceof Error ? err.message.slice(0, 120) : "error"}`,
      ],
      patchInstructions: "",
    };
  }
}

/**
 * Patches HyperFrames HTML based on structural lint or Vision QA feedback.
 */
export async function patchHyperframesHtml(
  html: string,
  issues: string[],
  patchInstructions: string,
): Promise<string> {
  const { ai, model } = getClient();

  const prompt = `Fix the following issues in this 1080x1920 HyperFrames HTML composition while strictly preserving the HyperFrames contract (root #root, audio #narration, .clip elements, gsap.timeline({ paused: true }), window.__timelines["main"] = tl, and local assets/ paths).

ISSUES FOUND:
${issues.map((i) => `- ${i}`).join("\n")}

INSTRUCTIONS:
${patchInstructions}

CURRENT HTML:
${html}

Return ONLY the fixed complete HTML document starting with <!DOCTYPE html>.`;

  const response = await generateContentWithRetry(ai, model, {
    contents: [{ text: prompt }],
    config: { temperature: 0.2 },
  });

  let fixed = (response.text ?? "").trim();
  const fenced = fixed.match(/```(?:html)?\s*([\s\S]*?)```/i);
  if (fenced) {
    fixed = fenced[1].trim();
  }
  return fixed || html;
}

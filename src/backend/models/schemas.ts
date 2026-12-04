import { z } from "zod";

export const SessionStatusSchema = z.enum([
  "uploading",
  "queued",
  "extracting",
  "planning",
  "generating",
  "completed",
  "partial",
  "failed",
]);

export const VideoStatusSchema = z.enum([
  "planned",
  "queued",
  "scripting",
  "voicing",
  "rendering",
  "qa",
  "ready",
  "failed",
]);

export const ConceptTypeSchema = z
  .enum([
    "definition",
    "characteristic",
    "process",
    "formula",
    "comparison",
    "example",
    "advantage",
    "challenge",
    "exception",
    "diagram_blueprint",
  ])
  .catch("definition");

export const TerminologyItemSchema = z.object({
  term: z.string().min(1),
  definition: z.string().min(1),
  source_pages: z.array(z.number().int().min(1)).default([]),
});

export const AkuExtractionSchema = z.object({
  aku_index: z.number().int().min(1),
  title: z.string().min(1),
  concept_type: ConceptTypeSchema,
  core_explanation: z.string().min(1),
  verbatim_terms: z.array(z.string()).default([]),
  source_pages: z.array(z.number().int().min(1)).default([]),
  has_diagram_blueprint: z.boolean().default(false),
  diagram_description: z.string().nullable().optional(),
});

export const ExtractionOutputSchema = z.object({
  document_title: z.string().min(1),
  terminology_registry: z.array(TerminologyItemSchema).default([]),
  akus: z.array(AkuExtractionSchema).min(1),
});

export const PlannedVideoSchema = z.object({
  video_index: z.number().int().min(1),
  title: z.string().min(1),
  hook_idea: z.string().min(1),
  target_duration_sec: z.number().int().min(20).max(60),
  aku_indices: z.array(z.number().int().min(1)).min(1),
  visual_blueprint: z.string().min(1),
});

export const CurriculumPlanSchema = z.object({
  videos: z.array(PlannedVideoSchema).min(1),
});

export const AssetRoleSchema = z.enum([
  "hero_icon",
  "diagram_node",
  "metaphor_scene",
]);

export const AssetManifestItemSchema = z.object({
  id: z.string().min(1),
  role: AssetRoleSchema.catch("diagram_node"),
  query: z.string().min(1),
  label: z.string().default(""),
  fallback_ph_icon: z.string().min(1).default("cpu"),
});

export const SfxIntentSchema = z.enum([
  "transition_whoosh",
  "node_pop",
  "keyword_chime",
  "packet_pulse",
  "alert_buzz",
]);

export const SfxCueSchema = z.object({
  intent: SfxIntentSchema.catch("node_pop"),
  beat_index: z.number().int().min(1).default(1),
  offset_sec: z.number().min(0).default(0),
  note: z.string().optional(),
});

export const VisualBeatSchema = z.object({
  beat_index: z.number().int().min(1).default(1),
  approx_duration_sec: z.number().min(1).max(20).default(6),
  anchor_words: z.string().min(1),
  visual_goal: z.string().min(1),
  layout_archetype: z
    .enum([
      "hook_hero",
      "architecture_flow",
      "comparison_split",
      "step_sequence",
      "concept_card",
      "summary_recap",
    ])
    .catch("concept_card"),
  elements: z
    .array(
      z.union([
        z.string(),
        z.record(z.string(), z.unknown()).transform((o) => JSON.stringify(o)),
      ]),
    )
    .min(1),
  highlighted_terms: z.array(z.string()).default([]),
});

export const ReelScriptSchema = z.object({
  hook: z.string().min(1),
  narration: z.string().min(20),
  highlighted_terms: z.array(z.string()).default([]),
  beats: z.array(VisualBeatSchema).min(3).max(10),
  asset_manifest: z.array(AssetManifestItemSchema).default([]),
  sfx_cues: z.array(SfxCueSchema).default([]),
});

export const WordTimestampSchema = z.object({
  word: z.string(),
  startMs: z.number(),
  endMs: z.number(),
});

export type SessionStatus = z.infer<typeof SessionStatusSchema>;
export type VideoStatus = z.infer<typeof VideoStatusSchema>;
export type TerminologyItem = z.infer<typeof TerminologyItemSchema>;
export type AkuExtraction = z.infer<typeof AkuExtractionSchema>;
export type ExtractionOutput = z.infer<typeof ExtractionOutputSchema>;
export type PlannedVideo = z.infer<typeof PlannedVideoSchema>;
export type CurriculumPlan = z.infer<typeof CurriculumPlanSchema>;
export type AssetManifestItem = z.infer<typeof AssetManifestItemSchema>;
export type SfxCue = z.infer<typeof SfxCueSchema>;
export type VisualBeat = z.infer<typeof VisualBeatSchema>;
export type ReelScript = z.infer<typeof ReelScriptSchema>;
export type WordTimestamp = z.infer<typeof WordTimestampSchema>;

export interface HealthResponse {
  status: string;
  timestamp: string;
  env: Record<string, boolean>;
  supabase: "connected" | "not_configured" | "error";
  supabaseError?: string;
}

export interface TerminologyRecord {
  term: string;
  definition: string;
  source_pages?: number[];
}

export interface SessionRecord {
  id: string;
  pdf_filename: string;
  pdf_storage_path: string;
  document_title?: string | null;
  status:
    | "uploading"
    | "queued"
    | "extracting"
    | "planning"
    | "generating"
    | "completed"
    | "partial"
    | "failed";
  terminology_registry?: TerminologyRecord[];
  total_videos: number;
  error_message?: string | null;
  created_at: string;
}

export interface AkuRecord {
  id: string;
  aku_index: number;
  title: string;
  concept_type: string;
  core_explanation: string;
  verbatim_terms: string[];
  source_pages: number[];
  has_diagram_blueprint: boolean;
  diagram_description?: string | null;
}

export interface VideoRecord {
  id: string;
  session_id: string;
  video_index: number;
  title: string;
  hook_idea?: string | null;
  target_duration_sec?: number | null;
  aku_indices: number[];
  visual_blueprint?: string | null;
  video_url?: string | null;
  audio_url?: string | null;
  duration_sec?: number | null;
  status:
    | "planned"
    | "queued"
    | "scripting"
    | "voicing"
    | "rendering"
    | "qa"
    | "ready"
    | "failed";
  qa_notes?: {
    lintPassed?: boolean;
    visionPassed?: boolean;
    repairPasses?: number;
    issues?: string[];
  } | null;
  error_message?: string | null;
}

export interface SessionDetailResponse {
  session: SessionRecord;
  akus: AkuRecord[];
  videos: VideoRecord[];
  coverage: {
    totalAkus: number;
    mappedAkus: number;
    coveragePercent: number;
  };
}

export async function getHealth(): Promise<HealthResponse> {
  const res = await fetch("/api/health", { cache: "no-store" });
  if (!res.ok) {
    throw new Error(`Health check failed with status ${res.status}`);
  }
  return res.json() as Promise<HealthResponse>;
}

export async function uploadPdfSession(
  file: File,
): Promise<{ sessionId: string; status: string }> {
  const formData = new FormData();
  formData.append("file", file);

  const res = await fetch("/api/sessions", {
    method: "POST",
    body: formData,
  });

  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.error || `Upload failed (${res.status})`);
  }
  return data as { sessionId: string; status: string };
}

export async function getSession(
  sessionId: string,
): Promise<SessionDetailResponse> {
  const res = await fetch(`/api/sessions/${sessionId}`, {
    cache: "no-store",
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.error || `Failed to load session (${res.status})`);
  }
  return data as SessionDetailResponse;
}

export async function retryVideo(videoId: string): Promise<void> {
  const res = await fetch(`/api/videos/${videoId}/retry`, {
    method: "POST",
  });
  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    throw new Error(data.error || `Retry failed (${res.status})`);
  }
}

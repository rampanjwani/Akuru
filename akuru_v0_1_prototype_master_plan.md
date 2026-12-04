# Akuru V0.1 — Complete Prototype Blueprint (`plan.md`)

This document is the single source of truth for building the **Akuru V0.1 Prototype** from scratch—covering product vision, strict V0.1 boundaries, architecture integrity checks, finalized tech stack, ephemeral asset hierarchy, end-to-end pipeline, folder structure, database and API contracts, setup steps, and phased execution.

---

## 1. Product Vision & Core Philosophy

**Akuru** is an AI-driven educational platform ("NotebookLM for Shorts") that transforms dense study PDFs—starting with computer science theory—into a mobile-first, swipeable vertical feed (9:16) of **30–45 second** (60s hard maximum) 2D animated teaching videos.

### Non-Negotiable Teaching Principles
1. **Lossless Understanding, Not Shallow Summarization:** Decompose uploaded material into **Atomic Knowledge Units (AKUs)**—capturing every unique definition, characteristic, workflow, formula, comparison, example, advantage, limitation, and exception.
2. **100% Source Coverage:** Every unique AKU extracted from the PDF must map to at least one reel. The AI planner determines the total number of reels and per-reel duration based on conceptual density (never mechanically forcing 1 slide = 1 video).
3. **Conversational Teaching + Verbatim Exam Terminology:** Narration explains ideas like a sharp peer, while a **Terminology Registry** preserves exact textbook terms verbatim and visually highlights them in word-synced captions.
4. **True 2D Motion Graphics (Zero Static Slideshows):** Every reel opens with a **2–3 second curiosity hook** and teaches through custom 2D animated diagrams reconstructed from the PDF's diagrams as blueprints (never pasted raw PDF crops).
5. **Peak Visual Quality Over Rigid Templates:** Rather than locking every concept into repetitive static templates, the AI director choreographs bespoke 2D HTML/SVG/GSAP + Lottie scenes per concept—benchmarked against **ByteByteGo** (crisp architecture flows and data pulses), **KodeKloud** (geometric motion and clear metaphors), **3Blue1Brown** (semantic color coding, intuition before formulas), **ByteQuest** (live state highlighting), **Kurzgesagt** (clean 4–6s drawable beats), and **Quanta Magazine** (restraint and legible hierarchy).

---

## 2. Strict Prototype Scope (V0.1 Only)

### In Scope for V0.1
- **Single-PDF Upload:** One digital CS theory PDF (5–15 pages recommended for prototype validation) per session.
- **Anonymous Single-Session Flow:** Zero authentication/login; each upload creates an anonymous session URL (`/s/[sessionId]`).
- **English Only:** Spoken narration, scripts, and synced captions in English while preserving verbatim source keywords.
- **2D Vertical Video Only:** 1080×1920 MP4 (`H.264`, `faststart`) rendered via HyperFrames + GSAP + Lottie.
- **Progressive Playback Feed:** Students can start swiping as soon as **Video #1** is ready while **Videos #2..N** render concurrently in the background.
- **Zero Separate Asset Storage:** Ephemeral `/tmp` API fetches, inline SVG/JSON injection, and bundled npm packages only.

### Explicitly Out of Scope for V0.1 (Do Not Build or Install)
- **No Authentication / Accounts / Admin Roles** (no Supabase Auth, no JWT, no bcrypt, no login/register pages).
- **No Multi-File Uploads or Non-PDF Formats** (no PPTX, DOCX, Markdown, or image ingestion yet).
- **No 3D or Math Microservices** (no **Three.js**, no **Manim**, no Python services).
- **No Extra Cloud Storage or Compute Services** (no **Cloudflare R2**, no **AWS Lambda**, no **Redis/BullMQ**).
- **No Separate Express/Fastify/FastAPI Server & No Socket.IO** (Next.js Route Handlers + Trigger.dev cover all REST APIs and background jobs; polling handles status updates).
- **No V2 Product Features** (no Hindi/Hinglish, no 5-second tap quizzes, no saved library dashboard, no playlist sharing).

---

## 3. Architecture Integrity Check (Audit vs. `Project Demo.md`)

Your uploaded `Project Demo.md` provides clean project organization habits, but uses a different stack (MERN + Vite + Socket.IO). Below is the exact audit ensuring **zero architectural contradictions** leak into Akuru V0.1:

| Area | `Project Demo.md` Reference | Approved Akuru V0.1 Architecture | Decision |
| :--- | :--- | :--- | :--- |
| **Frontend Framework** | Vite + React (`JavaScript`) + `react-router-dom` | **Next.js (App Router) + TypeScript** | **Keep Next.js.** Built-in routing, SSR/API routes, and Vercel deployment. |
| **Repo Layout (`client/` + `server/`)** | Two separate apps (`client/` on `:5173`, Express `server/` on `:5000`) + Vite proxy + CORS | **Single unified Next.js repo** (`src/app/api/` for REST routes + `src/backend/` for MVC logic + `src/trigger/` for workers) | **Reject separate `server/` Express app.** Keep the clean `config / controllers / models / utils` separation inside `src/backend/` with one `package.json` and port `3000`. |
| **Database & Storage** | MongoDB Atlas + Mongoose | **Supabase Postgres + Supabase Storage (`akuru-media`)** + **Zod** | **Keep Supabase + Zod.** Handles relational tables + PDF/MP4 file storage with zero credit card required. |
| **Authentication** | JWT (`jsonwebtoken`), `bcryptjs`, `AuthContext`, `ProtectedRoute`, Admin role | **None (zero-auth anonymous sessions)** | **Reject all auth.** Replace `AuthContext` pattern with lightweight `SessionContext` / `useSession`. |
| **Realtime Updates** | `Socket.IO` WebSocket server | **REST Polling** against `GET /api/sessions/[id]` | **Reject Socket.IO.** Serverless Next.js + Trigger.dev works cleanly with simple interval polling while reels finish. |
| **Frontend Structure & API Client** | `components/`, `context/`, `hooks/`, `services/api.ts`, `utils/` | **Adopt directly inside `src/`** | **Adopted.** Keeps frontend modular and centralizes all `/api/*` requests in `src/services/api.ts`. |
| **Health Endpoint & Stepwise Testing** | `GET /api/health` + incremental build/run checks | **Adopt directly at `src/app/api/health/route.ts`** | **Adopted.** Ideal for Phase 0 smoke verification. |

---

## 4. Complete Finalized Tech Stack (V0.1)

Single-language **TypeScript** codebase running on **Node.js 22+** with **pnpm**.

| Layer | Technology / Exact Package | Role in Akuru V0.1 |
| :--- | :--- | :--- |
| **Runtime & Validation** | `Node.js 22+`, `TypeScript`, `pnpm`, `zod` | Strict runtime validation across env vars, API payloads, Gemini JSON outputs, and video specs. |
| **Frontend & Custom REST API** | `next` (App Router), `react`, `tailwindcss` (v4, `@tailwindcss/postcss`) | Web application (Upload, Progress, 9:16 Feed) + serverless REST endpoints under `src/app/api/`. Hosted on **Vercel**. |
| **Database** | **Supabase Postgres** (`@supabase/supabase-js`) | Stores 3 tables: `sessions`, `akus`, and `videos`. |
| **Media & File Storage** | **Supabase Storage** (`akuru-media` public bucket) | Stores uploaded PDFs, generated Cartesia audio, and final `faststart` MP4 reels (free tier: 1 GB storage, 50 MB max/file, zero card needed). |
| **Background Orchestration & Render Compute** | **Trigger.dev** (`@trigger.dev/sdk`, `@trigger.dev/build`) with `puppeteer()` (`@trigger.dev/build/extensions/puppeteer`) and `ffmpeg()` (`@trigger.dev/build/extensions/core`) | Runs long-running PDF ingestion, parallel per-video fan-out (Video #1 prioritized), and headless Chrome + FFmpeg rendering inside the worker with no serverless timeout limits. |
| **AI Brain & Vision QA** | **Gemini API** (`@google/genai`) | Native PDF reading (text + diagrams), AKU + Terminology extraction, curriculum planning, bespoke HyperFrames HTML/GSAP code generation, and Vision QA keyframe inspection. |
| **Voiceover & Word Timing** | **Cartesia Sonic** (`@cartesia/cartesia-js`) | Generates natural English narration audio plus millisecond-accurate word timestamps (`{ word, startMs, endMs }`) for exact animation and caption-highlight syncing. |
| **2D Video Renderer** | **HyperFrames** (`hyperframes`) | Deterministic HTML/CSS/SVG/JS → 1080×1920 MP4 rendering via headless Chrome + FFmpeg, with built-in `doctor`, `lint`, and `animation-map` choreography auditing. |
| **Motion & Playback** | `gsap` + `lottie-web` (optional: `plotly.js-dist-min`) | GSAP choreographs all timelines, camera pans, SVG arrow drawing (`DrawSVG`), shape morphing (`MorphSVG`), and caption highlights; `lottie-web` plays animated icons scrubbed by GSAP. |

---

## 5. Zero-Storage Ephemeral Asset & SFX Architecture

No persistent asset database or asset bucket is created in V0.1. Every video render job resolves visual assets on demand using **bundled npm packages** and **ephemeral `/tmp/<videoId>/` fetches (or direct inline SVG/JSON injection)**, then deletes `/tmp/<videoId>/` immediately after the MP4 uploads.

**Golden Rule for AI Scene Generation:** The AI may hand-write SVG **only** for structural diagram geometry (boxes, connector arrows, axes, timelines, flow paths). Every object, icon, brand logo, or visual metaphor **must** come from the Asset Resolver below.

### Strictly Separated Functional Hierarchy

| Role | Priority Chain | Loading Strategy |
| :--- | :--- | :--- |
| **1. Video Renderer** | **HyperFrames** | Runs inside Trigger.dev worker via headless Chrome + FFmpeg. |
| **2. Motion & Choreography** | **GSAP** (primary timeline) + **`lottie-web`** (Lottie runtime) | Drives all element entrances, staggers, SVG strokes, and frame-locked Lottie playback. |
| **3. Animated Icons** *(primary hero visual nouns)* | 1. **Lordicon API** *(or IconScout API)* → 2. **LottieFiles** → 3. **`useAnimations`** (bundled MIT fallback) | Ephemeral Lottie JSON downloaded to `/tmp/<videoId>/` or inlined, scrubbed by GSAP. |
| **4. Static Concept & UI Icons** *(supporting diagram boxes)* | **`@iconify/json`** (or `api.iconify.design`), strictly locked to **one** set (`ph:` Phosphor Duotone or `mingcute:`) | Resolved from npm in memory and injected as **inline `<svg>`** (never `<img>`) so GSAP can dynamically tint strokes/fills mid-narration. |
| **5. Tech Logos & Cloud Architecture Symbols** | 1. **`thesvg`** (`thesvg.org` / npm — 7,400+ dev logos + AWS/Azure/GCP/K8s icons) → 2. **Iconify** (`devicon:` / `simple-icons:`) | Resolved on demand for named tools (PostgreSQL, Docker, AWS S3, Kubernetes, etc.). *License note: render AWS icons unmodified inside dark cards (CC-BY-ND-2.0).* |
| **6. 2D Illustrations & Metaphors** *(fallback only)* | **Recraft API** (`V4.1 Vector` / `V4 Styles`, requesting `response_format: "b64_json"`) | Triggered only when a beat needs a custom metaphor icon libraries cannot cover; returns inline editable SVG directly with zero storage. |
| **7. Data Plots & Curves** | 1. **Inline SVG + GSAP** (primary) → 2. **Plotly.js** (secondary, only for dense multi-variable plots) | Draws Big-O curves, comparisons, and timelines in sync with narration. |
| **8. Motion Sound Effects (SFX)** | **HyperFrames built-in 19-file SFX library + Openverse** | Zero manual audio downloads. AI Director selects from functional cue intents (`transition_whoosh`, `node_pop`, `keyword_chime`, `packet_pulse`, `alert_buzz`) synced to GSAP timestamps. |
| **9. Video Typography** *(technical HyperFrames requirement)* | **`@fontsource/plus-jakarta-sans`** + **`@fontsource/jetbrains-mono`** | Bundled locally inside the worker because HyperFrames fails closed (`FONT_FETCH_FAILED`) if an external web font fails to load. |

---

## 6. End-to-End System & Pipeline Architecture

```text
[User Browser (Mobile / Desktop)]
        │
        │ 1. POST /api/sessions (multipart PDF)
        ▼
[Next.js API Route -> src/backend/controllers/sessionController.ts]
        │  - Uploads PDF to Supabase Storage (akuru-media/sessions/<id>/source.pdf)
        │  - Inserts `sessions` row (status: 'extracting') in Supabase Postgres
        │  - Triggers Trigger.dev task `process-pdf`
        │  - Returns { sessionId } in < 2s
        ▼
[Trigger.dev Orchestrator: process-pdf]
        │
        ├─► Step 1: Gemini Native PDF Ingestion
        │     Reads full PDF (text + diagrams as visual blueprints)
        │     Outputs Zod-validated AKUs[] + TerminologyRegistry[]
        │     Saves AKUs to Postgres; updates session status -> 'planning'
        │
        ├─► Step 2: Gemini Curriculum & Reel Planner
        │     Maps 100% of AKUs into N logical 30–45s (<=60s) video specs
        │     Inserts `videos` rows (order_index 1..N, status: 'queued')
        │     Updates session status -> 'generating'
        │
        └─► Step 3: Parallel Fan-Out (Video #1 Priority)
              Triggers `render-video` for Video #1 immediately, then fans out #2..N
              ▼
        [Trigger.dev Worker: render-video (per reel)]
              1. Script & Beat Plan (Gemini): 2–3s hook + conversational script + verbatim terms + asset manifest + SFX cues
              2. Narration & Timing (Cartesia Sonic): MP3/WAV audio + exact word-level timestamps
              3. Ephemeral Asset Resolver: Fetches Lottie JSON / inline SVGs / Recraft fallback into /tmp/<videoId>/
              4. Bespoke Scene Authoring (Gemini): Writes HyperFrames HTML/CSS/SVG + GSAP timeline synced to Cartesia timestamps + highlighted exam captions
              5. 2-Step Automated QA Loop:
                 a) Structural Audit: `hyperframes lint` + `animation-map` (catches dead frames >2.5s & bounds issues)
                 b) Vision Critic Pass: Captures 5–6 keyframe PNGs via headless Chrome -> Gemini Vision checks for clipped text, overlaps, or broken diagrams -> patches HTML if needed
              6. Render MP4: HyperFrames renders 1080×1920 H.264 `faststart` MP4
              7. Publish & Cleanup: Uploads MP4 to Supabase Storage (`akuru-media/sessions/<id>/video-<n>.mp4`), updates `videos.status = 'ready'`, wipes `/tmp/<videoId>/`
        │
        ▼
[Browser Polls GET /api/sessions/[id] every 2–3s]
        │  - Shows live pipeline stages
        │  - Launches 9:16 swipe feed the instant Video #1 is `ready`
        │  - Dynamically appends Videos #2..N as each completes
```

---

## 7. Unified Single-Repo Folder Structure

Combines **Next.js App Router** with the clean MVC and frontend folder separation inspired by `Project Demo.md`—no Express server, no duplicate `package.json`, no CORS proxy:

```text
akuru/
├── plan.md                              # This master blueprint
├── HYPERFRAMES.md                       # Concise HyperFrames CLI, GSAP/Lottie, SFX & 9:16 safe-zone reference for coding agents
├── .env.example                         # Safe template of all env vars (committed)
├── .env.local                           # Real secrets (strictly gitignored)
├── .gitignore
├── next.config.ts
├── postcss.config.mjs
├── tsconfig.json
├── package.json                         # Single package.json for web app, API routes & Trigger.dev tasks
├── trigger.config.ts                    # Trigger.dev config with puppeteer() & ffmpeg() build extensions
├── supabase/
│   └── schema.sql                       # Idempotent Postgres DDL for sessions, akus, videos
└── src/
    ├── app/
    │   ├── layout.tsx                   # Root Next.js layout
    │   ├── globals.css                  # `@import "tailwindcss";`
    │   ├── page.tsx                     # Screen 1: PDF Upload (Phase 0 starts as simple setup status check)
    │   ├── s/
    │   │   └── [sessionId]/
    │   │       └── page.tsx             # Screens 2 & 3: Live Progress -> Progressive 9:16 Vertical Feed
    │   └── api/                         # Thin Next.js Route Handlers (replaces Express routes/)
    │       ├── health/
    │       │   └── route.ts             # GET /api/health
    │       ├── sessions/
    │       │   ├── route.ts             # POST /api/sessions
    │       │   └── [id]/
    │       │       └── route.ts         # GET /api/sessions/[id]
    │       └── videos/
    │           └── [id]/
    │               └── retry/
    │                   └── route.ts     # POST /api/videos/[id]/retry (optional resilience route)
    ├── backend/                         # Server-only modules (never imported by client components)
    │   ├── config/
    │   │   ├── env.ts                   # Zod env validator (graceful diagnostics in /api/health)
    │   │   └── db.ts                    # Supabase admin client (Postgres + Storage helpers)
    │   ├── controllers/
    │   │   └── sessionController.ts     # Upload validation, storage write, DB insert, Trigger dispatch
    │   ├── models/
    │   │   └── schemas.ts               # Shared Zod schemas (Session, AKU, Terminology, VideoPlan, Script)
    │   ├── services/
    │   │   ├── gemini.ts                # Native PDF upload, AKU extraction, planning, scene coding, Vision QA
    │   │   ├── cartesia.ts              # Sonic TTS + word-level timestamp extractor
    │   │   ├── assetResolver.ts         # Ephemeral resolver (Lordicon/LottieFiles/useAnimations, Iconify, theSVG, Recraft)
    │   │   └── hyperframesRunner.ts     # Temp workspace builder, lint/animation-map, keyframe capture, MP4 render & cleanup
    │   └── utils/
    │       └── errors.ts                # Structured HTTP error helper & logger
    ├── trigger/                         # Trigger.dev background worker tasks
    │   ├── ping.ts                      # Phase 0 smoke task
    │   ├── processPdf.ts                # Orchestrator: PDF -> AKUs -> Plan -> Fan-out render tasks
    │   └── renderVideo.ts               # Per-reel worker: Script -> Audio -> Assets -> HyperFrames -> QA -> Upload
    ├── components/                      # Frontend React components
    │   ├── UploadDropzone.tsx
    │   ├── ProgressView.tsx
    │   ├── VerticalFeed.tsx
    │   ├── VideoCard.tsx
    │   └── Loading.tsx
    ├── context/
    │   └── SessionContext.tsx           # Active session & progressive video list state
    ├── hooks/
    │   └── useSession.ts                # Polling hook for /api/sessions/[id]
    ├── services/
    │   └── api.ts                       # Centralized frontend fetch client (/api/health, /api/sessions)
    └── utils/
        └── format.ts                    # File size, duration & safe helper utilities
```

---

## 8. Database Schema & API Contracts

### Supabase Postgres Schema (`supabase/schema.sql`)

Three lightweight tables—zero user/auth tables:

```sql
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- 1. Anonymous PDF-to-Feed Sessions
CREATE TABLE IF NOT EXISTS sessions (
  id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  pdf_filename      text NOT NULL,
  pdf_storage_path  text NOT NULL,
  page_count        integer,
  status            text NOT NULL DEFAULT 'extracting'
                    CHECK (status IN ('extracting', 'planning', 'generating', 'completed', 'failed')),
  terminology_json  jsonb NOT NULL DEFAULT '[]'::jsonb,
  total_videos      integer NOT NULL DEFAULT 0,
  error_message     text,
  created_at        timestamptz NOT NULL DEFAULT now(),
  updated_at        timestamptz NOT NULL DEFAULT now()
);

-- 2. Atomic Knowledge Units (Lossless Concept Registry)
CREATE TABLE IF NOT EXISTS akus (
  id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id        uuid NOT NULL REFERENCES sessions(id) ON DELETE CASCADE,
  aku_code          text NOT NULL,                 -- e.g., 'AKU-01'
  title             text NOT NULL,
  category          text NOT NULL,                 -- 'definition' | 'process' | 'comparison' | 'diagram' | 'example' | 'formula' | 'exception'
  source_pages      integer[] NOT NULL DEFAULT '{}',
  content_json      jsonb NOT NULL,                -- core facts, verbatim terms, diagram blueprint notes
  created_at        timestamptz NOT NULL DEFAULT now()
);

-- 3. Individual 9:16 Reels
CREATE TABLE IF NOT EXISTS videos (
  id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id        uuid NOT NULL REFERENCES sessions(id) ON DELETE CASCADE,
  order_index       integer NOT NULL,              -- 1..N (Video #1 rendered first)
  title             text NOT NULL,
  hook_text         text,
  aku_ids           uuid[] NOT NULL DEFAULT '{}',  -- Guarantees 100% AKU coverage auditability
  duration_seconds  real,
  status            text NOT NULL DEFAULT 'queued'
                    CHECK (status IN ('queued', 'scripting', 'voicing', 'rendering', 'qa', 'ready', 'failed')),
  video_url         text,                          -- Public Supabase Storage MP4 URL
  audio_url         text,                          -- Optional narration audio URL
  script_json       jsonb,                         -- Narration, verbatim terms, word timestamps, asset manifest
  qa_report_json    jsonb,                         -- animation-map + Vision QA results
  error_message     text,
  created_at        timestamptz NOT NULL DEFAULT now(),
  updated_at        timestamptz NOT NULL DEFAULT now(),
  UNIQUE (session_id, order_index)
);

CREATE INDEX IF NOT EXISTS idx_akus_session_id ON akus(session_id);
CREATE INDEX IF NOT EXISTS idx_videos_session_order ON videos(session_id, order_index);
```

### Custom REST API Endpoints (`src/app/api/`)

| Endpoint | Method | Request | Response |
| :--- | :--- | :--- | :--- |
| `/api/health` | `GET` | None | `{ status: "ok", env: { ...booleans }, supabase: "connected" \| "not_configured" \| "error" }` |
| `/api/sessions` | `POST` | `multipart/form-data` (`file`: PDF ≤ 20 MB) | `201 Created`: `{ sessionId, status: "extracting" }` |
| `/api/sessions/[id]` | `GET` | Route param `id` (UUID) | `200 OK`: `{ session, akusCount, videos: [{ id, orderIndex, title, status, durationSeconds, videoUrl }] }` |
| `/api/videos/[id]/retry` | `POST` | Route param `id` (UUID) | `202 Accepted`: resets failed video to `queued` and re-triggers `render-video` |

---

## 9. Core Prototype User Flows (Functional Spec)

1. **Upload Screen (`/`):**
   - Accepts a single `.pdf` file via file picker or drag-and-drop.
   - Displays selected filename and file size before submission; blocks non-PDF files or files above the prototype size cap.
   - Calls `POST /api/sessions` via `src/services/api.ts` and navigates to `/s/[sessionId]`.
2. **Generation Progress View (`/s/[sessionId]` while Video #1 is pending):**
   - Polls `GET /api/sessions/[id]` every 2–3 seconds via `useSession()`.
   - Reflects real pipeline states: *Reading PDF & Extracting Concepts → Planning Reels → Generating Reel 1 of N*.
   - Displays planned reel titles once `planning` finishes.
   - Automatically switches to the Vertical Feed the moment Video #1 reaches `status === "ready"`.
3. **Progressive 9:16 Vertical Swipe Feed (`/s/[sessionId]` once Video #1 is ready):**
   - Full-viewport vertical snap-scroll container (`snap-y snap-mandatory`, `overscroll-behavior-y: contain`) supporting mobile swipe and desktop keyboard navigation (`↑` / `↓` / `Space`).
   - Uses `IntersectionObserver` to auto-play only the active reel in view, pause off-screen reels, and preload the next ready reel.
   - Supports tap-to-pause/play and mute/unmute controls.
   - Dynamically appends Videos #2..N to the bottom of the feed as background polling reports them `ready`, showing a clean "Generating next reel..." placeholder card if the student swipes past the currently completed videos.

---

## 10. Environment Variables & Setup Guide

### Prerequisites (Local Machine)
1. **Node.js `v22+`** (`node -v`) — strictly required by HyperFrames.
2. **pnpm** (`pnpm -v`).
3. **FFmpeg** on `PATH` (`ffmpeg -version`).
4. **HyperFrames Local Check:** `npx hyperframes doctor` (verifies Node, FFmpeg, and headless Chrome/Chromium; no HeyGen account required).
5. **Supabase Bucket:** Create public bucket `akuru-media` in **Supabase → Storage → Buckets** and run `supabase/schema.sql` in **Supabase → SQL Editor**.

### Master `.env.local` Template (Must Be in `.gitignore`)

```env
# --- Supabase (Postgres + Storage) ---
DATABASE_URL="postgresql://..."
NEXT_PUBLIC_SUPABASE_URL="https://xxxx.supabase.co"
NEXT_PUBLIC_SUPABASE_ANON_KEY="eyJ..."
SUPABASE_SERVICE_ROLE_KEY="eyJ..."
SUPABASE_STORAGE_BUCKET="akuru-media"

# --- Background Jobs & Render Worker (Trigger.dev) ---
TRIGGER_PROJECT_REF="proj_..."
TRIGGER_SECRET_KEY="tr_dev_..."

# --- AI & Narration ---
GEMINI_API_KEY=""
GEMINI_MODEL="gemini-3.8-flash"          # Configure to your preferred active Gemini model ID
CARTESIA_API_KEY=""
CARTESIA_VOICE_ID=""
CARTESIA_MODEL_ID="sonic-3.6"

# --- Ephemeral Dynamic Assets ---
LORDICON_API_TOKEN=""                    # or ICONSCOUT_API_KEY=""
RECRAFT_API_KEY=""
```

### Trigger.dev Worker Configuration (`trigger.config.ts`)
Uses Trigger.dev's official build extensions so headless Chrome and FFmpeg are baked directly into the worker container (no AWS Lambda required for V0.1):

```ts
import { defineConfig } from "@trigger.dev/sdk";
import { ffmpeg } from "@trigger.dev/build/extensions/core";
import { puppeteer } from "@trigger.dev/build/extensions/puppeteer";

export default defineConfig({
  project: process.env.TRIGGER_PROJECT_REF!,
  dirs: ["./src/trigger"],
  maxDuration: 300,
  build: {
    extensions: [puppeteer(), ffmpeg()],
  },
});
```

### Core Packages to Install (`pnpm add`)
- **App & DB:** `zod`, `@supabase/supabase-js`
- **AI & Voice:** `@google/genai`, `@cartesia/cartesia-js`
- **Background Jobs:** `@trigger.dev/sdk`, `@trigger.dev/build`
- **2D Video & Motion:** `hyperframes`, `gsap`, `lottie-web`
- **Bundled Icons & Video Fonts:** `@iconify/json`, `@fontsource/plus-jakarta-sans`, `@fontsource/jetbrains-mono` *(add `thesvg` or fetch its CDN manifest directly in `assetResolver.ts`)*

---

## 11. Phased Implementation Roadmap & Coding Agent Allocation

### Build Order
- **Phase 0 — Bootstrap & Smoke Test:** Initialize Next.js + Tailwind v4 + TypeScript repo, create full folder skeleton, install packages, add `supabase/schema.sql`, `trigger.config.ts`, `.env.example`/`.env.local`, `GET /api/health`, and a minimal verification home page. Confirm `pnpm tsc --noEmit`, `pnpm build`, and `pnpm dev` run cleanly on `http://localhost:3000`.
- **Phase 1 — Upload & Session Foundation:** Implement `POST /api/sessions` (upload PDF to `akuru-media`, create DB row, dispatch Trigger.dev task) and `GET /api/sessions/[id]`, plus the Upload and Progress screens wired through `src/services/api.ts`.
- **Phase 2 — Lossless PDF-to-AKU & Curriculum Planner:** Build `gemini.ts` native PDF ingestion to extract AKUs + Terminology Registry and plan 100%-coverage 30–45s video specs into Postgres.
- **Phase 3 — Single-Reel Video Engine (Quality Proof):** Build `cartesia.ts` (audio + word timestamps), `assetResolver.ts` (ephemeral Lottie + inline Iconify/theSVG + Recraft fallback), and `hyperframesRunner.ts` (Gemini bespoke HTML/GSAP/Lottie scene authoring + `animation-map`/Vision QA loop + MP4 render + `/tmp` cleanup). Validate visual craft on 1 real CS PDF reel before scaling.
- **Phase 4 — Parallel Fan-Out Orchestration:** Wire `processPdf.ts` to trigger `renderVideo.ts` with Video #1 priority and concurrent rendering for Videos #2..N, updating `videos.status` in Postgres as each reel finishes.
- **Phase 5 — Progressive 9:16 Vertical Feed & E2E Polish:** Build `VerticalFeed.tsx` + `VideoCard.tsx` with snap-scroll, `IntersectionObserver` playback, mobile safe areas, and end-to-end testing on 2 real CS theory PDFs.

### Recommended Coding Agent Routing
- **Gemini 4 Hydrogen (Antigravity — Primary):** HyperFrames + GSAP + Lottie scene generation prompts, Vision QA feedback loop, visual debugging, and the 9:16 vertical swipe feed.
- **GPT-6 Luna / GPT-5.6 Luna (Codex — Secondary):** Next.js API routes, Trigger.dev parallel fan-out queues, Cartesia word-timestamp synchronization math, and tricky multi-file TypeScript debugging.
- **DeepSeek V4.1 Flash High (Free Workhorse):** Ephemeral asset resolver adapters (Lordicon, Iconify, `theSVG`, Recraft), Zod schemas, and utility boilerplate.
- **Flint 1.1:** Quick isolated bug fixes and Supabase SQL tweaks.
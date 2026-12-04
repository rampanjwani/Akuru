import { getEnv } from "@/backend/config/env";
import type { AssetManifestItem } from "@/backend/models/schemas";

export interface ResolvedAsset {
  id: string;
  role: AssetManifestItem["role"];
  label: string;
  kind: "lottie" | "svg";
  svg?: string;
  lottieJson?: Record<string, unknown>;
}

let cachedPhJson: {
  width?: number;
  height?: number;
  icons: Record<string, { body: string; width?: number; height?: number }>;
} | null = null;

function getPhIcons() {
  if (!cachedPhJson) {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    cachedPhJson = require("@iconify/json/json/ph.json");
  }
  return cachedPhJson!;
}

/**
 * Resolves a Phosphor icon from bundled @iconify/json as an inline SVG.
 */
function resolvePhosphorSvg(iconName: string): string {
  const ph = getPhIcons();
  const normalized = iconName
    .replace(/^ph:/, "")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, "-");

  const candidates = [
    `${normalized}-duotone`,
    normalized,
    `${normalized}-bold`,
    "cpu-duotone",
    "cpu",
  ];

  for (const key of candidates) {
    const entry = ph.icons[key];
    if (entry?.body) {
      const w = entry.width ?? ph.width ?? 256;
      const h = entry.height ?? ph.height ?? 256;
      return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="100%" height="100%" fill="currentColor">${entry.body}</svg>`;
    }
  }

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 256 256" width="100%" height="100%" fill="none" stroke="currentColor" stroke-width="16"><rect x="48" y="48" width="160" height="160" rx="24"/></svg>`;
}

/**
 * Sanitizes an external/bundled SVG string so it scales cleanly inside containers.
 */
function sanitizeSvg(rawSvg: string): string {
  let svg = rawSvg
    .replace(/<\?xml[^>]*\?>/gi, "")
    .replace(/<!DOCTYPE[^>]*>/gi, "")
    .trim();

  if (!svg.startsWith("<svg")) {
    return resolvePhosphorSvg("cpu");
  }

  // Ensure responsive sizing without hardcoded pixel dimensions
  svg = svg
    .replace(/\s(width|height)=["'][^"']*["']/gi, "")
    .replace("<svg", '<svg width="100%" height="100%"');

  return svg;
}

/**
 * Attempts to resolve a tech/brand SVG from the bundled `thesvg` package.
 */
function tryResolveTheSvg(query: string): string | null {
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const thesvg = require("thesvg") as Record<
      string,
      { svg?: string; variants?: Record<string, { svg?: string }> }
    >;
    const slug = query
      .toLowerCase()
      .trim()
      .replace(/[^a-z0-9]+/g, "_")
      .replace(/^_+|_+$/g, "");
    const compact = slug.replace(/_/g, "");

    const entry = thesvg[slug] ?? thesvg[compact];
    const svgStr =
      entry?.svg ??
      entry?.variants?.default?.svg ??
      entry?.variants?.dark?.svg;
    if (svgStr && typeof svgStr === "string") {
      return sanitizeSvg(svgStr);
    }
  } catch {
    // Fall through to Phosphor
  }
  return null;
}

/**
 * Queries Lordicon API for an animated Lottie JSON matching the query.
 */
async function tryResolveLordicon(
  query: string,
): Promise<Record<string, unknown> | null> {
  const token = getEnv().LORDICON_API_TOKEN;
  if (!token) return null;

  try {
    const url = `https://api.lordicon.com/v1/icons?search=${encodeURIComponent(query)}&per_page=3`;
    const res = await fetch(url, {
      headers: { Authorization: `Bearer ${token}` },
      signal: AbortSignal.timeout(5000),
    });
    if (!res.ok) return null;
    const data = (await res.json()) as {
      icons?: Array<{ files?: { json?: string } }>;
    };
    const jsonUrl = data.icons?.[0]?.files?.json;
    if (!jsonUrl) return null;

    const lottieRes = await fetch(jsonUrl, {
      signal: AbortSignal.timeout(5000),
    });
    if (!lottieRes.ok) return null;
    const lottieJson = (await lottieRes.json()) as Record<string, unknown>;
    if (lottieJson && typeof lottieJson === "object" && "layers" in lottieJson) {
      return lottieJson;
    }
  } catch {
    // Graceful fallback to Phosphor
  }
  return null;
}

/**
 * Calls Recraft API for a vector SVG illustration (used only for metaphor_scene).
 */
async function tryResolveRecraftVector(query: string): Promise<string | null> {
  const apiKey = getEnv().RECRAFT_API_KEY;
  if (!apiKey) return null;

  try {
    const res = await fetch(
      "https://external.api.recraft.ai/v1/images/generations",
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${apiKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          prompt: `Clean minimalist flat 2D technical vector diagram illustration of ${query}, dark studio aesthetic, high contrast cyan and amber accents, crisp geometric shapes, no text`,
          model: "recraftv3",
          style: "vector_illustration",
          response_format: "b64_json",
        }),
        signal: AbortSignal.timeout(12000),
      },
    );
    if (!res.ok) return null;

    const payload = (await res.json()) as {
      data?: Array<{ b64_json?: string }>;
    };
    const b64 = payload.data?.[0]?.b64_json;
    if (!b64) return null;
    const decoded = Buffer.from(b64, "base64").toString("utf8");
    if (decoded.includes("<svg")) {
      return sanitizeSvg(decoded);
    }
  } catch {
    // Graceful fallback to Phosphor
  }
  return null;
}

/**
 * Resolves all items in a reel's asset manifest into inline SVGs or Lottie JSONs.
 */
export async function resolveAssetManifest(
  manifest: AssetManifestItem[],
): Promise<ResolvedAsset[]> {
  const results: ResolvedAsset[] = [];

  for (const item of manifest) {
    if (item.role === "hero_icon") {
      const lottieJson = await tryResolveLordicon(item.query);
      if (lottieJson) {
        results.push({
          id: item.id,
          role: item.role,
          label: item.label,
          kind: "lottie",
          lottieJson,
        });
        continue;
      }
      results.push({
        id: item.id,
        role: item.role,
        label: item.label,
        kind: "svg",
        svg: resolvePhosphorSvg(item.fallback_ph_icon || item.query),
      });
      continue;
    }

    if (item.role === "diagram_node") {
      const brandSvg = tryResolveTheSvg(item.query);
      if (brandSvg) {
        results.push({
          id: item.id,
          role: item.role,
          label: item.label,
          kind: "svg",
          svg: brandSvg,
        });
        continue;
      }
      results.push({
        id: item.id,
        role: item.role,
        label: item.label,
        kind: "svg",
        svg: resolvePhosphorSvg(item.fallback_ph_icon || item.query),
      });
      continue;
    }

    // metaphor_scene -> Recraft vector with Phosphor fallback
    const recraftSvg = await tryResolveRecraftVector(item.query);
    results.push({
      id: item.id,
      role: item.role,
      label: item.label,
      kind: "svg",
      svg: recraftSvg ?? resolvePhosphorSvg(item.fallback_ph_icon || item.query),
    });
  }

  return results;
}

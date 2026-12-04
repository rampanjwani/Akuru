"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  ArrowDown,
  ArrowUp,
  CheckCircle,
  CircleNotch,
  Plus,
} from "@phosphor-icons/react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Separator } from "@/components/ui/separator";
import { VideoCard } from "@/components/VideoCard";
import type { SessionDetailResponse } from "@/services/api";

interface VideoFeedProps {
  detail: SessionDetailResponse;
  onRefresh: () => void;
}

export function VideoFeed({ detail, onRefresh }: VideoFeedProps) {
  const { session, akus, videos, coverage } = detail;
  const containerRef = useRef<HTMLDivElement | null>(null);
  const slideRefs = useRef<Array<HTMLDivElement | null>>([]);
  const [activeIndex, setActiveIndex] = useState(0);
  const [muted, setMuted] = useState(true);

  const terminology = session.terminology_registry ?? [];
  const activeVideo = videos[activeIndex] ?? videos[0];
  const readyCount = videos.filter((v) => v.status === "ready").length;
  const stillGenerating = videos.some(
    (v) => v.status !== "ready" && v.status !== "failed",
  );

  const scrollToIndex = useCallback(
    (idx: number) => {
      const clamped = Math.max(0, Math.min(videos.length - 1, idx));
      const target = slideRefs.current[clamped];
      if (target) {
        target.scrollIntoView({ behavior: "smooth", block: "start" });
      }
    },
    [videos.length],
  );

  // IntersectionObserver to detect active reel in snap container
  useEffect(() => {
    const root = containerRef.current;
    if (!root) return;

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting && entry.intersectionRatio >= 0.6) {
            const idx = Number(entry.target.getAttribute("data-index"));
            if (Number.isFinite(idx)) {
              setActiveIndex(idx);
            }
          }
        }
      },
      { root, threshold: [0.6] },
    );

    for (const el of slideRefs.current) {
      if (el) observer.observe(el);
    }

    return () => observer.disconnect();
  }, [videos.length]);

  // Desktop keyboard shortcuts
  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "ArrowDown") {
        e.preventDefault();
        scrollToIndex(activeIndex + 1);
      } else if (e.key === "ArrowUp") {
        e.preventDefault();
        scrollToIndex(activeIndex - 1);
      } else if (e.key === "m" || e.key === "M") {
        setMuted((m) => !m);
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [activeIndex, scrollToIndex]);

  const activeAkus = akus.filter((a) =>
    (activeVideo?.aku_indices ?? []).includes(a.aku_index),
  );

  return (
    <div className="min-h-dvh bg-background text-foreground flex flex-col md:flex-row md:items-center md:justify-center md:gap-8 md:px-8">
      {/* Mobile Top Progress Pill + Upload New */}
      <header className="md:hidden fixed top-0 inset-x-0 z-30 flex items-center justify-between px-3 pt-[max(0.75rem,env(safe-area-inset-top))] pointer-events-none">
        <div className="pointer-events-auto flex items-center gap-2 rounded-full bg-card/90 border border-border px-3 py-1.5">
          <span className="text-xs font-mono font-medium">
            Reel {activeIndex + 1}/{videos.length}
          </span>
          <span className="text-xs font-mono text-primary">
            {coverage.coveragePercent}% AKUs
          </span>
          {stillGenerating && (
            <CircleNotch size={13} className="text-primary animate-spin" />
          )}
        </div>
        <Link href="/" className="pointer-events-auto">
          <Button
            type="button"
            variant="secondary"
            size="icon"
            aria-label="Upload new PDF"
            className="size-11 rounded-full bg-card/90 border border-border"
          >
            <Plus size={18} />
          </Button>
        </Link>
      </header>

      {/* 9:16 Vertical Feed Stage */}
      <div className="relative w-full h-dvh md:w-auto md:h-[88dvh] md:aspect-[9/16] md:rounded-2xl md:border md:border-border overflow-hidden bg-[#0B0E14] shrink-0">
        <div
          ref={containerRef}
          className="w-full h-full snap-y snap-mandatory overflow-y-scroll overscroll-y-contain"
        >
          {videos.map((video, idx) => (
            <div
              key={video.id}
              ref={(el) => {
                slideRefs.current[idx] = el;
              }}
              data-index={idx}
              className="w-full h-full snap-start snap-always shrink-0"
            >
              <VideoCard
                video={video}
                akus={akus}
                terminology={terminology}
                isActive={idx === activeIndex}
                muted={muted}
                onToggleMute={() => setMuted((m) => !m)}
                onRetryTriggered={onRefresh}
              />
            </div>
          ))}
        </div>
      </div>

      {/* Desktop Navigation & Side Inspector */}
      <aside className="hidden md:flex flex-col gap-4 w-full max-w-md h-[88dvh]">
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0">
            <h1 className="text-base font-semibold truncate">
              {session.document_title || session.pdf_filename}
            </h1>
            <p className="text-xs font-mono text-muted-foreground">
              {readyCount}/{videos.length} reels ready ·{" "}
              {coverage.coveragePercent}% AKU coverage
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <Button
              type="button"
              variant="outline"
              size="icon"
              className="size-11 cursor-pointer"
              aria-label="Previous reel"
              disabled={activeIndex <= 0}
              onClick={() => scrollToIndex(activeIndex - 1)}
            >
              <ArrowUp size={18} />
            </Button>
            <Button
              type="button"
              variant="outline"
              size="icon"
              className="size-11 cursor-pointer"
              aria-label="Next reel"
              disabled={activeIndex >= videos.length - 1}
              onClick={() => scrollToIndex(activeIndex + 1)}
            >
              <ArrowDown size={18} />
            </Button>
            <Link href="/">
              <Button type="button" variant="secondary" className="h-11 gap-1.5 cursor-pointer">
                <Plus size={16} />
                New PDF
              </Button>
            </Link>
          </div>
        </div>

        <Card className="bg-card border-border flex-1 min-h-0 flex flex-col">
          <CardHeader className="pb-3">
            <div className="flex items-center justify-between gap-2">
              <CardTitle className="text-sm font-semibold">
                Reel #{activeVideo?.video_index}: {activeVideo?.title}
              </CardTitle>
              <Badge
                variant="outline"
                className="font-mono text-[10px] text-emerald-400 border-emerald-500/40 gap-1"
              >
                <CheckCircle size={12} weight="fill" />
                {coverage.mappedAkus}/{coverage.totalAkus} AKUs
              </Badge>
            </div>
          </CardHeader>
          <CardContent className="flex-1 min-h-0">
            <ScrollArea className="h-full pr-3">
              <div className="space-y-4">
                <div className="space-y-2.5">
                  <p className="text-xs font-mono uppercase text-muted-foreground">
                    Concepts in this reel
                  </p>
                  {activeAkus.map((aku) => (
                    <div
                      key={aku.id}
                      className="rounded-lg border border-border bg-secondary/50 p-3 space-y-1"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-foreground">
                          {aku.title}
                        </span>
                        <Badge
                          variant="outline"
                          className="font-mono text-[10px]"
                        >
                          AKU-{aku.aku_index}
                        </Badge>
                      </div>
                      <p className="text-xs text-muted-foreground leading-relaxed">
                        {aku.core_explanation}
                      </p>
                    </div>
                  ))}
                </div>

                {terminology.length > 0 && (
                  <>
                    <Separator />
                    <div className="space-y-2">
                      <p className="text-xs font-mono uppercase text-muted-foreground">
                        Terminology Registry ({terminology.length})
                      </p>
                      {terminology.map((t) => (
                        <div
                          key={t.term}
                          className="text-xs border-l-2 border-primary/50 pl-2.5 py-0.5"
                        >
                          <span className="font-semibold text-foreground">
                            {t.term}:{" "}
                          </span>
                          <span className="text-muted-foreground">
                            {t.definition}
                          </span>
                        </div>
                      ))}
                    </div>
                  </>
                )}
              </div>
            </ScrollArea>
          </CardContent>
        </Card>
      </aside>
    </div>
  );
}

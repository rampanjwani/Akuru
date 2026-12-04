"use client";

import { useEffect, useRef, useState } from "react";
import {
  ArrowCounterClockwise,
  BookOpenText,
  CircleNotch,
  Pause,
  Play,
  SpeakerHigh,
  SpeakerSlash,
  WarningCircle,
} from "@phosphor-icons/react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Separator } from "@/components/ui/separator";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import {
  retryVideo,
  type AkuRecord,
  type TerminologyRecord,
  type VideoRecord,
} from "@/services/api";
import { formatDuration } from "@/utils/format";

interface VideoCardProps {
  video: VideoRecord;
  akus: AkuRecord[];
  terminology: TerminologyRecord[];
  isActive: boolean;
  muted: boolean;
  onToggleMute: () => void;
  onRetryTriggered: () => void;
}

export function VideoCard({
  video,
  akus,
  terminology,
  isActive,
  muted,
  onToggleMute,
  onRetryTriggered,
}: VideoCardProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [paused, setPaused] = useState(false);
  const [retrying, setRetrying] = useState(false);

  const reelAkus = akus.filter((a) =>
    (video.aku_indices ?? []).includes(a.aku_index),
  );

  useEffect(() => {
    const el = videoRef.current;
    if (!el || video.status !== "ready") return;

    if (isActive) {
      el.currentTime = el.currentTime || 0;
      el.play()
        .then(() => setPaused(false))
        .catch(() => setPaused(true));
    } else {
      el.pause();
    }
  }, [isActive, video.status]);

  useEffect(() => {
    const el = videoRef.current;
    if (el) {
      el.muted = muted;
    }
  }, [muted]);

  function handleTapPlayPause() {
    const el = videoRef.current;
    if (!el) return;
    if (el.paused) {
      el.play()
        .then(() => setPaused(false))
        .catch(() => undefined);
    } else {
      el.pause();
      setPaused(true);
    }
  }

  function handleReplay() {
    const el = videoRef.current;
    if (!el) return;
    el.currentTime = 0;
    el.play()
      .then(() => setPaused(false))
      .catch(() => undefined);
  }

  async function handleRetry() {
    setRetrying(true);
    try {
      await retryVideo(video.id);
      onRetryTriggered();
    } finally {
      setRetrying(false);
    }
  }

  if (video.status === "failed") {
    return (
      <div className="relative w-full h-full bg-card flex flex-col items-center justify-center p-6 text-center gap-4">
        <WarningCircle size={36} className="text-destructive" />
        <div className="space-y-1 max-w-xs">
          <p className="text-sm font-semibold text-foreground">
            Reel #{video.video_index}: {video.title}
          </p>
          <p className="text-xs text-muted-foreground">
            {video.error_message || "Rendering failed"}
          </p>
        </div>
        <Button
          type="button"
          onClick={handleRetry}
          disabled={retrying}
          className="h-11 gap-2 cursor-pointer"
        >
          <ArrowCounterClockwise size={16} />
          {retrying ? "Re-queueing..." : "Retry Reel"}
        </Button>
      </div>
    );
  }

  if (video.status !== "ready" || !video.video_url) {
    return (
      <div className="relative w-full h-full bg-card flex flex-col items-center justify-center p-6 text-center gap-3">
        <CircleNotch size={32} className="text-primary animate-spin" />
        <div className="space-y-1 max-w-xs">
          <p className="text-sm font-semibold text-foreground">
            Reel #{video.video_index}: {video.title}
          </p>
          <p className="text-xs font-mono text-muted-foreground uppercase">
            Status: {video.status}
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="relative w-full h-full bg-[#0B0E14] select-none overflow-hidden">
      <video
        ref={videoRef}
        src={video.video_url}
        playsInline
        loop
        muted={muted}
        preload={isActive ? "auto" : "metadata"}
        onClick={handleTapPlayPause}
        className="w-full h-full object-contain cursor-pointer"
      />

      {paused && (
        <button
          type="button"
          onClick={handleTapPlayPause}
          aria-label="Play reel"
          className="absolute inset-0 flex items-center justify-center bg-black/25 cursor-pointer"
        >
          <div className="size-16 rounded-full bg-card/90 border border-border flex items-center justify-center text-foreground">
            <Play size={28} weight="fill" />
          </div>
        </button>
      )}

      {/* Right-edge 44x44px touch controls */}
      <div className="absolute right-3 bottom-24 flex flex-col gap-2.5 z-20">
        <Button
          type="button"
          variant="secondary"
          size="icon"
          onClick={onToggleMute}
          aria-label={muted ? "Unmute video" : "Mute video"}
          className="size-11 rounded-full border border-border bg-card/90 text-foreground cursor-pointer"
        >
          {muted ? <SpeakerSlash size={20} /> : <SpeakerHigh size={20} />}
        </Button>

        <Button
          type="button"
          variant="secondary"
          size="icon"
          onClick={handleTapPlayPause}
          aria-label={paused ? "Play video" : "Pause video"}
          className="size-11 rounded-full border border-border bg-card/90 text-foreground cursor-pointer"
        >
          {paused ? <Play size={20} /> : <Pause size={20} />}
        </Button>

        <Button
          type="button"
          variant="secondary"
          size="icon"
          onClick={handleReplay}
          aria-label="Replay reel"
          className="size-11 rounded-full border border-border bg-card/90 text-foreground cursor-pointer"
        >
          <ArrowCounterClockwise size={20} />
        </Button>

        <Sheet>
          <SheetTrigger
            render={
              <Button
                type="button"
                variant="secondary"
                size="icon"
                aria-label="View AKUs and Terms"
                className="size-11 rounded-full border border-border bg-card/90 text-foreground cursor-pointer"
              />
            }
          >
            <BookOpenText size={20} />
          </SheetTrigger>
          <SheetContent
            side="bottom"
            className="bg-card border-border max-h-[75dvh]"
          >
            <SheetHeader>
              <SheetTitle className="text-left text-base">
                Reel #{video.video_index} · {video.title}
              </SheetTitle>
            </SheetHeader>
            <ScrollArea className="h-[55dvh] pr-3 mt-4">
              <div className="space-y-4">
                <div>
                  <p className="text-xs font-mono uppercase text-muted-foreground mb-2">
                    Covered Concepts ({reelAkus.length})
                  </p>
                  <div className="space-y-2.5">
                    {reelAkus.map((aku) => (
                      <div
                        key={aku.id}
                        className="rounded-lg border border-border bg-secondary/50 p-3 space-y-1.5"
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
                </div>

                {terminology.length > 0 && (
                  <>
                    <Separator />
                    <div>
                      <p className="text-xs font-mono uppercase text-muted-foreground mb-2">
                        Terminology Registry
                      </p>
                      <div className="space-y-2">
                        {terminology.slice(0, 12).map((t) => (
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
                    </div>
                  </>
                )}
              </div>
            </ScrollArea>
          </SheetContent>
        </Sheet>
      </div>

      {/* Bottom metadata strip inside mobile safe area */}
      <div className="absolute left-3 right-16 bottom-4 z-10 pointer-events-none space-y-1">
        <div className="flex items-center gap-2">
          <Badge className="bg-card/90 text-foreground border border-border font-mono text-[10px]">
            Reel {video.video_index} · {formatDuration(video.duration_sec)}
          </Badge>
        </div>
        <p className="text-sm font-semibold text-foreground line-clamp-2 drop-shadow">
          {video.title}
        </p>
      </div>
    </div>
  );
}

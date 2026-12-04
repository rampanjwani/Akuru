"use client";

import {
  CheckCircle,
  CircleNotch,
  FilmStrip,
  ListChecks,
  WarningCircle,
} from "@phosphor-icons/react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Skeleton } from "@/components/ui/skeleton";
import type { SessionDetailResponse } from "@/services/api";

const STEPS = [
  { key: "extracting", label: "Reading PDF & extracting AKUs" },
  { key: "planning", label: "Planning 100%-coverage reels" },
  { key: "generating", label: "Rendering Reel #1 (2D motion + voice)" },
] as const;

function getProgressPercent(detail: SessionDetailResponse): number {
  const status = detail.session.status;
  if (status === "uploading" || status === "queued") return 10;
  if (status === "extracting") return 28;
  if (status === "planning") return 48;
  if (status === "generating") {
    const first = detail.videos[0];
    if (!first) return 55;
    if (first.status === "scripting") return 64;
    if (first.status === "voicing") return 74;
    if (first.status === "rendering") return 84;
    if (first.status === "qa") return 93;
    if (first.status === "ready") return 100;
    return 58;
  }
  if (status === "completed" || status === "partial") return 100;
  return 0;
}

export function ProgressView({ detail }: { detail: SessionDetailResponse }) {
  const { session, akus, videos, coverage } = detail;
  const pct = getProgressPercent(detail);

  const stageOrder = ["uploading", "queued", "extracting", "planning", "generating", "completed", "partial"];
  const currentIdx = stageOrder.indexOf(session.status);

  if (session.status === "failed") {
    return (
      <div className="min-h-dvh flex items-center justify-center p-6 bg-background">
        <Alert variant="destructive" className="max-w-md bg-card border-destructive/50">
          <WarningCircle size={20} />
          <AlertTitle>Processing Failed</AlertTitle>
          <AlertDescription className="text-xs mt-1">
            {session.error_message || "An unexpected error occurred."}
          </AlertDescription>
        </Alert>
      </div>
    );
  }

  return (
    <main className="min-h-dvh flex items-center justify-center px-4 py-8 bg-background">
      <div className="w-full max-w-lg space-y-4">
        <Card className="bg-card border-border">
          <CardHeader className="pb-3">
            <div className="flex items-center justify-between gap-2">
              <Badge variant="secondary" className="font-mono text-[11px]">
                {session.pdf_filename}
              </Badge>
              {coverage.totalAkus > 0 && (
                <Badge className="font-mono text-[11px] bg-primary/15 text-primary border border-primary/30">
                  {coverage.totalAkus} AKUs · {coverage.coveragePercent}%
                </Badge>
              )}
            </div>
            <CardTitle className="text-lg font-semibold mt-2">
              {session.document_title || "Preparing your study feed"}
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <Progress value={pct} className="h-2" />

            <div className="space-y-2.5">
              {STEPS.map((step) => {
                const stepIdx = stageOrder.indexOf(step.key);
                const done = currentIdx > stepIdx;
                const active =
                  session.status === step.key ||
                  (step.key === "extracting" &&
                    (session.status === "uploading" || session.status === "queued"));

                return (
                  <div
                    key={step.key}
                    className="flex items-center gap-3 text-sm"
                  >
                    {done ? (
                      <CheckCircle
                        size={18}
                        weight="fill"
                        className="text-emerald-400 shrink-0"
                      />
                    ) : active ? (
                      <CircleNotch
                        size={18}
                        className="text-primary animate-spin shrink-0"
                      />
                    ) : (
                      <div className="size-[18px] rounded-full border border-border shrink-0" />
                    )}
                    <span
                      className={
                        done || active
                          ? "text-foreground font-medium"
                          : "text-muted-foreground"
                      }
                    >
                      {step.label}
                    </span>
                  </div>
                );
              })}
            </div>
          </CardContent>
        </Card>

        <Card className="bg-card border-border">
          <CardHeader className="pb-2 flex flex-row items-center justify-between">
            <CardTitle className="text-sm font-medium flex items-center gap-2 text-muted-foreground">
              <FilmStrip size={16} />
              Planned Reels
            </CardTitle>
            {akus.length > 0 && (
              <span className="text-xs font-mono text-muted-foreground flex items-center gap-1">
                <ListChecks size={14} />
                {akus.length} concepts
              </span>
            )}
          </CardHeader>
          <CardContent>
            {videos.length === 0 ? (
              <div className="space-y-2">
                <Skeleton className="h-10 w-full rounded-lg" />
                <Skeleton className="h-10 w-full rounded-lg" />
                <Skeleton className="h-10 w-4/5 rounded-lg" />
              </div>
            ) : (
              <ScrollArea className="max-h-56 pr-2">
                <div className="space-y-2">
                  {videos.map((v) => (
                    <div
                      key={v.id}
                      className="flex items-center justify-between gap-3 rounded-lg border border-border bg-secondary/50 px-3 py-2.5"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span className="text-xs font-mono text-muted-foreground shrink-0">
                          #{v.video_index}
                        </span>
                        <span className="text-xs font-medium text-foreground truncate">
                          {v.title}
                        </span>
                      </div>
                      <Badge
                        variant="outline"
                        className="font-mono text-[10px] shrink-0 uppercase"
                      >
                        {v.status}
                      </Badge>
                    </div>
                  ))}
                </div>
              </ScrollArea>
            )}
          </CardContent>
        </Card>
      </div>
    </main>
  );
}

"use client";

import { CircleNotch, WarningCircle } from "@phosphor-icons/react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { ProgressView } from "@/components/ProgressView";
import { VideoFeed } from "@/components/VideoFeed";
import { useSession } from "@/hooks/useSession";

export function SessionClient({ sessionId }: { sessionId: string }) {
  const { data, error, loading, refetch } = useSession(sessionId);

  if (loading && !data) {
    return (
      <main className="min-h-dvh bg-background flex items-center justify-center p-6">
        <div className="flex items-center gap-2.5 text-sm text-muted-foreground">
          <CircleNotch size={18} className="animate-spin text-primary" />
          Loading session...
        </div>
      </main>
    );
  }

  if (error || !data) {
    return (
      <main className="min-h-dvh bg-background flex items-center justify-center p-6">
        <Alert
          variant="destructive"
          className="max-w-md bg-card border-destructive/50"
        >
          <WarningCircle size={18} />
          <AlertTitle>Session Unavailable</AlertTitle>
          <AlertDescription className="text-xs mt-1">
            {error || "Could not load session details."}
          </AlertDescription>
        </Alert>
      </main>
    );
  }

  const hasReadyVideo = data.videos.some((v) => v.status === "ready");
  if (hasReadyVideo) {
    return <VideoFeed detail={data} onRefresh={refetch} />;
  }

  return <ProgressView detail={data} />;
}

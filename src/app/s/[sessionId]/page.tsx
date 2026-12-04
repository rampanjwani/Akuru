import { Suspense } from "react";
import { SessionClient } from "@/components/SessionClient";

async function SessionLoader({
  params,
}: {
  params: Promise<{ sessionId: string }>;
}) {
  const { sessionId } = await params;
  return <SessionClient sessionId={sessionId} />;
}

export default function SessionPage({
  params,
}: {
  params: Promise<{ sessionId: string }>;
}) {
  return (
    <Suspense
      fallback={
        <main className="min-h-dvh bg-background flex items-center justify-center p-6 text-sm text-muted-foreground">
          Loading session...
        </main>
      }
    >
      <SessionLoader params={params} />
    </Suspense>
  );
}

import { Badge } from "@/components/ui/badge";
import { UploadDropzone } from "@/components/UploadDropzone";

export default function HomePage() {
  return (
    <main className="min-h-dvh bg-background text-foreground flex flex-col justify-between md:justify-center px-5 py-8 pt-[max(2rem,env(safe-area-inset-top))] pb-[max(2rem,env(safe-area-inset-bottom))]">
      <div className="w-full max-w-lg mx-auto flex flex-col gap-6 my-auto">
        <div className="space-y-2">
          <Badge variant="outline" className="font-mono text-[11px] text-primary border-primary/40">
            AKURU V0.1
          </Badge>
          <h1 className="text-2xl md:text-3xl font-bold tracking-tight text-foreground">
            Turn dense PDFs into 9:16 study reels
          </h1>
          <p className="text-sm text-muted-foreground leading-relaxed">
            Upload a CS theory PDF. Every concept is extracted into Atomic Knowledge Units and choreographed into 30–45s animated 2D reels.
          </p>
        </div>

        <UploadDropzone />
      </div>
    </main>
  );
}

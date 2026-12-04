"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  FilePdf,
  UploadSimple,
  ArrowRight,
  WarningCircle,
  X,
} from "@phosphor-icons/react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { uploadPdfSession } from "@/services/api";
import { formatBytes } from "@/utils/format";

const MAX_PDF_BYTES = 25 * 1024 * 1024;

export function UploadDropzone() {
  const router = useRouter();
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [file, setFile] = useState<File | null>(null);
  const [dragActive, setDragActive] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function selectFile(candidate: File | null) {
    setError(null);
    if (!candidate) return;

    const isPdf =
      candidate.type === "application/pdf" ||
      candidate.name.toLowerCase().endsWith(".pdf");
    if (!isPdf) {
      setError("Please select a valid .pdf document.");
      return;
    }
    if (candidate.size > MAX_PDF_BYTES) {
      setError("PDF exceeds the 25 MB prototype limit.");
      return;
    }
    setFile(candidate);
  }

  async function handleGenerate() {
    if (!file || submitting) return;
    setSubmitting(true);
    setError(null);
    try {
      const { sessionId } = await uploadPdfSession(file);
      router.push(`/s/${sessionId}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Upload failed");
      setSubmitting(false);
    }
  }

  return (
    <div className="flex flex-col gap-5 w-full">
      <Card
        className={`border transition-colors bg-card ${
          dragActive ? "border-primary bg-accent/60" : "border-border"
        }`}
      >
        <CardContent className="p-6">
          <input
            ref={inputRef}
            type="file"
            accept="application/pdf,.pdf"
            className="sr-only"
            aria-label="Select PDF file"
            onChange={(e) => selectFile(e.target.files?.[0] ?? null)}
          />

          {!file ? (
            <button
              type="button"
              onClick={() => inputRef.current?.click()}
              onDragOver={(e) => {
                e.preventDefault();
                setDragActive(true);
              }}
              onDragLeave={() => setDragActive(false)}
              onDrop={(e) => {
                e.preventDefault();
                setDragActive(false);
                selectFile(e.dataTransfer.files?.[0] ?? null);
              }}
              className="w-full min-h-[210px] flex flex-col items-center justify-center gap-3 rounded-xl border border-dashed border-border hover:border-primary/70 transition-colors px-4 py-8 text-center cursor-pointer"
            >
              <div className="size-12 rounded-xl bg-secondary border border-border flex items-center justify-center text-primary">
                <UploadSimple size={24} weight="bold" />
              </div>
              <div className="space-y-1">
                <p className="text-sm font-semibold text-foreground">
                  Drop your CS theory PDF here
                </p>
                <p className="text-xs text-muted-foreground">
                  Or tap to browse · Single PDF up to 25 MB
                </p>
              </div>
              <Badge variant="secondary" className="font-mono text-[11px]">
                9:16 Reels · 100% AKU Coverage
              </Badge>
            </button>
          ) : (
            <div className="flex items-center justify-between gap-3 rounded-xl border border-border bg-secondary/70 p-4">
              <div className="flex items-center gap-3 min-w-0">
                <div className="size-11 shrink-0 rounded-lg bg-card border border-border flex items-center justify-center text-primary">
                  <FilePdf size={22} weight="duotone" />
                </div>
                <div className="min-w-0">
                  <p className="text-sm font-medium text-foreground truncate">
                    {file.name}
                  </p>
                  <p className="text-xs font-mono text-muted-foreground">
                    {formatBytes(file.size)}
                  </p>
                </div>
              </div>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="size-11 shrink-0 text-muted-foreground hover:text-foreground"
                aria-label="Remove selected PDF"
                onClick={() => setFile(null)}
                disabled={submitting}
              >
                <X size={18} />
              </Button>
            </div>
          )}
        </CardContent>
      </Card>

      {error && (
        <Alert variant="destructive" className="border-destructive/50 bg-card">
          <WarningCircle size={18} />
          <AlertDescription className="text-xs">{error}</AlertDescription>
        </Alert>
      )}

      <Button
        type="button"
        size="lg"
        disabled={!file || submitting}
        onClick={handleGenerate}
        className="w-full h-12 text-sm font-semibold gap-2 cursor-pointer"
      >
        {submitting ? "Uploading PDF..." : "Generate Study Reels"}
        <ArrowRight size={18} weight="bold" />
      </Button>
    </div>
  );
}

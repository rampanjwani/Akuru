"use client";

import { useCallback, useEffect, useState } from "react";
import { getSession, type SessionDetailResponse } from "@/services/api";

const TERMINAL_SESSION = new Set(["completed", "partial", "failed"]);
const TERMINAL_VIDEO = new Set(["ready", "failed"]);

export function useSession(sessionId: string) {
  const [data, setData] = useState<SessionDetailResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const fetchNow = useCallback(async () => {
    try {
      const detail = await getSession(sessionId);
      setData(detail);
      setError(null);
      return detail;
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load session");
      return null;
    } finally {
      setLoading(false);
    }
  }, [sessionId]);

  useEffect(() => {
    let active = true;
    let timer: ReturnType<typeof setTimeout> | null = null;

    const poll = async () => {
      if (!active) return;
      const detail = await fetchNow();
      if (!active) return;

      const sessionDone =
        detail && TERMINAL_SESSION.has(detail.session.status);
      const videosDone =
        detail &&
        detail.videos.length > 0 &&
        detail.videos.every((v) => TERMINAL_VIDEO.has(v.status));

      if (!(sessionDone && videosDone)) {
        timer = setTimeout(poll, 2500);
      }
    };

    poll();

    return () => {
      active = false;
      if (timer) clearTimeout(timer);
    };
  }, [fetchNow]);

  return { data, error, loading, refetch: fetchNow };
}

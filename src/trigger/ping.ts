import { task } from "@trigger.dev/sdk";

export const pingTask = task({
  id: "ping",
  maxDuration: 60,
  run: async (payload: { message?: string }) => {
    return {
      ok: true,
      message: payload?.message ?? "pong",
      timestamp: new Date().toISOString(),
    };
  },
});

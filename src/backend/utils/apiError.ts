import { NextResponse } from "next/server";

/**
 * Returns a standardized JSON error response for API route handlers.
 */
export function apiError(
  message: string,
  status = 500,
  details?: unknown,
): NextResponse {
  return NextResponse.json(
    {
      error: message,
      ...(details !== undefined ? { details } : {}),
    },
    { status },
  );
}

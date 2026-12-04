import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import {
  ControllerError,
  retryVideoGeneration,
} from "@/backend/controllers/sessionController";
import { apiError } from "@/backend/utils/apiError";

const uuidSchema = z.string().uuid();

export async function POST(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await context.params;
    const parsed = uuidSchema.safeParse(id);
    if (!parsed.success) {
      return apiError("Invalid video ID", 400);
    }

    const result = await retryVideoGeneration(parsed.data);
    return NextResponse.json(result, { status: 202 });
  } catch (err) {
    if (err instanceof ControllerError) {
      return apiError(err.message, err.statusCode, err.details);
    }
    const msg = err instanceof Error ? err.message : "Internal server error";
    return apiError(msg, 500);
  }
}

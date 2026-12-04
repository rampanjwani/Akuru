import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import {
  ControllerError,
  getSessionDetail,
} from "@/backend/controllers/sessionController";
import { apiError } from "@/backend/utils/apiError";

const uuidSchema = z.string().uuid();

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await context.params;
    const parsed = uuidSchema.safeParse(id);
    if (!parsed.success) {
      return apiError("Invalid session ID", 400);
    }

    const detail = await getSessionDetail(parsed.data);
    return NextResponse.json(detail, { status: 200 });
  } catch (err) {
    if (err instanceof ControllerError) {
      return apiError(err.message, err.statusCode, err.details);
    }
    const msg = err instanceof Error ? err.message : "Internal server error";
    return apiError(msg, 500);
  }
}

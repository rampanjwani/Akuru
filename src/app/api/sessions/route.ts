import { NextRequest, NextResponse } from "next/server";
import {
  ControllerError,
  createSessionFromPdf,
} from "@/backend/controllers/sessionController";
import { apiError } from "@/backend/utils/apiError";

export async function POST(req: NextRequest) {
  try {
    const formData = await req.formData();
    const file = formData.get("file");
    if (!(file instanceof File)) {
      return apiError("Missing 'file' field in multipart/form-data", 400);
    }

    const result = await createSessionFromPdf(file);
    return NextResponse.json(result, { status: 201 });
  } catch (err) {
    if (err instanceof ControllerError) {
      return apiError(err.message, err.statusCode, err.details);
    }
    const msg = err instanceof Error ? err.message : "Internal server error";
    return apiError(msg, 500);
  }
}

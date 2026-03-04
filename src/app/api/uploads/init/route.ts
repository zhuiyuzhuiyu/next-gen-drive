import { NextResponse } from "next/server";
import { createSession } from "@/lib/upload-session-store";

export async function POST(req: Request) {
  const body = await req.json().catch(() => null);
  const fileName = body?.fileName as string | undefined;
  const fileSize = body?.fileSize as number | undefined;

  if (!fileName || typeof fileSize !== "number" || fileSize <= 0) {
    return NextResponse.json({ ok: false, message: "参数错误：fileName/fileSize 必填" }, { status: 400 });
  }

  const session = createSession(fileName, fileSize);
  return NextResponse.json({ ok: true, session });
}

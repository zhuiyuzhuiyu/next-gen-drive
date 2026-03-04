import { NextResponse } from "next/server";
import { getSession } from "@/lib/upload-session-store";

export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const session = getSession(id);
  if (!session) {
    return NextResponse.json({ ok: false, message: "上传会话不存在" }, { status: 404 });
  }

  return NextResponse.json({ ok: true, session });
}

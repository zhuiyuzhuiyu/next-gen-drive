import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";

type Params = { params: Promise<{ id: string }> };

export async function PATCH(request: NextRequest, { params }: Params) {
  try {
    const { id } = await params;
    const payload = await request.json();
    const status = payload?.status as string;

    if (!status || !["active", "trashed"].includes(status)) {
      return NextResponse.json({ error: "invalid_status" }, { status: 400 });
    }

    const updated = await db.file.update({
      where: { id },
      data: { status },
      select: { id: true, status: true, updatedAt: true },
    });

    return NextResponse.json({ file: updated });
  } catch (error) {
    return NextResponse.json(
      {
        error: "update_failed",
        message: error instanceof Error ? error.message : "状态更新失败",
      },
      { status: 500 }
    );
  }
}

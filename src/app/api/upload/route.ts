import { NextResponse } from "next/server";
import { db } from "@/lib/db";

export async function POST(req: Request) {
  const data = await req.formData();
  const file = data.get("file") as File | null;
  const ownerEmail = (data.get("ownerEmail") as string) || "demo@nextgen.local";

  if (!file) {
    return NextResponse.json({ ok: false, message: "缺少文件" }, { status: 400 });
  }

  try {
    const owner = await db.user.upsert({
      where: { email: ownerEmail },
      update: {},
      create: { email: ownerEmail, name: "Demo User" },
    });

    const created = await db.file.create({
      data: {
        ownerId: owner.id,
        name: file.name,
        mimeType: file.type || "application/octet-stream",
        sizeBytes: BigInt(file.size),
        status: "active",
      },
    });

    return NextResponse.json({
      ok: true,
      file: {
        id: created.id,
        name: created.name,
        size: Number(created.sizeBytes),
        type: created.mimeType,
      },
      message: "上传记录已写入 PostgreSQL",
    });
  } catch (error) {
    return NextResponse.json(
      {
        ok: false,
        message: error instanceof Error ? error.message : "上传写入失败",
      },
      { status: 500 }
    );
  }
}

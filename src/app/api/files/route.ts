import { NextResponse } from "next/server";
import { db } from "@/lib/db";

export async function GET() {
  try {
    const rows = await db.file.findMany({
      orderBy: { updatedAt: "desc" },
      select: {
        id: true,
        name: true,
        sizeBytes: true,
        mimeType: true,
        createdAt: true,
        updatedAt: true,
        parentId: true,
      },
    });

    const files = rows.map((item) => ({
      id: item.id,
      name: item.name,
      size: item.sizeBytes,
      type: item.mimeType || "unknown",
      folder: item.parentId ?? "根目录",
      updatedAt: item.updatedAt.toISOString().slice(0, 10),
    }));

    return NextResponse.json({ files });
  } catch (error) {
    return NextResponse.json(
      {
        files: [],
        error: "db_unavailable",
        message: error instanceof Error ? error.message : "数据库不可用",
      },
      { status: 503 }
    );
  }
}

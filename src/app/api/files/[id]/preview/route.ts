import { NextResponse } from "next/server";
import { db } from "@/lib/db";

type Params = { params: Promise<{ id: string }> };

function getPreviewType(mimeType: string) {
  if (mimeType.startsWith("image/")) return "image";
  if (mimeType === "application/pdf") return "pdf";
  if (mimeType.startsWith("video/")) return "video";
  if (mimeType.startsWith("audio/")) return "audio";
  if (mimeType.startsWith("text/")) return "text";
  return "unknown";
}

export async function GET(_: Request, { params }: Params) {
  try {
    const { id } = await params;

    const file = await db.file.findUnique({
      where: { id },
      select: {
        id: true,
        name: true,
        mimeType: true,
        sizeBytes: true,
        s3Key: true,
        updatedAt: true,
      },
    });

    if (!file) {
      return NextResponse.json({ error: "not_found" }, { status: 404 });
    }

    const previewType = getPreviewType(file.mimeType);
    const canPreview = previewType !== "unknown";

    return NextResponse.json({
      preview: {
        id: file.id,
        name: file.name,
        mimeType: file.mimeType,
        sizeBytes: Number(file.sizeBytes),
        previewType,
        canPreview,
        source: file.s3Key ? "s3" : "metadata-only",
        note: file.s3Key
          ? "已检测到对象存储键，可继续接入签名 URL 直读预览。"
          : "当前为预览元数据模式（未接入真实文件流）。",
        updatedAt: file.updatedAt,
      },
    });
  } catch (error) {
    return NextResponse.json(
      {
        error: "preview_failed",
        message: error instanceof Error ? error.message : "preview failed",
      },
      { status: 500 }
    );
  }
}

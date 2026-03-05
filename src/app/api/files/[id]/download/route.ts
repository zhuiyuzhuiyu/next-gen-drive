import { NextRequest } from "next/server";
import { db } from "@/lib/db";

type Params = { params: Promise<{ id: string }> };

export async function GET(request: NextRequest, { params }: Params) {
  const { id } = await params;
  const shareToken = request.nextUrl.searchParams.get("shareToken");

  const file = await db.file.findUnique({
    where: { id },
    select: { id: true, name: true, mimeType: true, sizeBytes: true, s3Key: true, status: true },
  });

  if (!file) {
    return new Response(JSON.stringify({ error: "file_not_found" }), { status: 404 });
  }

  if (shareToken) {
    const share = await db.share.findUnique({
      where: { token: shareToken },
      select: { fileId: true, allowDownload: true, isActive: true, expiresAt: true },
    });

    if (!share || share.fileId !== file.id || !share.isActive) {
      return new Response(JSON.stringify({ error: "share_invalid" }), { status: 403 });
    }

    if (share.expiresAt && share.expiresAt.getTime() < Date.now()) {
      return new Response(JSON.stringify({ error: "share_expired" }), { status: 410 });
    }

    if (!share.allowDownload) {
      return new Response(JSON.stringify({ error: "download_not_allowed" }), { status: 403 });
    }
  }

  if (file.s3Key && /^https?:\/\//.test(file.s3Key)) {
    return Response.redirect(file.s3Key, 302);
  }

  const body = `Next-Gen Drive placeholder download\n\nfile=${file.name}\nmime=${file.mimeType}\nsize=${file.sizeBytes.toString()} bytes\nstatus=${file.status}\n\nnote=当前环境未接入真实对象下载流，已打通权限与下载入口。`;

  return new Response(body, {
    status: 200,
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      "Content-Disposition": `attachment; filename*=UTF-8''${encodeURIComponent(file.name)}.txt`,
    },
  });
}

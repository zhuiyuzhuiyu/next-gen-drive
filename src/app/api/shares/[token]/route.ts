import { createHash } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";

type Params = { params: Promise<{ token: string }> };

function hashPassword(input: string) {
  return createHash("sha256").update(input).digest("hex");
}

export async function POST(request: NextRequest, { params }: Params) {
  try {
    const { token } = await params;
    const payload = await request.json();
    const password = (payload?.password as string | undefined)?.trim();

    const share = await db.share.findUnique({
      where: { token },
      select: {
        id: true,
        token: true,
        passwordHash: true,
        expiresAt: true,
        allowDownload: true,
        isActive: true,
        file: {
          select: {
            id: true,
            name: true,
            mimeType: true,
            sizeBytes: true,
            updatedAt: true,
          },
        },
      },
    });

    if (!share || !share.isActive) {
      return NextResponse.json({ error: "share_not_found" }, { status: 404 });
    }

    if (share.expiresAt && share.expiresAt.getTime() < Date.now()) {
      return NextResponse.json({ error: "share_expired" }, { status: 410 });
    }

    if (share.passwordHash) {
      if (!password || hashPassword(password) !== share.passwordHash) {
        return NextResponse.json({ error: "invalid_password" }, { status: 403 });
      }
    }

    return NextResponse.json({
      access: {
        token: share.token,
        allowDownload: share.allowDownload,
      },
      file: {
        id: share.file.id,
        name: share.file.name,
        mimeType: share.file.mimeType,
        sizeBytes: Number(share.file.sizeBytes),
        updatedAt: share.file.updatedAt,
      },
      note: "首版分享鉴权已打通，下一步接入真实下载/预览流。",
    });
  } catch (error) {
    return NextResponse.json(
      {
        error: "share_access_failed",
        message: error instanceof Error ? error.message : "share access failed",
      },
      { status: 500 }
    );
  }
}

export async function PATCH(request: NextRequest, { params }: Params) {
  try {
    const { token } = await params;
    const payload = await request.json();
    const isActive = Boolean(payload?.isActive);

    const updated = await db.share.update({
      where: { token },
      data: { isActive },
      select: { token: true, isActive: true, updatedAt: true },
    });

    return NextResponse.json({ share: updated });
  } catch (error) {
    return NextResponse.json(
      {
        error: "share_update_failed",
        message: error instanceof Error ? error.message : "share update failed",
      },
      { status: 500 }
    );
  }
}

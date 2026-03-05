import { createHash } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";

type Params = { params: Promise<{ token: string }> };

function hashPassword(input: string) {
  return createHash("sha256").update(input).digest("hex");
}

const MAX_FAILED_ATTEMPTS = 5;
const LOCK_MINUTES = 10;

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
        failedAttempts: true,
        lockedUntil: true,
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

    if (share.lockedUntil && share.lockedUntil.getTime() > Date.now()) {
      return NextResponse.json({ error: "share_locked_temporarily" }, { status: 423 });
    }

    if (share.passwordHash) {
      if (!password || hashPassword(password) !== share.passwordHash) {
        const failedAttempts = share.failedAttempts + 1;
        const shouldLock = failedAttempts >= MAX_FAILED_ATTEMPTS;

        await db.share.update({
          where: { id: share.id },
          data: {
            failedAttempts,
            lockedUntil: shouldLock ? new Date(Date.now() + LOCK_MINUTES * 60 * 1000) : null,
          },
        });

        return NextResponse.json({
          error: shouldLock ? "share_locked_temporarily" : "invalid_password",
          remainingAttempts: Math.max(0, MAX_FAILED_ATTEMPTS - failedAttempts),
        }, { status: shouldLock ? 423 : 403 });
      }
    }

    const updatedShare = await db.share.update({
      where: { id: share.id },
      data: {
        accessCount: { increment: 1 },
        failedAttempts: 0,
        lockedUntil: null,
        lastAccessAt: new Date(),
      },
      select: {
        accessCount: true,
        lastAccessAt: true,
      },
    });

    return NextResponse.json({
      access: {
        token: share.token,
        allowDownload: share.allowDownload,
        expiresAt: share.expiresAt,
        accessCount: updatedShare.accessCount,
        lastAccessAt: updatedShare.lastAccessAt,
      },
      file: {
        id: share.file.id,
        name: share.file.name,
        mimeType: share.file.mimeType,
        sizeBytes: Number(share.file.sizeBytes),
        updatedAt: share.file.updatedAt,
      },
      note: "分享鉴权已启用访问计数与失败锁定策略。",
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

    const data: {
      isActive?: boolean;
      allowDownload?: boolean;
      expiresAt?: Date | null;
      passwordHash?: string | null;
      failedAttempts?: number;
      lockedUntil?: Date | null;
    } = {};

    if (payload?.isActive != null) data.isActive = Boolean(payload.isActive);
    if (payload?.allowDownload != null) data.allowDownload = Boolean(payload.allowDownload);

    if (payload?.expiresInHours != null) {
      const expiresInHours = Number(payload.expiresInHours);
      data.expiresAt = expiresInHours > 0 ? new Date(Date.now() + expiresInHours * 3600 * 1000) : null;
    }

    if (payload?.password != null) {
      const password = String(payload.password).trim();
      data.passwordHash = password ? hashPassword(password) : null;
      data.failedAttempts = 0;
      data.lockedUntil = null;
    }

    const updated = await db.share.update({
      where: { token },
      data,
      select: {
        token: true,
        isActive: true,
        allowDownload: true,
        expiresAt: true,
        updatedAt: true,
      },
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

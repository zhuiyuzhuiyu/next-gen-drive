import { randomBytes, createHash } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";

function hashPassword(input: string) {
  return createHash("sha256").update(input).digest("hex");
}

export async function GET(request: NextRequest) {
  try {
    const fileId = request.nextUrl.searchParams.get("fileId") ?? undefined;

    const shares = await db.share.findMany({
      where: fileId ? { fileId } : undefined,
      orderBy: { createdAt: "desc" },
      take: 20,
      select: {
        id: true,
        token: true,
        expiresAt: true,
        allowDownload: true,
        isActive: true,
        accessCount: true,
        lastAccessAt: true,
        failedAttempts: true,
        createdAt: true,
        file: { select: { id: true, name: true } },
      },
    });

    return NextResponse.json({
      shares: shares.map((item) => ({
        ...item,
        url: `/s/${item.token}`,
      })),
    });
  } catch (error) {
    return NextResponse.json(
      {
        error: "list_shares_failed",
        message: error instanceof Error ? error.message : "list shares failed",
      },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  try {
    const payload = await request.json();
    const fileId = payload?.fileId as string;
    const password = (payload?.password as string | undefined)?.trim();
    const expiresInHours = Number(payload?.expiresInHours ?? 24);
    const allowDownload = payload?.allowDownload !== false;

    if (!fileId) {
      return NextResponse.json({ error: "fileId_required" }, { status: 400 });
    }

    const file = await db.file.findUnique({ where: { id: fileId }, select: { id: true, name: true } });
    if (!file) {
      return NextResponse.json({ error: "file_not_found" }, { status: 404 });
    }

    const token = randomBytes(12).toString("base64url");
    const expiresAt = Number.isFinite(expiresInHours) && expiresInHours > 0
      ? new Date(Date.now() + expiresInHours * 3600 * 1000)
      : null;

    const share = await db.share.create({
      data: {
        fileId,
        token,
        passwordHash: password ? hashPassword(password) : null,
        expiresAt,
        allowDownload,
      },
      select: {
        id: true,
        token: true,
        expiresAt: true,
        allowDownload: true,
        createdAt: true,
        file: { select: { id: true, name: true } },
      },
    });

    return NextResponse.json({
      share: {
        ...share,
        url: `/s/${share.token}`,
        hasPassword: Boolean(password),
      },
    });
  } catch (error) {
    return NextResponse.json(
      {
        error: "create_share_failed",
        message: error instanceof Error ? error.message : "create share failed",
      },
      { status: 500 }
    );
  }
}

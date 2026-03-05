import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";

export async function GET(request: NextRequest) {
  try {
    const status = request.nextUrl.searchParams.get("status") ?? "active";
    const q = request.nextUrl.searchParams.get("q")?.trim();
    const page = Math.max(1, Number(request.nextUrl.searchParams.get("page") ?? "1"));
    const pageSize = Math.min(100, Math.max(10, Number(request.nextUrl.searchParams.get("pageSize") ?? "20")));

    const where: {
      status?: string;
      name?: { contains: string; mode: "insensitive" };
    } = {};

    if (status !== "all") {
      where.status = status;
    }

    if (q) {
      where.name = {
        contains: q,
        mode: "insensitive",
      };
    }

    const [rows, total] = await Promise.all([
      db.file.findMany({
        where,
        orderBy: { updatedAt: "desc" },
        skip: (page - 1) * pageSize,
        take: pageSize,
        select: {
          id: true,
          name: true,
          sizeBytes: true,
          mimeType: true,
          createdAt: true,
          updatedAt: true,
          parentId: true,
          status: true,
        },
      }),
      db.file.count({ where }),
    ]);

    const files = rows.map((item) => ({
      id: item.id,
      name: item.name,
      size: Number(item.sizeBytes),
      type: item.mimeType || "unknown",
      folder: item.parentId ?? "根目录",
      status: item.status,
      updatedAt: item.updatedAt.toISOString().slice(0, 10),
    }));

    return NextResponse.json({
      files,
      source: "postgresql",
      pagination: {
        page,
        pageSize,
        total,
        totalPages: Math.max(1, Math.ceil(total / pageSize)),
      },
    });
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

export async function POST(request: NextRequest) {
  try {
    const payload = await request.json();
    const email = payload.ownerEmail as string;

    if (!email || !payload.name || !payload.mimeType || payload.sizeBytes == null) {
      return NextResponse.json({ error: "invalid_payload" }, { status: 400 });
    }

    const owner = await db.user.upsert({
      where: { email },
      update: { name: payload.ownerName ?? undefined },
      create: {
        email,
        name: payload.ownerName ?? null,
      },
    });

    const created = await db.file.create({
      data: {
        ownerId: owner.id,
        name: payload.name,
        mimeType: payload.mimeType,
        sizeBytes: BigInt(payload.sizeBytes),
        parentId: payload.parentId ?? null,
        s3Key: payload.s3Key ?? null,
        contentHash: payload.contentHash ?? null,
      },
    });

    return NextResponse.json(
      {
        id: created.id,
        ownerId: created.ownerId,
        name: created.name,
        sizeBytes: created.sizeBytes.toString(),
        status: created.status,
      },
      { status: 201 }
    );
  } catch (error) {
    return NextResponse.json(
      {
        error: "create_failed",
        message: error instanceof Error ? error.message : "创建文件记录失败",
      },
      { status: 500 }
    );
  }
}

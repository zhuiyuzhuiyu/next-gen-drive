import { NextResponse } from "next/server";
import { db } from "@/lib/db";

export async function GET() {
  try {
    const [totalFiles, activeFiles, trashFiles, totalSizeAgg] = await Promise.all([
      db.file.count(),
      db.file.count({ where: { status: "active" } }),
      db.file.count({ where: { status: "trashed" } }),
      db.file.aggregate({
        _sum: {
          sizeBytes: true,
        },
      }),
    ]);

    return NextResponse.json({
      summary: {
        totalFiles,
        activeFiles,
        trashFiles,
        totalSizeBytes: Number(totalSizeAgg._sum.sizeBytes ?? BigInt(0)),
      },
      source: "postgresql",
    });
  } catch (error) {
    return NextResponse.json(
      {
        error: "summary_unavailable",
        message: error instanceof Error ? error.message : "failed to get summary",
      },
      { status: 503 }
    );
  }
}

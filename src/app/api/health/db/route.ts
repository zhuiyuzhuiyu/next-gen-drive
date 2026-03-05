import { NextResponse } from "next/server";
import { db } from "@/lib/db";

export async function GET() {
  try {
    const result = await db.$queryRaw<Array<{ current_database: string; current_user: string }>>`
      SELECT current_database(), current_user
    `;

    return NextResponse.json({
      ok: true,
      database: "reachable",
      engine: "postgresql",
      dbName: result[0]?.current_database ?? null,
      dbUser: result[0]?.current_user ?? null,
    });
  } catch (error) {
    return NextResponse.json(
      {
        ok: false,
        database: "unreachable",
        engine: "postgresql",
        message: error instanceof Error ? error.message : "数据库连接失败",
      },
      { status: 503 }
    );
  }
}

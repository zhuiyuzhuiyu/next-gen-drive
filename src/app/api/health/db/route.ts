import { NextResponse } from "next/server";
import { checkDatabaseReadiness } from "@/lib/db-readiness";

export async function GET() {
  try {
    const result = await checkDatabaseReadiness();

    return NextResponse.json(
      {
        service: "next-gen-drive",
        ...result,
      },
      {
        status: result.ok ? 200 : 503,
      }
    );
  } catch (error) {
    return NextResponse.json(
      {
        service: "next-gen-drive",
        ok: false,
        engine: "postgresql",
        database: "unreachable",
        dbName: null,
        dbUser: null,
        latencyMs: 0,
        checkedAt: new Date().toISOString(),
        message: error instanceof Error ? error.message : "health check failed",
      },
      { status: 500 }
    );
  }
}

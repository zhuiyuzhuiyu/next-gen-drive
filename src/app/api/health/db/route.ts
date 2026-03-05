import { NextResponse } from "next/server";
import { checkDatabaseReadiness } from "@/lib/db-readiness";

export async function GET() {
  const result = await checkDatabaseReadiness();

  return NextResponse.json(result, {
    status: result.ok ? 200 : 503,
  });
}

import { db } from "@/lib/db";

export type DbReadinessResult = {
  ok: boolean;
  engine: "postgresql";
  database: "reachable" | "unreachable";
  dbName: string | null;
  dbUser: string | null;
  latencyMs: number;
  checkedAt: string;
  errorCode?: string;
  message?: string;
};

export async function checkDatabaseReadiness(): Promise<DbReadinessResult> {
  const startedAt = Date.now();

  try {
    const rows = await db.$queryRaw<Array<{ current_database: string; current_user: string }>>`
      SELECT current_database(), current_user
    `;

    return {
      ok: true,
      engine: "postgresql",
      database: "reachable",
      dbName: rows[0]?.current_database ?? null,
      dbUser: rows[0]?.current_user ?? null,
      latencyMs: Date.now() - startedAt,
      checkedAt: new Date().toISOString(),
    };
  } catch (error) {
    const unknownError = error as { code?: string; message?: string };

    return {
      ok: false,
      engine: "postgresql",
      database: "unreachable",
      dbName: null,
      dbUser: null,
      latencyMs: Date.now() - startedAt,
      checkedAt: new Date().toISOString(),
      errorCode: unknownError?.code,
      message: error instanceof Error ? error.message : "数据库连接失败",
    };
  }
}
